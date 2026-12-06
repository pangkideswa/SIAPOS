const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

export function examTimeInput(value: string) {
  return value ? new Date(Date.parse(value) + WIB_OFFSET_MS).toISOString().slice(0, 16) : ""
}

export function examTimeIso(value: string) {
  return value ? new Date(`${value}+07:00`).toISOString() : undefined
}
