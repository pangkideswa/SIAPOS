import { z } from "zod"
import { APP_MODULES } from "@/auth/module-policy"

export const roleDefinitionSchema = z.object({
  name: z.string().trim().min(2).max(80),
  base_role: z.enum(["admin", "guru", "siswa", "wali"]),
  modules: z.array(z.enum(APP_MODULES)).min(1, "Pilih minimal satu modul").transform((v) => [...new Set(v)]),
}).strict()

export const updateRoleDefinitionSchema = roleDefinitionSchema
