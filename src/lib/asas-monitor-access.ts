export function canMonitorAsasClass(
  managesExam: boolean,
  assignedClasses: readonly string[] | null,
  studentClass: string,
) {
  return managesExam || (assignedClasses !== null
    && (assignedClasses.length === 0 || assignedClasses.some((name) => name.trim() === studentClass.trim())))
}
