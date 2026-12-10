import { z } from "zod"
import { requireSuperAdmin } from "@/auth/api-authorization"
import { apiError, created, parseWithSchema } from "@/lib/api-utils"
import { schoolService } from "@/services/school.service"

const input = z.object({
  schoolId: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(72),
})

export async function POST(request: Request) {
  try {
    await requireSuperAdmin()
    return created(await schoolService.createFirstAdmin(parseWithSchema(input, await request.json())))
  } catch (error) {
    return apiError(error)
  }
}
