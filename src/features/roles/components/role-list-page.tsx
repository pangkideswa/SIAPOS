"use client"

import { useCallback, useEffect, useState } from "react"
import { Plus, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, type ApiClientError } from "@/lib/client-api"
import { APP_MODULES, MODULE_LABELS, type AppModule } from "@/auth/module-policy"
import { PageHeader } from "@/components/ui/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type RoleRow = { id: number; key: string; name: string; base_role: string; modules: string[]; is_builtin: boolean; _count: { users: number } }
type Form = { name: string; base_role: "admin"|"guru"|"siswa"|"wali"; modules: AppModule[] }
const empty: Form = { name: "", base_role: "admin", modules: [] }

export function RoleListPage() {
  const [rows, setRows] = useState<RoleRow[]>([])
  const [editing, setEditing] = useState<RoleRow | null>(null)
  const [form, setForm] = useState<Form>(empty)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => setRows(await apiFetch<RoleRow[]>("/api/roles")), [])
  useEffect(() => { void load() }, [load])

  function begin(row?: RoleRow) {
    setEditing(row ?? null)
    setForm(row ? { name: row.name, base_role: row.base_role.toLowerCase() as Form["base_role"], modules: row.modules.filter((m): m is AppModule => (APP_MODULES as readonly string[]).includes(m)) } : empty)
    setOpen(true)
  }
  async function save() {
    setBusy(true)
    try {
      await apiFetch(editing ? `/api/roles/${editing.id}` : "/api/roles", { method: editing ? "PUT" : "POST", body: JSON.stringify(form) })
      setOpen(false); await load(); toast.success("Role berhasil disimpan")
    } catch (e) { toast.error((e as ApiClientError).message) } finally { setBusy(false) }
  }
  async function remove(row: RoleRow) {
    if (!confirm(`Hapus role ${row.name}?`)) return
    try { await apiFetch(`/api/roles/${row.id}`, { method: "DELETE" }); await load(); toast.success("Role berhasil dihapus") }
    catch (e) { toast.error((e as ApiClientError).message) }
  }
  return <div className="space-y-6">
    <PageHeader title="Role Pengguna" description="Kelola profil dasar dan modul yang dapat diakses pengguna" action={<Button onClick={() => begin()}><Plus className="mr-2 size-4"/>Tambah Role</Button>} />
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-4">Nama</th><th>Profil Dasar</th><th>Modul</th><th>Pengguna</th><th className="p-4 text-right">Aksi</th></tr></thead>
      <tbody>{rows.map(row => { const locked = row.is_builtin && row.key !== "wali"; return <tr key={row.id} className="border-b last:border-0">
        <td className="p-4 font-medium">{row.name}{row.is_builtin && <span className="ml-2 text-xs text-muted-foreground">Bawaan</span>}</td>
        <td className="uppercase">{row.base_role}</td><td className="max-w-xl py-3">{row.modules[0] === "*" ? "Semua modul" : row.modules.map(m => (APP_MODULES as readonly string[]).includes(m) ? MODULE_LABELS[m as AppModule] : m).join(", ")}</td><td>{row._count.users}</td>
        <td className="p-4 text-right"><Button variant="ghost" size="icon" disabled={locked} onClick={() => begin(row)}><Pencil className="size-4"/></Button><Button variant="ghost" size="icon" disabled={locked} onClick={() => void remove(row)}><Trash2 className="size-4 text-destructive"/></Button></td>
      </tr>})}</tbody></table>
    </div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>{editing ? "Edit Role" : "Tambah Role"}</DialogTitle></DialogHeader>
      <div className="space-y-4"><div><Label>Nama</Label><Input value={form.name} onChange={e => setForm({...form, name:e.target.value})}/></div>
      <div><Label>Profil dasar</Label><Select value={form.base_role} onValueChange={v => setForm({...form, base_role:v as Form["base_role"]})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{["admin","guru","siswa","wali"].map(v=><SelectItem key={v} value={v}>{v.toUpperCase()}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>Modul yang diizinkan</Label><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{APP_MODULES.map(module => <label key={module} className="flex items-center gap-2 rounded border p-2"><input type="checkbox" checked={form.modules.includes(module)} onChange={e => setForm({...form, modules:e.target.checked ? [...form.modules,module] : form.modules.filter(m=>m!==module)})}/><span>{MODULE_LABELS[module]}</span></label>)}</div></div></div>
      <DialogFooter><Button variant="outline" onClick={()=>setOpen(false)}>Batal</Button><Button disabled={busy || !form.name.trim() || form.modules.length===0} onClick={()=>void save()}>Simpan</Button></DialogFooter>
    </DialogContent></Dialog>
  </div>
}
