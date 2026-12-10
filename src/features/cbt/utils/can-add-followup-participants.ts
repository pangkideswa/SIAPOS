export function canAddFollowupParticipants(examStatus: string, participantStatuses: readonly string[]) {
  return (examStatus === "DRAFT" || examStatus === "PUBLISH")
    && participantStatuses.every((status) => status === "BELUM_MULAI")
}
