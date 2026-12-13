import "server-only"
import { Prisma, type Material } from "@/generated/prisma/client"
import { materialRepository } from "@/repositories/material.repository"
import { teachingClassRepository } from "@/repositories/teaching-class.repository"
import { studentRepository } from "@/repositories/student.repository"
import { notifikasiService } from "@/services/notifikasi.service"
import {
  toMaterialStatus,
  toMaterialStatusDb,
} from "@/lib/db-mappers"
import {
  attemptNotificationDelivery,
  isNewPublication,
  type PublicationMutationResult,
} from "@/services/publication-notification"
import type { Materi, MateriFormData } from "@/features/materi/types/materi"

function toMateri(row: Material): Materi {
  return {
    id: row.id,
    judul: row.judul,
    deskripsi: row.deskripsi ?? "",
    kelas_mengajar_id: row.teaching_class_id ?? 0,
    guru_nama: row.guru_nama ?? "",
    mata_pelajaran: row.mata_pelajaran ?? "",
    kelas: row.kelas ?? "",
    pertemuan: row.pertemuan,
    jenis_materi: (row.jenis_materi as Materi["jenis_materi"]) ?? "Lainnya",
    thumbnail_url: row.thumbnail_url,
    lampiran: Array.isArray(row.lampiran)
      ? (row.lampiran as unknown as Materi["lampiran"])
      : [],
    video_url: row.video_url,
    link_drive: row.link_drive,
    link_eksternal: row.link_eksternal,
    isi_materi: row.isi_materi ?? "",
    status: toMaterialStatus(row.status),
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  }
}

function toMateriCreate(data: MateriFormData): Prisma.MaterialUncheckedCreateInput {
  return {
    teaching_class_id: data.kelas_mengajar_id || null,
    judul: data.judul,
    deskripsi: data.deskripsi || null,
    guru_nama: data.guru_nama || null,
    mata_pelajaran: data.mata_pelajaran || null,
    kelas: data.kelas || null,
    pertemuan: data.pertemuan,
    jenis_materi: data.jenis_materi,
    thumbnail_url: data.thumbnail_url,
    lampiran:
      data.lampiran.length > 0
        ? (data.lampiran as unknown as Prisma.InputJsonValue)
        : undefined,
    video_url: data.video_url,
    link_drive: data.link_drive,
    link_eksternal: data.link_eksternal,
    isi_materi: data.isi_materi || null,
    status: toMaterialStatusDb(data.status),
  }
}

async function notifyMaterialPublished(row: Material): Promise<void> {
  if (!row.teaching_class_id) return
  const teachingClass = await teachingClassRepository.findById(row.teaching_class_id)
  if (!teachingClass?.classroom_id) return
  const students = await studentRepository.findByClassroomId(teachingClass.classroom_id)
  const userIds = students.map((student) => student.user_id).filter(Boolean) as number[]
  if (userIds.length === 0) return

  await notifikasiService.createForUsers({
    user_ids: userIds,
    tipe: "materi",
    judul: "Materi Baru",
    pesan: `Materi baru "${row.judul}" ditambahkan pada mata pelajaran ${row.mata_pelajaran || teachingClass.mata_pelajaran}.`,
    href: `/siswa/materi/${row.id}`,
  })
}

export const materialService = {
  async getAll(): Promise<Materi[]> {
    const rows = await materialRepository.findAll()
    return rows.map(toMateri)
  },

  async getById(id: number): Promise<Materi | null> {
    const row = await materialRepository.findById(id)
    return row ? toMateri(row) : null
  },

  async getByKelasMengajar(kelasMengajarId: number): Promise<Materi[]> {
    const rows = await materialRepository.findByTeachingClassId(kelasMengajarId)
    return rows.map(toMateri)
  },

  async create(data: MateriFormData): Promise<PublicationMutationResult<Materi>> {
    const row = await materialRepository.create(toMateriCreate(data))
    const notificationWarning = toMaterialStatus(row.status) === "Publish"
      ? await attemptNotificationDelivery(
          () => notifyMaterialPublished(row),
          "Failed to send material notification:",
          "Materi berhasil disimpan, tetapi notifikasi siswa gagal dikirim."
        )
      : undefined

    return { value: toMateri(row), notificationWarning }
  },

  async update(id: number, data: MateriFormData): Promise<PublicationMutationResult<Materi> | null> {
    const previous = await materialRepository.findById(id)
    if (!previous) return null
    const row = await materialRepository.update(id, toMateriCreate(data))
    if (!row) return null
    const notificationWarning = isNewPublication(
      toMaterialStatus(previous.status) === "Publish",
      toMaterialStatus(row.status) === "Publish"
    )
      ? await attemptNotificationDelivery(
          () => notifyMaterialPublished(row),
          "Failed to send material notification:",
          "Materi berhasil dipublikasikan, tetapi notifikasi siswa gagal dikirim."
        )
      : undefined
    return { value: toMateri(row), notificationWarning }
  },

  async setStatus(id: number, status: Materi["status"]): Promise<PublicationMutationResult<Materi> | null> {
    const previous = await materialRepository.findById(id)
    if (!previous) return null
    const row = await materialRepository.update(id, {
      status: toMaterialStatusDb(status),
    })
    if (!row) return null
    const notificationWarning = isNewPublication(
      toMaterialStatus(previous.status) === "Publish",
      toMaterialStatus(row.status) === "Publish"
    )
      ? await attemptNotificationDelivery(
          () => notifyMaterialPublished(row),
          "Failed to send material notification:",
          "Materi berhasil dipublikasikan, tetapi notifikasi siswa gagal dikirim."
        )
      : undefined
    return { value: toMateri(row), notificationWarning }
  },

  async remove(id: number): Promise<boolean> {
    await materialRepository.delete(id)
    return true
  },
}
