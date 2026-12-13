# Role and notification flow design

## Intent

Finish the paused role and notification work without implementing the Wali pages. Prevent ordinary admins from granting or taking over `super_admin` accounts, and make publication notifications consistent, single-delivery, and based on server-side recipients.

## Goals

- Enforce `super_admin` privilege boundaries in the user API, not only in form options.
- Keep admins able to manage ordinary users and existing manageable roles.
- Make the server the source of truth for notifications created by material, assignment, and announcement publication.
- Avoid duplicate UI/API notification broadcasts and stop returning fake notification IDs.
- Refresh the current user's notification list from persisted data after a broadcast.

## Non-goals

- Building the Wali dashboard, student list, or reports.
- Persisting the notification preference switch in Pengaturan.
- Adding browser push, email, or other delivery channels.
- Changing database schema or adding a migration.
- Redesigning notification visuals.

## Approaches

1. **UI-only role restriction and fake-ID cleanup.** Smallest patch, but direct API requests could still elevate roles and publication notifications could still duplicate or target every student. Rejected.
2. **Server-enforced role policy and server-owned publication notifications.** Protect role operations at the API boundary, move publication-transition notification decisions to backend services, remove duplicate client broadcasts, and return a real delivery acknowledgement. Selected because it fixes the underlying authorization and delivery paths without a schema change.

## Design

### Role authorization

- Keep admin access to ordinary user management.
- Only `super_admin` may create a `super_admin` user.
- Only `super_admin` may edit or delete an existing `super_admin` account.
- Apply the checks to create, update, and delete API handlers before invoking the user service; unauthorized operations return 403.
- Do not rely on the role select options as an authorization control.

### Notification delivery

- Treat successful server-side create/update operations as the source of truth for material, assignment, and announcement publication notifications.
- Notify on initial publication and on a transition from a non-published status to published; do not send again for edits that leave an item published.
- Gate update notifications on the persisted status transition so sequential retries after publication do not send again. General idempotency for concurrent/replayed create requests is out of scope.
- Preserve the existing backend recipient scopes, especially class-specific student recipients.
- Remove the corresponding fire-and-forget UI broadcasts so one publication cannot generate duplicate or overly broad notifications.
- Have the notification POST endpoint return a real acknowledgement such as the number of persisted recipients, never a fabricated `Notifikasi` with a timestamp-derived ID.
- After a broadcast, refresh the current user's list from the API and emit the refreshed cache, so the sender sees a notification only if they are an actual recipient.
- If publication succeeds but notification persistence fails, keep the published content and show a clear warning that its notification was not sent.

## Constraints and calls

- No schema or dependency changes.
- Keep the existing notification types and in-app UI.
- Existing local edits in the footer and top bar are unrelated and must remain untouched.
- The current checkout is `feat/reliability-database-recovery`, behind `origin/master`; implement against the checked-out code and avoid merging or switching branches as part of this task.
- Notification delivery is best-effort relative to publication: a notification failure must not undo saved content.

## Verification

- Focused tests prove an admin cannot create, edit, or delete a `super_admin` account, while ordinary admin management remains allowed.
- Focused tests prove notification triggers happen once on publication transitions and retain existing recipient scoping.
- Typecheck and lint the changed code; run relevant tests.
