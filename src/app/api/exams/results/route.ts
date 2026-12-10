import "server-only"
import { ok, apiError } from "@/lib/api-utils"
import { requireApiUser } from "@/auth/api-authorization"
import { getExamResults } from "@/services/exam-results.service"

export async function GET() {
  try {
    const user = await requireApiUser("super_admin", "admin", "guru", "siswa")
    return ok(await getExamResults(user))
  } catch (error) {
    return apiError(error)
  }
}
