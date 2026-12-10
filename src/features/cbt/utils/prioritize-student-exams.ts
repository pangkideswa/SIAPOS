type StudentExam = {
  status: string
  participant?: { status: string } | null
}

export function prioritizePublishedExams<T extends StudentExam>(exams: T[]): T[] {
  return [...exams].sort((a, b) => {
    const aPriority = a.status === "PUBLISH" && a.participant?.status !== "SELESAI"
    const bPriority = b.status === "PUBLISH" && b.participant?.status !== "SELESAI"
    return Number(bPriority) - Number(aPriority)
  })
}
