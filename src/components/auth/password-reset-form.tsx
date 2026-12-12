"use client"

import Link from "next/link"
import { useEffect, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function PasswordResetForm({ reset = false }: { reset?: boolean }) {
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  useEffect(() => {
    setToken(reset ? new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "" : "")
  }, [reset])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    const form = new FormData(event.currentTarget)
    const password = form.get("password")
    if (reset && password !== form.get("password_confirmation")) {
      setError("Konfirmasi kata sandi tidak sama.")
      return
    }
    setBusy(true)
    try {
      const response = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reset ? { action: "reset", token, password } : { action: "request", email: form.get("email") }),
      })
      if (response.status === 429) throw new Error("Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.")
      const result = await response.json()
      if (!response.ok) throw new Error(result.message)
      if (reset) window.history.replaceState(null, "", window.location.pathname)
      setMessage(result.message)
    } catch (failure) {
      setError(failure instanceof Error && failure.message && !(failure instanceof SyntaxError)
        ? failure.message : "Permintaan belum berhasil. Coba lagi.")
    } finally {
      setBusy(false)
    }
  }

  const missingToken = reset && token === ""
  return (
    <main className="space-y-5 rounded-2xl border border-border/60 bg-card p-6 sm:p-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">{reset ? "Buat Kata Sandi Baru" : "Lupa Kata Sandi"}</h1>
        {!reset && <p className="text-sm text-muted-foreground">Masukkan email yang terdaftar di SIAPOS.</p>}
      </div>
      {message ? <p role="status" className="text-sm">{message}</p> : missingToken ? (
        <p role="alert" className="text-sm text-destructive">Tautan reset tidak lengkap. Buka tautan dari email atau minta tautan baru.</p>
      ) : (
        <form method="post" onSubmit={submit} className="space-y-4">
          {reset ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="password">Kata sandi baru</Label>
                <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password_confirmation">Konfirmasi kata sandi</Label>
                <Input id="password_confirmation" name="password_confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="email">Email terdaftar</Label>
              <Input id="email" name="email" type="email" autoComplete="email" maxLength={255} required />
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy || token === null}>
            {busy ? "Memproses…" : reset ? "Simpan Kata Sandi" : "Kirim Tautan Reset"}
          </Button>
        </form>
      )}
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/masuk" className="text-primary hover:underline">Kembali ke Masuk</Link>
        {reset && !message && <Link href="/lupa-kata-sandi" className="text-primary hover:underline">Minta tautan baru</Link>}
      </div>
    </main>
  )
}
