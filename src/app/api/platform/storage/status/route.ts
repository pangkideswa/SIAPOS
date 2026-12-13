import { requireSuperAdmin } from "@/auth/api-authorization"
import { apiError, ok } from "@/lib/api-utils"
import { checkAppsScriptStorageHealth, isAppsScriptStorageConfigured } from "@/lib/storage/apps-script-storage"

export async function GET() {
  try {
    await requireSuperAdmin()
    if (!isAppsScriptStorageConfigured()) return ok({ configured: false, reachable: false })
    try {
      const health = await checkAppsScriptStorageHealth()
      return ok({ configured: true, reachable: true, service: health.service, version: health.version, checkedAt: health.timestamp })
    } catch {
      return ok({ configured: true, reachable: false })
    }
  } catch (error) { return apiError(error) }
}
