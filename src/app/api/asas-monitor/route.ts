import "server-only"
import { NextRequest } from "next/server"
import { z } from "zod"
import { AppError, apiError, ok, parseWithSchema } from "@/lib/api-utils"
import { isAdmin, requireAdmin, requireApiUser } from "@/auth/api-authorization"
import { examDeadline } from "@/lib/exam-datetime"
import { canMonitorAsasClass } from "@/lib/asas-monitor-access"
import { prisma } from "@/lib/prisma"
import { doesExamMatchStudentClass, finishExpiredCbts } from "@/services/exam.service"

const idSchema = z.number().int().positive()
const sessionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("slot"),
    id: idSchema.optional(),
    nama: z.string().trim().min(1).max(120),
    waktu_mulai: z.string().datetime(),
    waktu_selesai: z.string().datetime(),
  }),
  z.object({
    action: z.literal("link"),
    id: idSchema,
    exam_ids: z.array(idSchema).min(1).max(100),
    proctors: z.array(z.object({
      user_id: idSchema,
      kelas: z.array(z.string().trim().min(1).max(100)).max(100),
    })).max(100),
  }),
])
const unlockSchema = z.object({ session_id: idSchema, participant_id: idSchema })

async function monitorAccess(user: Awaited<ReturnType<typeof requireApiUser>>) {
  if (isAdmin(user)) return { admin: true, ownExamIds: new Set<number>() }
  const exams = await prisma.exam.findMany({
    where: { tipe: "CBT", OR: [
      { teaching_class: { teacher: { user_id: user.id } } },
      { paket_soal: { guru: { user_id: user.id } } },
    ] },
    select: { id: true },
  })
  return { admin: false, ownExamIds: new Set(exams.map(({ id }) => id)) }
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireApiUser("admin", "super_admin", "guru")
    const { admin, ownExamIds } = await monitorAccess(user)
    const sessionId = request.nextUrl.searchParams.get("session")
    const monitorOnly = !!sessionId || (!admin && request.nextUrl.searchParams.get("monitor") === "1")
    const sessions = await prisma.asasSession.findMany({
      where: {
        ...(monitorOnly ? { exams: { some: {} } } : {}),
        ...(!admin ? { OR: [
          { proctors: { some: { user_id: user.id } } },
          { exams: { some: { exam_id: { in: [...ownExamIds] } } } },
        ] } : {}),
      },
      orderBy: { waktu_mulai: "asc" },
      include: admin
        ? { exams: { select: { exam_id: true } }, proctors: true }
        : undefined,
    })

    if (!sessionId) {
      const [exams, teachers, classes] = admin ? await Promise.all([
        prisma.exam.findMany({
          where: { tipe: "CBT" },
          select: { id: true, judul: true, kelas: true },
          orderBy: { created_at: "desc" },
        }),
        prisma.user.findMany({
          where: { role: "GURU", status: { not: "DIBLOKIR" } },
          select: { id: true, name: true, username: true, status: true },
          orderBy: { name: "asc" },
        }),
        prisma.classroom.findMany({ distinct: ["name"], select: { name: true }, orderBy: { name: "asc" } }),
      ]) : [[], [], []]
      return ok({ admin, sessions, exams, teachers, classes: [...new Set(classes.map(({ name }) => name.trim()).filter(Boolean))] })
    }

    const session = sessions.find(({ id }) => String(id) === sessionId)
    if (!session) throw new AppError("Sesi ASAS tidak ditemukan.", 404)
    const assignment = admin ? null : await prisma.asasProctor.findUnique({
      where: { session_id_user_id: { session_id: session.id, user_id: user.id } },
      select: { kelas: true },
    })
    const links = await prisma.asasSessionExam.findMany({
      where: {
        session_id: session.id,
        ...(!admin && !assignment ? { exam_id: { in: [...ownExamIds] } } : {}),
        exam: { tipe: "CBT", ...(!admin ? { status: { not: "DRAFT" } } : {}) },
      },
      select: { exam_id: true },
    })
    if (links.length) await finishExpiredCbts()
    const [exams, students] = await Promise.all([
      prisma.exam.findMany({
        where: { id: { in: links.map(({ exam_id }) => exam_id) } },
        select: {
          id: true, judul: true, kelas: true, token: true, token_expires_at: true,
          tipe: true, status: true, waktu_mulai: true, waktu_selesai: true, durasi_menit: true,
          teaching_class: { select: { kelas: true } },
          paket_soal: { select: { mata_pelajaran: true, _count: { select: { items: true } } } },
          participants: { select: {
            id: true, student_id: true, status: true, violation_count: true,
            _count: { select: { answers: true } },
          } },
        },
        orderBy: { waktu_mulai: "asc" },
      }),
      prisma.student.findMany({
        where: { status: "Aktif" },
        select: { id: true, nama_lengkap: true, kelas: true, classroom: { select: { name: true } } },
        orderBy: { nama_lengkap: "asc" },
      }),
    ])
    const now = new Date()
    const sessionActive = now >= session.waktu_mulai && now < session.waktu_selesai
    const monitor = exams.flatMap((exam) => {
      const managesExam = admin || ownExamIds.has(exam.id)
      const participants = new Map(exam.participants.map((item) => [item.student_id, item]))
      const rows = students.flatMap((student) => {
        const kelas = student.classroom?.name?.trim() || student.kelas?.trim() || ""
        if (!canMonitorAsasClass(managesExam, assignment?.kelas ?? null, kelas)) return []
        if (!doesExamMatchStudentClass(exam.kelas, exam.teaching_class?.kelas, student.kelas || kelas)) return []
        const record = participants.get(student.id)
        return [{
          studentId: student.id, nama: student.nama_lengkap, kelas,
          participantId: record?.id ?? null,
          status: record?.status ?? "BELUM_MULAI",
          violations: record?.violation_count ?? 0, answered: record?._count.answers ?? 0,
        }]
      })
      if (!managesExam && assignment?.kelas.length !== 0 && !rows.length) return []
      const active = sessionActive && exam.status === "PUBLISH" && !!exam.waktu_mulai
        && now >= exam.waktu_mulai && now.getTime() < examDeadline(exam, now)
      return [{
        id: exam.id, judul: exam.judul, mapel: exam.paket_soal.mata_pelajaran,
        canManageExam: managesExam,
        status: exam.status, active, token: active ? exam.token : null,
        tokenExpiresAt: active ? exam.token_expires_at : null,
        questionCount: exam.paket_soal._count.items, rows,
      }]
    })
    return ok({ monitor, serverTime: now.toISOString() })
  } catch (error) {
    return apiError(error)
  }
}

export async function PUT(request: NextRequest) {
  try {
    await requireAdmin()
    const input = parseWithSchema(sessionSchema, await request.json())
    if (input.action === "slot") {
      const start = new Date(input.waktu_mulai)
      const end = new Date(input.waktu_selesai)
      if (start >= end) throw new AppError("Waktu selesai harus setelah waktu mulai.", 400)
      const data = { nama: input.nama, waktu_mulai: start, waktu_selesai: end }
      return ok(input.id
        ? await prisma.asasSession.update({ where: { id: input.id }, data })
        : await prisma.asasSession.create({ data }))
    }
    const examIds = [...new Set(input.exam_ids)]
    const userIds = input.proctors.map(({ user_id }) => user_id)
    if (new Set(userIds).size !== userIds.length) throw new AppError("Pilih satu penugasan per pengawas.", 400)
    const classNames = [...new Set(input.proctors.flatMap(({ kelas }) => kelas))]
    const [examCount, teacherCount, classrooms] = await Promise.all([
      prisma.exam.count({ where: { id: { in: examIds }, tipe: "CBT" } }),
      prisma.user.count({ where: { id: { in: userIds }, role: "GURU", status: { not: "DIBLOKIR" } } }),
      prisma.classroom.findMany({
        distinct: ["name"], select: { name: true },
      }),
    ])
    const availableClasses = new Set(classrooms.map(({ name }) => name.trim()))
    if (examCount !== examIds.length || teacherCount !== userIds.length || classNames.some((name) => !availableClasses.has(name))) {
      throw new AppError("CBT, akun guru, atau kelas tidak tersedia.", 400)
    }
    const exams = examIds.map((exam_id) => ({ exam_id }))
    const proctors = input.proctors.map(({ user_id, kelas }) => ({ user_id, kelas: [...new Set(kelas)] }))
    const session = await prisma.$transaction(async (tx) => {
      const id = input.id
      await tx.$queryRaw`SELECT id FROM "asas_sessions" WHERE id = ${id} FOR UPDATE`
      const slot = await tx.asasSession.findUniqueOrThrow({ where: { id } })
      await tx.asasSessionExam.deleteMany({ where: { session_id: id } })
      await tx.asasProctor.deleteMany({ where: { session_id: id } })
      await tx.asasSessionExam.createMany({ data: exams.map((exam) => ({ ...exam, session_id: id })) })
      if (proctors.length) {
        await tx.asasProctor.createMany({ data: proctors.map((proctor) => ({ ...proctor, session_id: id })) })
      }
      return slot
    })
    return ok(session)
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("admin", "super_admin", "guru")
    const input = parseWithSchema(unlockSchema, await request.json())
    const { admin, ownExamIds } = await monitorAccess(user)
    const now = new Date()
    const participant = await prisma.examParticipant.findFirst({
      where: {
        id: input.participant_id,
        exam: { tipe: "CBT", asasSessions: { some: {
          session_id: input.session_id,
          session: { waktu_mulai: { lte: now }, waktu_selesai: { gt: now } },
        } } },
      },
      include: { exam: { include: { teaching_class: true } }, student: { include: { classroom: true } } },
    })
    const assignment = !admin && await prisma.asasProctor.findUnique({
      where: { session_id_user_id: { session_id: input.session_id, user_id: user.id } },
      select: { kelas: true },
    })
    const kelas = participant?.student.classroom?.name?.trim() || participant?.student.kelas?.trim() || ""
    if (!participant || !doesExamMatchStudentClass(participant.exam.kelas, participant.exam.teaching_class?.kelas, participant.student.kelas || kelas)
      || !canMonitorAsasClass(admin || ownExamIds.has(participant.exam_id), assignment ? assignment.kelas : null, kelas)) {
      throw new AppError("Peserta tidak ditemukan di sesi yang dapat Anda awasi.", 404)
    }
    if (participant.exam.status !== "PUBLISH" || !participant.waktu_mulai
      || now.getTime() >= examDeadline(participant.exam, participant.waktu_mulai)) {
      throw new AppError("Waktu pengerjaan CBT sudah berakhir.", 409)
    }
    const updated = await prisma.examParticipant.updateMany({
      where: { id: participant.id, status: "CURANG" },
      data: { status: "MENGERJAKAN", violation_count: 0, catatan_guru: `Kunci dibuka oleh pengawas #${user.id}.` },
    })
    if (!updated.count) throw new AppError("Sesi peserta sudah tidak terkunci.", 409)
    return ok(null, "Kunci ujian dibuka.")
  } catch (error) {
    return apiError(error)
  }
}
