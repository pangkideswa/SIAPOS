export const appsScriptCategories = [
  "platform_branding", "database_backups", "school_branding", "avatars",
  "bank_soal", "materials", "assignments", "submissions",
] as const
export type AppsScriptCategory = (typeof appsScriptCategories)[number]
