"use client"

import { useState, type FormEvent } from "react"
import { signIn } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function SchoolLoginPage() {
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const data = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      const result = await signIn("school-admin", {
        identifier: data.get("email"),
        password: data.get("password"),
        redirect: false,
      })
      if (!result?.ok || result.error) setError("Email atau kata sandi tidak sesuai.")
      else window.location.replace("/sekolah")
    } catch {
      setError("Gagal masuk. Coba lagi.")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center px-4">
      <form onSubmit={submit} className="w-full space-y-4 rounded-xl border bg-card p-6">
        <h1 className="text-xl font-semibold">Masuk Admin Sekolah</h1>
        <label className="grid gap-1 text-sm">Email
          <Input name="email" type="email" autoComplete="username" required />
        </label>
        <label className="grid gap-1 text-sm">Kata sandi
          <Input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={pending}>{pending ? "Masuk…" : "Masuk"}</Button>
      </form>
    </main>
  )
}
