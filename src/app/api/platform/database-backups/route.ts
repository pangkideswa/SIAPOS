import { z } from "zod"
import { requireSuperAdmin } from "@/auth/api-authorization"
import { apiError, created, ok, parseWithSchema } from "@/lib/api-utils"
import {
  callRecoveryWorker,
  recoveryJobSchema,
  recoveryWorkerBackupsSchema,
  recoveryWorkerConfigurationSchema,
} from "@/lib/database-recovery-worker"

const jobInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("backup") }).strict(),
  z.object({
    type: z.literal("restore"),
    backupId: z.string().uuid(),
    confirmTarget: z.string().trim().min(1).max(100),
  }).strict(),
])

export async function GET() {
  try {
    await requireSuperAdmin()
    const [configuration, backupList] = await Promise.all([
      callRecoveryWorker("/v1/config", recoveryWorkerConfigurationSchema),
      callRecoveryWorker("/v1/backups", recoveryWorkerBackupsSchema),
    ])
    return ok({
      configuration,
      backups: backupList.backups,
    })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSuperAdmin()
    const input = parseWithSchema(jobInput, await request.json())
    const result = await callRecoveryWorker("/v1/jobs", z.object({
      job: recoveryJobSchema,
    }), {
      method: "POST",
      body: JSON.stringify({ ...input, actorId: String(user.id) }),
    })
    return created(result.job, "Operasi pemulihan database dimulai.")
  } catch (error) {
    return apiError(error)
  }
}
