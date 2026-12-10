import { z } from "zod"
import { requireSuperAdmin } from "@/auth/api-authorization"
import { apiError, ok, parseWithSchema } from "@/lib/api-utils"
import { schoolService } from "@/services/school.service"

const input = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  package: z.enum(["POS", "CBT", "ALL_IN_ONE"]).nullable(),
  start: z.union([z.string().date(), z.literal("")]),
  end: z.union([z.string().date(), z.literal("")]),
}).refine(({ package: plan, start, end }) => plan ? start && end && start <= end : !start && !end, {
  message: "Pilih rentang masa aktif yang valid untuk paket sekolah.",
})

export async function GET() {
  try {
    await requireSuperAdmin()
    return ok(await schoolService.list())
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    await requireSuperAdmin()
    return ok(await schoolService.save(parseWithSchema(input, await request.json())))
  } catch (error) {
    return apiError(error)
  }
}
