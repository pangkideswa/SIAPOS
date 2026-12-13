"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Loader2 } from "lucide-react"
import { ADMIN_MANAGEABLE_ROLES, ROLE_LABELS, EMPTY_USER_FORM } from "@/features/users/constants/user.constants"
import type { User } from "@/types/auth"
import { useAuth } from "@/contexts/auth-context"
import { apiFetch } from "@/lib/client-api"

type RoleOption = { id: number; name: string; key: string; base_role: string; is_builtin: boolean }

interface UserFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingUser: User | null
  onSubmit: (data: typeof EMPTY_USER_FORM) => Promise<void>
  isLoading?: boolean
}

export function UserFormDialog({
  open,
  onOpenChange,
  editingUser,
  onSubmit,
  isLoading = false,
}: UserFormDialogProps) {
  const [form, setForm] = useState(EMPTY_USER_FORM)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [submitError, setSubmitError] = useState("")
  const [roleOptions, setRoleOptions] = useState<RoleOption[]>([])
  const { user: actor } = useAuth()

  useEffect(() => {
    if (!open || actor?.role !== "super_admin") return
    void apiFetch<RoleOption[]>("/api/roles").then(setRoleOptions).catch(() => setRoleOptions([]))
  }, [open, actor?.role])

  useEffect(() => {
    if (editingUser) {
      setForm({
        name: editingUser.name,
        username: editingUser.username ?? "",
        email: editingUser.email ?? "",
        password: "",
        password_confirmation: "",
        role: editingUser.role,
        role_definition_id: editingUser.role_definition_id,
        nip: editingUser.nip ?? "",
        nisn: editingUser.nisn ?? "",
      })
    } else {
      setForm(EMPTY_USER_FORM)
    }
    setErrors({})
    setSubmitError("")
  }, [editingUser, open])

  function handleChange(field: string, value: string) {
    setForm((prev) => {
      const next = { ...prev, [field]: value }
      if (field === "role") {
        if (value !== "guru") next.nip = ""
        if (value !== "siswa") next.nisn = ""
      }
      return next
    })
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        return next
      })
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrors({})
    setSubmitError("")
    if (form.password !== form.password_confirmation) {
      setErrors({ password_confirmation: ["Konfirmasi password tidak cocok"] })
      return
    }
    try {
      await onSubmit(form)
    } catch (err: unknown) {
      const apiErr = err as {
        message?: string
        response?: { data?: { errors?: Record<string, string[]> } }
        errors?: Record<string, string[]>
      }
      const fieldErrors = apiErr.response?.data?.errors ?? apiErr.errors
      if (fieldErrors) setErrors(fieldErrors)
      const message = apiErr.message || "Gagal menyimpan pengguna. Silakan coba lagi."
      if (!Object.values(fieldErrors ?? {}).some((messages) => messages.includes(message))) {
        setSubmitError(message)
      }
    }
  }

  const selected = roleOptions.find(role => role.id === form.role_definition_id)
  const effectiveRole = selected?.base_role.toLowerCase() ?? form.role
  const showNip = effectiveRole === "guru" || effectiveRole === "wali"
  const showNisn = effectiveRole === "siswa"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingUser ? "Edit Pengguna" : "Tambah Pengguna Baru"}
          </DialogTitle>
          <DialogDescription>
            {editingUser
              ? "Perbarui informasi pengguna"
              : "Isi data untuk menambahkan pengguna baru"}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nama Lengkap *</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => handleChange("name", e.target.value)}
                placeholder="Masukkan nama lengkap"
                disabled={isLoading}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name[0]}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">Username *</Label>
              <Input
                id="username"
                value={form.username}
                onChange={(e) => handleChange("username", e.target.value)}
                placeholder="Masukkan username"
                disabled={isLoading}
              />
              {errors.username && (
                <p className="text-xs text-destructive">{errors.username[0]}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => handleChange("email", e.target.value)}
                placeholder="nama@siapos.sch.id"
                disabled={isLoading}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email[0]}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Role *</Label>
              <Select
                value={actor?.role === "super_admin" ? String(form.role_definition_id || "") : form.role}
                onValueChange={(value) => {
                  if (actor?.role === "super_admin") {
                    const option = roleOptions.find(role => String(role.id) === value)
                    if (option) setForm(prev => ({...prev, role_definition_id: option.id, role: option.base_role.toLowerCase()}))
                  } else handleChange("role", value ?? "siswa")
                }}
                disabled={isLoading}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(actor?.role === "super_admin" ? roleOptions : ADMIN_MANAGEABLE_ROLES).map((role) => (
                    typeof role === "string" ?
                    <SelectItem key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </SelectItem> : <SelectItem key={role.id} value={String(role.id)}>{role.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.role && (
                <p className="text-xs text-destructive">{errors.role[0]}</p>
              )}
            </div>
            {showNip && (
              <div className="space-y-2">
                <Label htmlFor="nip">NIP *</Label>
                <Input
                  id="nip"
                  value={form.nip}
                  onChange={(e) => handleChange("nip", e.target.value)}
                  placeholder="Masukkan NIP"
                  disabled={isLoading}
                />
                {errors.nip && (
                  <p className="text-xs text-destructive">{errors.nip[0]}</p>
                )}
              </div>
            )}
            {showNisn && (
              <div className="space-y-2">
                <Label htmlFor="nisn">NISN *</Label>
                <Input
                  id="nisn"
                    aria-invalid={!!errors.nisn}
                    aria-describedby={errors.nisn ? "user-nisn-error" : undefined}
                  value={form.nisn}
                  onChange={(e) => handleChange("nisn", e.target.value)}
                  placeholder="Masukkan NISN"
                  disabled={isLoading}
                />
                {errors.nisn && (
                  <p id="user-nisn-error" role="alert" className="text-xs text-destructive">{errors.nisn[0]}</p>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="password">
                {editingUser ? "Password Baru" : "Password *"}
              </Label>
              <Input
                id="password"
                type="password"
                value={form.password}
                onChange={(e) => handleChange("password", e.target.value)}
                required={!editingUser}
                placeholder={editingUser ? "Kosongkan jika tidak diubah" : "Minimal 8 karakter"}
                disabled={isLoading}
              />
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password[0]}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password_confirmation">
                {editingUser ? "Konfirmasi Password Baru" : "Konfirmasi Password *"}
              </Label>
              <Input
                id="password_confirmation"
                type="password"
                value={form.password_confirmation}
                onChange={(e) => handleChange("password_confirmation", e.target.value)}
                required={!editingUser}
                placeholder="Ulangi kata sandi"
                disabled={isLoading}
              />
              {errors.password_confirmation && (
                <p role="alert" className="text-xs text-destructive">{errors.password_confirmation[0]}</p>
              )}
            </div>
          </div>
          {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              Batal
            </Button>
            <Button
              type="submit"
              className="bg-primary hover:bg-primary/90"
              disabled={isLoading}
            >
              {isLoading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {editingUser ? "Simpan Perubahan" : "Tambah Pengguna"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
