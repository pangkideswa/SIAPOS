export const QUESTION_GRADES = ["X", "XI", "XII"] as const

export function isQuestionGrade(value: unknown): value is (typeof QUESTION_GRADES)[number] {
  return QUESTION_GRADES.some((grade) => grade === value)
}

export function gradeLevel(value: string | null | undefined) {
  const match = value?.trim().toUpperCase().match(/^(?:KELAS\s+)?(XII|XI|X|12|11|10)\b/)
  const grade = match?.[1]
  if (grade === "10") return "X"
  if (grade === "11") return "XI"
  if (grade === "12") return "XII"
  return isQuestionGrade(grade) ? grade : null
}

export function questionMatchesPackage(
  question: { tingkat?: string | null; mata_pelajaran: string },
  grade: string | null | undefined,
  subject: string,
) {
  const targetGrade = gradeLevel(grade)
  return (question.tingkat ?? null) === (targetGrade ?? null)
    && question.mata_pelajaran.trim().toLowerCase() === subject.trim().toLowerCase()
}
