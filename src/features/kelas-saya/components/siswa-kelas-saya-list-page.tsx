"use client"

import { useRouter } from "next/navigation"
import { useAuth } from "@/contexts/auth-context"
import { PageHeader } from "@/components/ui/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  GraduationCap,
  BookOpen,
  ClipboardList,
  Users,
} from "lucide-react"
import { useClassroom } from "@/hooks/use-classroom"

export function SiswaKelasSayaListPage() {
  const { user } = useAuth()
  const router = useRouter()

  const classroom = useClassroom()
  const siswa = classroom.getSiswaByUser(user)
  const kelasList = siswa ? classroom.getKelasByRombel(siswa.kelas) : []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kelas Saya"
        description="Kelas yang Anda ikuti"
      />

      {!siswa || kelasList.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 mb-4">
              <GraduationCap className="h-6 w-6 text-primary" />
            </div>
            <h3 className="text-lg font-semibold">Belum Ada Kelas</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm">
              Data kelas belum ditemukan untuk akun Anda. Hubungi admin sekolah
              untuk informasi lebih lanjut.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {kelasList.map((kelas) => {
            const jumlahSiswa = classroom.getAnggotaKelas(kelas.kelas, kelas.classroom_id).length
            const jumlahMateri = classroom.getKelasMateri(kelas.id).length
            const jumlahTugas = classroom.getKelasTugas(kelas.id).length
            return (
              <Card
                key={kelas.id}
                accent={false}
                className="group cursor-pointer rounded-2xl py-0 gap-0 border border-primary/20 dark:border-border bg-card shadow-sm shadow-primary/5 transition-all hover:shadow-md hover:border-primary/50 overflow-hidden"
                onClick={() => router.push(`/siswa/kelas/${kelas.id}`)}
              >
                <CardContent className="p-0">
                  <div className="h-2 w-full bg-gradient-to-r from-primary to-orange-500" />
                  <div className="p-5 pb-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
                          <GraduationCap className="h-6 w-6 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-foreground group-hover:text-primary transition-colors leading-tight truncate">
                            {kelas.mata_pelajaran}
                          </h3>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate">
                            {kelas.guru_nama}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className="shrink-0 border-primary/25 bg-primary/5 text-primary font-semibold"
                      >
                        {kelas.kelas}
                      </Badge>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-border bg-muted/15 space-y-3">
                    <p className="text-xs text-muted-foreground font-medium">
                      Semester {kelas.semester} · Tahun Ajaran{" "}
                      {kelas.tahun_ajaran}
                    </p>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-xl border border-border/70 bg-background px-2 py-2 text-center">
                        <Users className="mx-auto h-4 w-4 text-primary mb-1" />
                        <p className="text-sm font-semibold">{jumlahSiswa}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Siswa
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-background px-2 py-2 text-center">
                        <BookOpen className="mx-auto h-4 w-4 text-orange-500 mb-1" />
                        <p className="text-sm font-semibold">{jumlahMateri}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Materi
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-background px-2 py-2 text-center">
                        <ClipboardList className="mx-auto h-4 w-4 text-green-600 mb-1" />
                        <p className="text-sm font-semibold">{jumlahTugas}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Tugas
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-border bg-muted/30">
                    <Button
                      variant="outline"
                      className="w-full border-border bg-background font-semibold group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-colors"
                      onClick={(e) => {
                        e.stopPropagation()
                        router.push(`/siswa/kelas/${kelas.id}`)
                      }}
                    >
                      Buka Kelas
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
