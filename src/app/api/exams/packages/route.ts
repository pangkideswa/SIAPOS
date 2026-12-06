import "server-only"
import { NextRequest } from "next/server"
import { paketSoalService } from "@/services/paket-soal.service"
import { ok, created, apiError } from "@/lib/api-utils"
import { getTeacherId, requireApiUser } from "@/auth/api-authorization"

export async function GET() {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    
    if (user.role === "guru") {
      const teacher = await import("@/lib/prisma").then(m => m.prisma.teacher.findUnique({
        where: { user_id: user.id },
        select: { id: true }
      }))
      if (!teacher) return ok([])
      const items = await paketSoalService.getAll(teacher.id)
      return ok(items)
    }

    const items = await paketSoalService.getAll()
    return ok(items)
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru")
    const body = await request.json()
    
    const guruId = user.role === "guru" ? await getTeacherId(user) : body.guru_id
    if (user.role === "guru" && !guruId) return apiError(new Error("Profil guru tidak ditemukan."), 403)

    const createdItem = await paketSoalService.create({
      ...body,
      guru_id: guruId
    })
    return created(createdItem, "Paket Soal berhasil ditambahkan")
  } catch (error) {
    return apiError(error)
  }
}
