import "server-only"
import { NextRequest } from "next/server"
import { z } from "zod"
import { AppError, apiError, ok, parseWithSchema } from "@/lib/api-utils"
import { isAdmin, requireAdmin } from "@/auth/api-authorization"
import { requireAsasMonitorAccess } from "@/auth/guards"
import { hasModuleAccess } from "@/auth/module-policy"
import { examDeadline } from "@/lib/exam-datetime"
import { canMonitorAsasClass } from "@/lib/asas-monitor-access"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@/generated/prisma/client"
import { activeSessionToken, generateExamToken } from "@/lib/exam-token"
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
const resetSchema = unlockSchema.extend({
  started_at: z.string().datetime(),
  expected_status: z.enum(["MENGERJAKAN", "CURANG", "SELESAI"]).optional(),
})
const resetMapelSchema = z.object({
  session_id: idSchema,
  mapel: z.string().min(1).max(200).refine((value) => value.trim().length > 0),
  attempts: z.array(resetSchema.omit({ session_id: true })).min(1).max(500),
})
const extendSchema = z.object({
  action: z.literal("extend_time"), session_id: idSchema, exam_id: idSchema,
  minutes: z.number().int().min(1).max(120), deadline: z.string().datetime(),
})
const tokenSchema = z.object({ action: z.literal("release_token"), session_id: idSchema })

async function monitorAccess(user: Awaited<ReturnType<typeof requireAsasMonitorAccess>>) {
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
    const user = await requireAsasMonitorAccess()
    const hasScheduleAccess = hasModuleAccess(user.role, user.modules, "/api/asas-monitor")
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
    const assignment = admin ? null : await prisma.asasProctor.findFirst({
      where: { session_id: session.id, user_id: user.id, user: { role: "GURU", status: { not: "DIBLOKIR" } } },
      select: { kelas: true },
    })
    const links = await prisma.asasSessionExam.findMany({
      where: {
        session_id: session.id,
        ...(!admin && !assignment ? { exam_id: { in: [...ownExamIds] } } : {}),
        exam: {
          tipe: "CBT",
          ...(!admin ? {
            OR: [
              { status: { not: "DRAFT" } },
              ...(assignment ? [{ status: "DRAFT" as const, susulan_dari_id: { not: null } }] : []),
            ],
          } : {}),
        },
      },
      select: { exam_id: true },
    })
    if (hasScheduleAccess && links.length) await finishExpiredCbts()
    const [exams, students] = await Promise.all([
      prisma.exam.findMany({
        where: { id: { in: links.map(({ exam_id }) => exam_id) } },
        select: {
          id: true, judul: true, kelas: true, susulan_dari_id: true,
          tipe: true, status: true, waktu_mulai: true, waktu_selesai: true, durasi_menit: true,
          teaching_class: { select: { kelas: true } },
          paket_soal: { select: { mata_pelajaran: true, _count: { select: { items: true } } } },
          participants: { select: {
            id: true, student_id: true, status: true, violation_count: true, waktu_mulai: true,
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
    const canManageToken = admin || !!assignment
    const canReleaseToken = sessionActive && canManageToken
    const tokenExams = canReleaseToken ? await prisma.exam.findMany({
      where: { tipe: "CBT", asasSessions: { some: { session_id: session.id } } },
      select: { token: true, token_expires_at: true },
    }) : []
    const monitor = exams.flatMap((exam) => {
      const managesExam = admin || ownExamIds.has(exam.id)
      const participants = new Map(exam.participants.map((item) => [item.student_id, item]))
      const rows = students.flatMap((student) => {
        const kelas = student.classroom?.name?.trim() || student.kelas?.trim() || ""
        if (!canMonitorAsasClass(managesExam, assignment?.kelas ?? null, kelas)) return []
        if (!doesExamMatchStudentClass(exam.kelas, exam.teaching_class?.kelas, student.kelas || kelas)) return []
        const record = participants.get(student.id)
        if (exam.susulan_dari_id !== null && !record) return []
        return [{
          studentId: student.id, nama: student.nama_lengkap, kelas,
          participantId: record?.id ?? null,
          status: record?.status ?? "BELUM_MULAI",
          canUnlock: record?.status === "CURANG"
            && canMonitorAsasClass(admin || (hasScheduleAccess && managesExam), assignment?.kelas ?? null, kelas),
          resetStartedAt: canMonitorAsasClass(admin, assignment?.kelas ?? null, kelas)
            && (record?.status === "MENGERJAKAN" || record?.status === "CURANG" || record?.status === "SELESAI")
            ? record.waktu_mulai : null,
          violations: record?.violation_count ?? 0, answered: record?._count.answers ?? 0,
        }]
      })
      if (!managesExam && assignment?.kelas.length !== 0 && !rows.length) return []
      const active = sessionActive && exam.status === "PUBLISH" && !!exam.waktu_mulai
        && now >= exam.waktu_mulai && now.getTime() < examDeadline(exam, now)
      const deadline = examDeadline(exam, now)
      return [{
        id: exam.id, judul: exam.judul, mapel: exam.paket_soal.mata_pelajaran,
        kelas: exam.kelas || exam.teaching_class?.kelas || "Semua kelas",
        canManageExam: managesExam,
        status: exam.status, active,
        extendDeadline: active && (admin || assignment?.kelas.length === 0) && deadline < +session.waktu_selesai
          ? new Date(deadline).toISOString() : null,
        questionCount: exam.paket_soal._count.items, rows,
      }]
    })
    return ok({ monitor, serverTime: now.toISOString(), canManageToken, canReleaseToken, sessionToken: activeSessionToken(tokenExams, now) })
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
      await tx.$queryRaw`SELECT id FROM "exams" WHERE id IN (${Prisma.join(examIds)}) ORDER BY id FOR UPDATE`
      const otherSession = await tx.asasSessionExam.findFirst({
        where: { exam_id: { in: examIds }, session_id: { not: id } },
      })
      if (otherSession) throw new AppError("Salah satu CBT sudah dipakai pada sesi ASAS lain.", 409)
      const now = new Date()
      const previousTokens = now >= slot.waktu_mulai && now < slot.waktu_selesai
        ? await tx.exam.findMany({
          where: { tipe: "CBT", asasSessions: { some: { session_id: id } } },
          select: { token: true, token_expires_at: true },
        }) : []
      const token = activeSessionToken(previousTokens, now)
      await tx.asasSessionExam.deleteMany({ where: { session_id: id } })
      await tx.asasProctor.deleteMany({ where: { session_id: id } })
      await tx.asasSessionExam.createMany({ data: exams.map((exam) => ({ ...exam, session_id: id })) })
      if (token) {
        await tx.exam.updateMany({
          where: { id: { in: examIds } },
          data: { token: token.code, token_expires_at: token.expiresAt },
        })
      }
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

export async function DELETE(request: NextRequest) {
  try {
    await requireAdmin()
    const { session_id: id } = parseWithSchema(z.object({ session_id: idSchema }), await request.json())
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "asas_sessions" WHERE id = ${id} FOR UPDATE`
      const slot = await tx.asasSession.findUnique({
        where: { id },
        select: { waktu_mulai: true, waktu_selesai: true, _count: { select: { exams: true } } },
      })
      if (!slot) throw new AppError("Slot jadwal ASAS tidak ditemukan.", 404)
      const now = new Date()
      if (slot._count.exams > 0 && slot.waktu_mulai <= now && now < slot.waktu_selesai) {
        throw new AppError("Slot dengan CBT yang sedang berlangsung bisa dihapus setelah sesi selesai.", 409)
      }
      await tx.asasSession.delete({ where: { id } })
    })
    return ok({ id })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAsasMonitorAccess()
    const body = await request.json()
    if (body?.action === "extend_time") {
      const input = parseWithSchema(extendSchema, body)
      const deadline = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "asas_sessions" WHERE id = ${input.session_id} FOR UPDATE`
        const session = await tx.asasSession.findUnique({
          where: { id: input.session_id },
          select: {
            waktu_mulai: true, waktu_selesai: true,
            proctors: { where: { user_id: user.id, kelas: { isEmpty: true }, user: { role: "GURU", status: { not: "DIBLOKIR" } } }, select: { user_id: true } },
          },
        })
        if (!session || (!isAdmin(user) && !session.proctors.length)) {
          throw new AppError("Hanya admin atau pengawas semua kelas dalam sesi yang bisa menambah waktu CBT.", 403)
        }
        await tx.$queryRaw`SELECT id FROM "exams" WHERE id = ${input.exam_id} FOR UPDATE`
        const exam = await tx.exam.findFirst({
          where: { id: input.exam_id, tipe: "CBT", asasSessions: { some: { session_id: input.session_id } } },
          select: { id: true, tipe: true, status: true, waktu_mulai: true, waktu_selesai: true, durasi_menit: true, _count: { select: { asasSessions: true } } },
        })
        const now = new Date()
        if (!exam?.waktu_mulai || exam.status !== "PUBLISH" || exam._count.asasSessions !== 1
          || now < session.waktu_mulai || now >= session.waktu_selesai || now < exam.waktu_mulai) {
          throw new AppError("Tambahan waktu hanya tersedia untuk CBT aktif dalam sesi ini.", 409)
        }
        const previous = examDeadline(exam, now)
        if (previous <= +now || previous !== Date.parse(input.deadline)) {
          throw new AppError("Batas waktu sudah habis atau berubah. Muat ulang monitor.", 409)
        }
        const next = Math.min(previous + input.minutes * 60_000, +session.waktu_selesai)
        if (next <= previous) throw new AppError("Batas CBT sudah mencapai akhir sesi ASAS.", 409)
        await tx.exam.update({
          where: { id: exam.id },
          data: { waktu_selesai: new Date(next), durasi_menit: Math.ceil((next - +exam.waktu_mulai) / 60_000) },
        })
        return new Date(next)
      })
      return ok({ deadline }, "Waktu CBT diperpanjang.")
    }
    if (body?.action === "release_token") {
      const { session_id: id } = parseWithSchema(tokenSchema, body)
      const token = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "asas_sessions" WHERE id = ${id} FOR UPDATE`
        const session = await tx.asasSession.findFirst({
          where: { id, ...(!isAdmin(user) ? { proctors: { some: {
            user_id: user.id, user: { role: "GURU", status: { not: "DIBLOKIR" } },
          } } } : {}) },
        })
        if (!session) throw new AppError("Anda tidak ditugaskan sebagai pengawas sesi ini.", 403)
        const now = new Date()
        if (now < session.waktu_mulai || now >= session.waktu_selesai) {
          throw new AppError("Token hanya bisa dirilis selama sesi ASAS berlangsung.", 409)
        }
        const exams = await tx.exam.findMany({
          where: { tipe: "CBT", asasSessions: { some: { session_id: id } } },
          select: { id: true, token: true, token_expires_at: true },
        })
        if (!exams.length) throw new AppError("Belum ada CBT dalam sesi ini.", 409)
        const examIds = exams.map((exam) => exam.id)
        await tx.$queryRaw`SELECT id FROM "exams" WHERE id IN (${Prisma.join(examIds)}) ORDER BY id FOR UPDATE`
        if (await tx.asasSessionExam.findFirst({ where: { exam_id: { in: examIds }, session_id: { not: id } } })) {
          throw new AppError("Ada CBT yang terhubung ke lebih dari satu sesi. Hubungi admin untuk memperbaikinya.", 409)
        }
        const existing = activeSessionToken(exams, now)
        if (existing) return existing
        const code = generateExamToken()
        const expiresAt = new Date(Math.min(now.getTime() + 600_000, session.waktu_selesai.getTime()))
        await tx.exam.updateMany({
          where: { id: { in: examIds } },
          data: { token: code, token_expires_at: expiresAt },
        })
        return { code, expiresAt }
      })
      return ok(token, "Token sesi ASAS aktif.")
    }
    if (body?.action === "reset" || body?.action === "reset_mapel") {
      const input = body.action === "reset_mapel"
        ? parseWithSchema(resetMapelSchema, body)
        : (() => {
          const { session_id, ...attempt } = parseWithSchema(resetSchema, body)
          return { session_id, mapel: null, attempts: [attempt] }
        })()
      const attemptsById = new Map(input.attempts.map((attempt) => [attempt.participant_id, attempt]))
      const ids = [...attemptsById.keys()]
      if (ids.length !== input.attempts.length) throw new AppError("Daftar percobaan memuat peserta ganda.", 400)
      const admin = isAdmin(user)
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "asas_sessions" WHERE id = ${input.session_id} FOR UPDATE`
        const session = await tx.asasSession.findUnique({
          where: { id: input.session_id },
          select: {
            waktu_mulai: true, waktu_selesai: true,
            proctors: { where: { user_id: user.id, user: { role: "GURU", status: { not: "DIBLOKIR" } } }, select: { kelas: true } },
          },
        })
        if (!session || (!admin && !session.proctors.length)) {
          throw new AppError("Anda tidak ditugaskan sebagai pengawas sesi ini.", 403)
        }
        await tx.$queryRaw`SELECT id FROM "exam_participants" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`
        const participants = await tx.examParticipant.findMany({
          where: {
            id: { in: ids },
            exam: {
              tipe: "CBT", asasSessions: { some: { session_id: input.session_id } },
              ...(input.mapel ? { paket_soal: { mata_pelajaran: input.mapel } } : {}),
            },
          },
          include: { exam: { include: { teaching_class: true } }, student: { include: { classroom: true } } },
        })
        if (participants.length !== ids.length) throw new AppError("Daftar peserta tidak cocok dengan sesi atau mapel.", 404)
        const now = new Date()
        if (now < session.waktu_mulai || now >= session.waktu_selesai) {
          throw new AppError("Sesi ASAS sudah di luar waktu pelaksanaan.", 409)
        }
        for (const participant of participants) {
          const kelas = participant.student.classroom?.name?.trim() || participant.student.kelas?.trim() || ""
          if (!canMonitorAsasClass(admin, session.proctors[0]?.kelas ?? null, kelas)
            || !doesExamMatchStudentClass(participant.exam.kelas, participant.exam.teaching_class?.kelas, participant.student.kelas || kelas)) {
            throw new AppError("Peserta tidak ditemukan di kelas yang Anda awasi.", 404)
          }
          const attempt = attemptsById.get(participant.id)!
          const eligibleStatus = attempt.expected_status
            ? participant.status === attempt.expected_status
            : participant.status === "MENGERJAKAN" || participant.status === "CURANG"
          if (!participant.waktu_mulai || participant.waktu_mulai.getTime() !== Date.parse(attempt.started_at) || !eligibleStatus) {
            throw new AppError("Status percobaan sudah berubah. Muat ulang monitor.", 409)
          }
          if (participant.exam.status !== "PUBLISH"
            || now.getTime() >= examDeadline(participant.exam, participant.waktu_mulai)) {
            throw new AppError("Ujian sudah di luar waktu pengerjaan.", 409)
          }
        }
        await tx.examAnswer.deleteMany({ where: { participant_id: { in: ids } } })
        await tx.examParticipant.updateMany({
          where: { id: { in: ids } },
          data: {
            status: "BELUM_MULAI", waktu_mulai: null, waktu_selesai: null, nilai_akhir: null,
            violation_count: 0, catatan_guru: `Ujian di-reset oleh pengawas #${user.id}.`,
          },
        })
      })
      return ok({ count: ids.length }, "Sesi peserta direset. Peserta bisa mulai ulang dengan sisa waktu ujian.")
    }
    const input = parseWithSchema(unlockSchema, body)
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
    const hasScheduleAccess = hasModuleAccess(user.role, user.modules, "/api/asas-monitor")
    const managesExam = admin || (hasScheduleAccess && !!participant && ownExamIds.has(participant.exam_id))
    if (!participant || !doesExamMatchStudentClass(participant.exam.kelas, participant.exam.teaching_class?.kelas, participant.student.kelas || kelas)
      || !canMonitorAsasClass(managesExam, assignment ? assignment.kelas : null, kelas)) {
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
