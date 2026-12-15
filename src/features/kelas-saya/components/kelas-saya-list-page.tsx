"use client"

import { useRouter } from "next/navigation"
import { useAuth } from "@/contexts/auth-context"
import { PageHeader } from "@/components/ui/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  BookOpen,
  Users,
  GraduationCap,
  Calendar,
} from "lucide-react"
import { useClassroom } from "@/hooks/use-classroom"

export function KelasSayaListPage() {
  const { user } = useAuth()
  const router = useRouter()

  const classroom = useClassroom()
  const kelasList = classroom.getKelasSayaByUser(user)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kelas Saya"
        description="Daftar kelas yang Anda ampu pada tahun ajaran berjalan."
      />

      {kelasList.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 mb-4">
              <BookOpen className="h-6 w-6 text-primary" />
            </div>
            <h3 className="text-lg font-semibold">Belum Ada Kelas</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm">
              Anda belum memiliki kelas mengajar yang aktif pada tahun ajaran
              ini.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {kelasList.map((kelas) => {
            const jumlahSiswa = classroom.getAnggotaKelas(kelas.kelas, kelas.classroom_id).length
            const jumlahMateri = classroom.getKelasMateri(kelas.id).length
            const jumlahTugas = classroom.getKelasTugas(kelas.id).length
            const jadwalList = classroom.getKelasJadwal(kelas.kelas)
            const jadwalStr = jadwalList.length > 0
              ? `${jadwalList[0].hari} ${jadwalList[0].waktu_mulai}-${jadwalList[0].waktu_selesai}`
              : "Belum ada jadwal"
            return (
              <Card
                key={kelas.id}
                accent={false}
                className="group cursor-pointer rounded-2xl py-0 gap-0 border border-primary/20 dark:border-border bg-card shadow-sm shadow-primary/5 transition-all hover:shadow-md hover:border-primary/50 overflow-hidden"
                onClick={() => router.push(`/guru/kelas/${kelas.id}`)}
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

                  <div className="px-5 py-3.5 border-t border-border bg-muted/15 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                      <Calendar className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                      <span>{jadwalStr}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 text-xs text-muted-foreground font-medium flex-wrap">
                        <span className="inline-flex items-center gap-1 text-foreground font-semibold">
                          <Users className="h-3.5 w-3.5 text-primary" />
                          {jumlahSiswa} siswa
                        </span>
                        <span className="text-border">•</span>
                        <span>{jumlahMateri} materi</span>
                        <span className="text-border">•</span>
                        <span>{jumlahTugas} tugas</span>
                      </div>
                      <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold shrink-0">
                        {kelas.status}
                      </Badge>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-border bg-muted/30">
                    <Button
                      variant="outline"
                      className="w-full border-border bg-background font-semibold group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-colors"
                      onClick={(e) => {
                        e.stopPropagation()
                        router.push(`/guru/kelas/${kelas.id}`)
                      }}
                    >
                      Masuk Kelas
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
