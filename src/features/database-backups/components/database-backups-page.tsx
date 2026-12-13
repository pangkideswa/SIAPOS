"use client"

import { useCallback, useEffect, useState } from "react"
import { AlertTriangle, Database, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { apiFetch } from "@/lib/client-api"
import type {
  DatabaseBackup,
  RecoveryJob,
  RecoveryWorkerConfiguration,
} from "@/lib/database-recovery-worker"

interface RecoveryPageData {
  configuration: RecoveryWorkerConfiguration
  backups: DatabaseBackup[]
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatDate(value: string | null) {
  if (!value) return "Waktu tidak tersedia"
  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

export function DatabaseBackupsPage() {
  const [pageData, setPageData] = useState<RecoveryPageData | null>(null)
  const [activeJob, setActiveJob] = useState<RecoveryJob | null>(null)
  const [selectedBackup, setSelectedBackup] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const activeJobId = activeJob?.id
  const activeJobStatus = activeJob?.status

  const refresh = useCallback(async () => {
    try {
      const result = await apiFetch<RecoveryPageData>("/api/platform/database-backups")
      setPageData(result)
      setError("")
    } catch (requestError) {
      setPageData(null)
      setError(
        (requestError as { message?: string })?.message ||
          "Gagal memuat informasi pemulihan database."
      )
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!activeJobId || !activeJobStatus || ["completed", "failed"].includes(activeJobStatus)) return

    let cancelled = false
    let timeout: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const job = await apiFetch<RecoveryJob>(
          `/api/platform/database-backups/jobs/${encodeURIComponent(activeJobId)}`
        )
        if (cancelled) return
        setActiveJob(job)
        if (["completed", "failed"].includes(job.status)) {
          await refresh()
        } else {
          timeout = setTimeout(() => void poll(), 2500)
        }
      } catch (requestError) {
        if (cancelled) return
        setError(
          (requestError as { message?: string })?.message ||
            "Status pekerjaan belum dapat diperiksa."
        )
        timeout = setTimeout(() => void poll(), 5000)
      }
    }
    timeout = setTimeout(() => void poll(), 1500)
    return () => {
      cancelled = true
      clearTimeout(timeout)
    }
  }, [activeJobId, activeJobStatus, refresh])

  async function startJob(input: { type: "backup" } | {
    type: "restore"
    backupId: string
    confirmTarget: string
  }) {
    if (isLoading) return
    setIsLoading(true)
    setError("")
    try {
      const job = await apiFetch<RecoveryJob>("/api/platform/database-backups", {
        method: "POST",
        body: JSON.stringify(input),
      })
      setActiveJob(job)
      setConfirmation("")
    } catch (requestError) {
      setError(
        (requestError as { message?: string })?.message ||
          "Tidak dapat memulai operasi pemulihan."
      )
    } finally {
      setIsLoading(false)
    }
  }

  const configuration = pageData?.configuration
  const operationRunning = activeJob
    ? ["queued", "running"].includes(activeJob.status)
    : false

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup & Restore Database"
        description="Kelola arsip data aplikasi SIAPOS sebagai Super Admin."
        action={
          <Button
            variant="outline"
            onClick={() => void refresh()}
            disabled={isLoading}
          >
            <RefreshCw className="mr-2 size-4" />
            Muat ulang
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="size-5" />
            Cakupan dan dampak
          </CardTitle>
          <CardDescription>
            Backup mencakup schema aplikasi SIAPOS <code>public</code>, termasuk
            akun SIAPOS dan data akademik. Schema internal Supabase seperti{" "}
            <code>auth</code>, <code>storage</code>, dan <code>extensions</code>{" "}
            tidak diubah; gunakan backup/PITR Supabase untuk pemulihan project
            secara penuh.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>Arsip bersifat privat dan dihapus otomatis setelah 30 hari.</p>
          <p>Restore membuat safety backup terlebih dahulu, lalu mengganti objek schema aplikasi yang ada di arsip.</p>
          <p>Selama restore, sebagian aplikasi mungkin tidak dapat diakses.</p>
        </CardContent>
      </Card>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {!pageData && !error ? (
        <p role="status" className="text-sm text-muted-foreground">
          Memuat status worker backup…
        </p>
      ) : pageData ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Worker pemulihan</CardTitle>
              <CardDescription>
                Target: {configuration?.targetLabel} · Lingkungan: {configuration?.environment}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {!configuration?.restoreEnabled && (
                <p className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  Restore belum diaktifkan. Jalankan dan verifikasi drill restore
                  pada staging sebelum membuka restore produksi.
                </p>
              )}
              <Button
                onClick={() => void startJob({ type: "backup" })}
                disabled={isLoading || operationRunning}
              >
                {isLoading ? "Memulai…" : "Buat backup sekarang"}
              </Button>
            </CardContent>
          </Card>

          {activeJob && (
            <Card>
              <CardHeader>
                <CardTitle>Status operasi</CardTitle>
                <CardDescription>
                  {activeJob.type === "backup" ? "Backup" : "Restore"} · {activeJob.target}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p role="status" className="text-sm">
                  {activeJob.status}: {activeJob.progress}
                </p>
                {activeJob.error && (
                  <p role="alert" className="mt-2 text-sm text-destructive">
                    {activeJob.error}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Arsip backup</CardTitle>
              <CardDescription>
                Daftar arsip privat yang masih berada dalam masa retensi.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {pageData.backups.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada backup tersimpan.</p>
              ) : (
                <ul className="divide-y">
                  {pageData.backups.map((backup) => (
                    <li key={backup.id} className="flex flex-wrap items-center gap-3 py-3">
                      <input
                        type="radio"
                        name="backup"
                        aria-label={`Pilih backup ${formatDate(backup.createdAt)}`}
                        checked={selectedBackup === backup.id}
                        onChange={() => setSelectedBackup(backup.id)}
                        disabled={!configuration?.restoreEnabled || operationRunning}
                      />
                      <span className="min-w-40 flex-1 text-sm">
                        {formatDate(backup.createdAt)}
                        {backup.type === "pre-restore" && (
                          <span className="ml-2 text-xs text-muted-foreground">(safety backup)</span>
                        )}
                      </span>
                      <span className="text-sm text-muted-foreground">{formatBytes(backup.sizeBytes)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Restore dari backup</CardTitle>
              <CardDescription>
                Operasi ini menimpa data aplikasi pada target yang dipilih. Ketik
                nama target persis untuk mengonfirmasi.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="grid gap-1.5 text-sm">
                Konfirmasi target: <strong>{configuration?.targetLabel}</strong>
                <Input
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  autoComplete="off"
                  disabled={!configuration?.restoreEnabled || operationRunning}
                />
              </label>
              <Button
                variant="destructive"
                disabled={
                  !configuration?.restoreEnabled ||
                  !selectedBackup ||
                  confirmation !== configuration?.targetLabel ||
                  isLoading ||
                  operationRunning
                }
                onClick={() => {
                  if (!configuration || !selectedBackup) return
                  void startJob({
                    type: "restore",
                    backupId: selectedBackup,
                    confirmTarget: confirmation,
                  })
                }}
              >
                Restore database
              </Button>
            </CardContent>
          </Card>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Pastikan worker terpasang dan konfigurasi server sudah tersedia sebelum operasi pemulihan digunakan.
        </p>
      )}
    </div>
  )
}
