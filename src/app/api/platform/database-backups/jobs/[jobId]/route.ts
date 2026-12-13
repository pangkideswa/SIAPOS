import { z } from "zod"
import { requireSuperAdmin } from "@/auth/api-authorization"
import { apiError, ok, parseWithSchema } from "@/lib/api-utils"
import { callRecoveryWorker, recoveryJobSchema } from "@/lib/database-recovery-worker"

const jobIdSchema = z.string().uuid()

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    await requireSuperAdmin()
    const { jobId } = await params
    const validJobId = parseWithSchema(jobIdSchema, jobId)
    const result = await callRecoveryWorker(
      `/v1/jobs/${encodeURIComponent(validJobId)}`,
      z.object({ job: recoveryJobSchema })
    )
    return ok(result.job)
  } catch (error) {
    return apiError(error)
  }
}
