import { apiFetch } from '@/lib/client-api'
import type { TeacherSubject } from '@/types'

interface TeacherSubjectFilters {
  teacher_id?: number
  subject_id?: number
  class_id?: number
  page?: number
  per_page?: number
}

type TeacherSubjectInput = Pick<TeacherSubject, "teacher_id" | "subject_id" | "class_id">

export const teacherSubjectService = {
  getAll: async (filters: TeacherSubjectFilters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.append(key, String(value))
    })
    const list = await apiFetch<TeacherSubject[]>(
      `/api/teacher-subjects?${params.toString()}`
    )
    return {
      data: list,
      meta: {
        current_page: 1,
        last_page: 1,
        per_page: Math.max(1, list.length),
        total: list.length,
      },
    }
  },
  create: async (data: TeacherSubjectInput) => {
    return apiFetch<TeacherSubject>('/api/teacher-subjects', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  update: async ({ id, data }: { id: number; data: TeacherSubjectInput }) => {
    return apiFetch<TeacherSubject>(`/api/teacher-subjects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },
  delete: async (id: number) => {
    return apiFetch<null>(`/api/teacher-subjects/${id}`, {
      method: 'DELETE',
    })
  },
}
