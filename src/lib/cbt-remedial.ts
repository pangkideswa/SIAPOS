export const ungradedEssay = {
  nilai: null,
  jawaban_esai: { not: null },
  bank_soal: { tipe_soal: "ESAI" as const },
}

export function remedialFinalScore(base: number, remedial: number, kkm: number): number {
  return Math.max(base, Math.min(remedial, kkm))
}
