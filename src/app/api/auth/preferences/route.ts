import { NextRequest } from "next/server"
import { getCurrentUser } from "@/auth/session"
import { accountPreferencesSchema } from "@/lib/validations/auth.schemas"
import { apiError, ok, parseWithSchema, unauthorized } from "@/lib/api-utils"
import { prisma } from "@/lib/prisma"

export async function PATCH(request: NextRequest) { try {
  const user = await getCurrentUser(); if (!user) return unauthorized()
  const input = parseWithSchema(accountPreferencesSchema, await request.json())
  await prisma.user.update({ where: { id: user.id }, data: input })
  return ok(input, "Preferensi disimpan")
} catch (e) { return apiError(e, 422) } }
