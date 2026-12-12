# SIAPOS Reliability and Database Recovery Design

## Intent

Stabilize the existing SIAPOS application before adding operational recovery
tools. The goal is to make routine changes easier to validate and production
data safer to recover, with backup and restore initially controlled only by
superadmins.

## Current state

- TypeScript check and the existing nine tests pass.
- ESLint has no errors and 88 warnings remain; the remaining work should avoid
  unrelated refactoring while resolving them.
- The production build succeeds with the 4 GB Node heap configured in
  `package.json`.
- A GitHub Actions workflow now runs typecheck, lint, tests, and build.
- A debug student-exams API route, mock/dummy fallbacks, and an unfinished AI
  task-generation TODO need a focused production-path review.
- PostgreSQL and Prisma 7 are used. `School` and `SchoolAdmin` currently
  register schools, but the academic data models do not reference a school.
- The current deployment is Vercel with Supabase PostgreSQL and Supabase
  Storage. The user confirmed both providers are in use now and may move to
  Cloudflare in the future. No backup bucket or long-running recovery worker
  is configured.
- The worktree already contains an edit to `src/components/layout/top-bar.tsx`
  and an untracked path named ` -m `. Neither is part of this design and both
  must be preserved.

## Goals

1. Remove all current ESLint errors and warnings without broad unrelated
   refactoring.
2. Make typecheck, lint, focused tests, and production build reproducible in
   CI; resolve the build memory failure without skipping type validation.
3. Add focused tests for the critical authorization and CBT/grade flows that
   are most important to this change.
4. Remove or appropriately protect debug-only and success-shaped mock
   behavior in production paths; resolve the identified unfinished AI task
   generator behavior without silently claiming it works.
5. Add a superadmin-only workflow for creating and restoring a whole-database
   PostgreSQL backup, with explicit confirmation and auditable outcomes.
6. Document backup storage, retention, recovery steps, and a staging restore
   drill.

## Non-goals

- Per-school backup or restore in this release.
- Implementing tenant isolation across SIAPOS. School-level access is unsafe
  until academic records are consistently associated with a school and
  authorization is tenant-scoped.
- Cleaning unrelated code, changing existing user work, or running database
  migrations/resets/seeds against production.
- Adding a new hosted backup provider without confirming the deployment and
  storage environment.

## Approaches

1. **Recommended: stabilize first, then superadmin whole-database recovery.**
   Fix lint/build/CI and targeted tests, then add a controlled superadmin
   workflow that backs up and restores the entire PostgreSQL database. Use
   encrypted private storage and a separate containerized recovery worker;
   never expose database credentials or shell arguments to the browser.
   Defer per-school backups until tenant isolation exists.
2. **Build tenant isolation before recovery tools.** Scope all academic data
   and access to a school, then offer separate school backups. This supports
   future school admins but is a substantially larger foundational project
   and does not provide immediate recovery for the current system.
3. **Use provider snapshots and operator procedures only.** This avoids
   building destructive application workflows and is the smallest change,
   but does not let superadmins manage recovery from SIAPOS.

The recommended approach is option 1 because it addresses current recovery
needs without pretending the existing school registry is tenant isolation.

## Proposed behavior

- Every backup/restore API action checks `super_admin` on the server.
- Backup scope is the complete database, including identity and academic
  records; the UI clearly states this scope.
- Backups are private, encrypted in transit and at rest, and retained under a
  documented policy. The initial default is manual backups initiated by a
  superadmin and 30-day retention. Backup listings do not expose credentials
  or public object URLs. The worker applies AES-256-GCM archive encryption
  before upload and keeps recovery audit events for 365 days in a distinct
  private bucket.
- Restore is a destructive whole-database operation. It requires a separate
  explicit confirmation, identifies the selected backup and the currently
  configured database target, records an audit result, and reports failures
  explicitly. A single superadmin may perform it. It must not be initiated by
  a general admin or a school admin.
- Restore execution must use an environment that can run the required
  PostgreSQL restore operation reliably; a request handler must not pretend
  an asynchronous or timed-out operation succeeded.
- Vercel is the control plane only. A dedicated container worker performs
  logical PostgreSQL dumps/restores; database credentials and worker
  credentials remain server-side and are never passed to the browser.
- Supabase Storage is the initial archive provider, using a distinct private
  backup bucket and TLS-only access. The worker must not use a public object
  URL. Keep storage-provider operations behind a small boundary so a future
  Cloudflare R2 migration does not change application authorization or
  restore-confirmation behavior.
- Supabase's provider-managed scheduled backups/PITR remain a separate
  recovery mechanism, not the manual archives managed by SIAPOS. See
  [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups).
- Restore operations and outcomes must be recorded outside the database
  being restored, because restoring an older snapshot can erase an in-database
  audit row.
- School-scoped backup/restore remains disabled until a separate design and
  implementation establish tenant ownership and isolation throughout the
  schema and server authorization.

## Constraints and open implementation decisions

- The user selected a separate worker and confirmed Supabase PostgreSQL and
  Supabase Storage for the current deployment. The exact worker host and
  Supabase plan are not known yet; do not assume provider-managed backup
  retention or PITR is enabled.
- The worker will be delivered as a host-agnostic Docker container and remain
  disabled until its URL and server-only credentials are configured. Deploying
  or provisioning a production host is not part of this repository change.
- A separate private Supabase Storage bucket will store uniquely named
  recovery audit events outside the restored database. The application and
  worker must never overwrite prior event objects.
- No staging environment is currently available. Automated tests may validate
  authorization, confirmation, job state, and worker protocol, but a real
  restore drill must be completed against staging before production activation.
- The worker must support a future object-storage provider change without
  changing the authorization or destructive-action safeguards.
- Existing Supabase Storage helpers are designed for application files, not
  database archives; create dedicated limits, bucket configuration, retention,
  and monitoring for backup objects.
- The initial retention and approval defaults are manual/30 days and one
  superadmin with explicit confirmation; change them only if operational
  requirements demand it.
- Assess Vercel and database capacity for future multi-school usage separately;
  that assessment does not enable per-school data access or backup.
- Do not assume a `School` foreign key exists on application records.
- Preserve the current uncommitted `top-bar.tsx` edit and the untracked ` -m `
  path.

## Delivery order

1. Establish clean lint/typecheck/test/build checks and add CI.
2. Add focused authorization and CBT/grade regression tests.
3. Remove the identified debug/mock production behavior and finish or clearly
   disable the unfinished AI task-generation path.
4. Implement a containerized PostgreSQL worker and private Supabase archive
   storage; keep the controls disabled until the worker is configured and a
   staging restore drill has passed.
5. Update README and deployment documentation, then perform a staging backup
   and restore drill before production use.

## Acceptance criteria

- `npm run lint`, `npx tsc --noEmit`, the project test command, and
  `npm run build` pass in the documented CI environment.
- Added tests exercise denied non-superadmin backup/restore access, invalid
  restore confirmation/input, and representative critical CBT/grade behavior.
- Production API responses never reveal stack traces, database URLs, or backup
  storage credentials.
- A superadmin can create and restore a full SIAPOS application-schema backup through the
  approved workflow, and the staging drill verifies restored records and
  application startup.
- No school admin can access global backups or another school's data.
