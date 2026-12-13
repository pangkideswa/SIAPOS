# SIAPOS Database Recovery

## Scope and safeguards

The worker creates encrypted logical archives of the SIAPOS `public` schema.
That includes SIAPOS user, academic, and operational records. It deliberately
does not dump or restore Supabase-managed schemas such as `auth`, `storage`, or
`extensions`; use Supabase's provider-managed backups/PITR to recover the
project platform itself.

Backup archives are encrypted with AES-256-GCM in the worker before upload,
stored in a private S3-compatible Supabase Storage bucket, and removed after
30 days. Recovery audit events are written as unique objects to a separate
private bucket and retained for 365 days. The encryption key is required to
read any archive: store it in the worker's secret manager and an independently
secured recovery location. Do not rotate or discard it until all archives
encrypted with it have expired or been re-encrypted.

Restore first creates an encrypted safety archive, then uses `pg_restore` with
`--clean` and a single transaction on the explicitly labeled target. Only
objects included in the selected `public` archive are replaced; Supabase
platform schemas are not touched. The operation can interrupt application
queries. A worker restart marks an in-progress job as interrupted; verify the
database state before retrying.

## Supabase setup

1. Create two **private** Supabase Storage buckets, for example
   `siapos-database-backups` and `siapos-recovery-audit`. Configure the archive
   bucket's object size limit for the expected compressed dump size and check
   the Supabase project's storage limits.
2. Create Supabase S3 access keys for the worker. Use the S3 endpoint
   `https://<project-ref>.supabase.co/storage/v1/s3` and region `us-east-1`.
   Do not use the Supabase service-role key as an S3 secret.
3. Use a direct PostgreSQL connection for `SUPABASE_DIRECT_URL`. The worker
   prefers this variable over `SUPABASE_DATABASE_URL` and `DATABASE_URL`;
   pooled transaction connections are not suitable for `pg_dump`.
4. Generate a 32-byte encryption key and a separate random worker token, for
   example with `openssl rand -base64 32` and `openssl rand -hex 32`. Store
   both as secrets. Never paste them into source control, issue comments, or
   client-side settings.

## Worker deployment

Build the host-agnostic container from the repository root:

```powershell
docker build -t siapos-recovery-worker -f recovery-worker/Dockerfile recovery-worker
```

Configure these server-only worker variables in the container host:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_DIRECT_URL` | Direct PostgreSQL URL for the environment this worker serves |
| `DATABASE_RECOVERY_WORKER_TOKEN` | Shared random token used only between Vercel and the worker |
| `BACKUP_S3_ENDPOINT` | Supabase Storage S3 endpoint |
| `BACKUP_S3_ACCESS_KEY_ID` / `BACKUP_S3_SECRET_ACCESS_KEY` | Supabase-generated S3 credentials |
| `BACKUP_S3_REGION` | `us-east-1` for Supabase Storage |
| `BACKUP_BUCKET` | Private archive bucket name |
| `BACKUP_AUDIT_BUCKET` | Separate private audit bucket name |
| `BACKUP_ENCRYPTION_KEY` | Base64-encoded 32-byte AES key |
| `RECOVERY_TARGET_LABEL` | Human-readable target shown before destructive restore |
| `RECOVERY_ENVIRONMENT` | `staging` or `production` |
| `RECOVERY_RESTORE_ENABLED` | Must be `true` to enable restores |
| `RECOVERY_PRODUCTION_RESTORE_ENABLED` | Additional explicit production restore gate; default `false` |

Run one worker replica per target. The worker serializes jobs within that
replica and persists job state in the audit bucket; do not scale it horizontally
without adding a distributed lease. Ensure the host keeps one worker available
for retention cleanup and long-running PostgreSQL commands.

In Vercel, configure `DATABASE_RECOVERY_WORKER_URL` and the same
`DATABASE_RECOVERY_WORKER_TOKEN` as server-only variables. The application
returns an unavailable status and keeps recovery controls closed if these
values or the worker are missing.

The worker uses PostgreSQL 17 client tools. Before deployment, verify the
Supabase server major version and rebuild the image with a compatible client
when upgrading PostgreSQL.

## Staging drill and production gate

No staging environment is currently configured. Until it exists:

- Keep `RECOVERY_RESTORE_ENABLED=false` for production.
- Production restore also requires
  `RECOVERY_PRODUCTION_RESTORE_ENABLED=true`; do not set it before a passing
  staging drill.
- Manual backup creation may be enabled independently after the bucket,
  credentials, key escrow, and worker connectivity have been validated.

For the drill, deploy a separate staging worker with a staging-only direct
database URL, target label, buckets, and encryption key. Create a backup,
confirm it is visible only to a superadmin, restore it to staging, and verify
representative application records and application startup. Never use a
production URL for the drill. Record the operator, timestamp, archive ID,
result, and any recovery time in the external audit bucket.

Supabase's scheduled backup and PITR availability depends on the project plan.
Verify that provider-level recovery separately; it complements, but does not
replace, the SIAPOS logical archives. For a future Cloudflare R2 migration,
replace the S3 endpoint and credentials and run another staging drill before
retiring Supabase Storage.
