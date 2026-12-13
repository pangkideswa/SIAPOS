export interface PublicationMutationResult<T> {
  value: T
  notificationWarning?: string
}

export function isNewPublication(previouslyPublished: boolean, currentlyPublished: boolean): boolean {
  return !previouslyPublished && currentlyPublished
}

export async function attemptNotificationDelivery(
  deliver: () => Promise<unknown>,
  logContext: string,
  warning: string
): Promise<string | undefined> {
  try {
    await deliver()
    return undefined
  } catch (error) {
    console.error(logContext, error)
    return warning
  }
}
