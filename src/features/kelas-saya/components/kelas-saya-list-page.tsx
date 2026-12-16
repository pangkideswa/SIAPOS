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
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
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
                className="group cursor-pointer gap-0 overflow-hidden rounded-xl border border-primary/20 bg-card py-0 shadow-sm shadow-primary/5 transition-[border-color,box-shadow] hover:border-primary/50 hover:shadow-md"
                onClick={() => router.push(`/guru/kelas/${kelas.id}`)}
              >
                <CardContent className="p-0">
                  <div
                    aria-hidden="true"
                    className="mx-5 mt-4 h-1 rounded-full bg-gradient-to-r from-primary via-primary to-orange-500"
                  />
                  <div className="space-y-4 p-5 pt-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                          <GraduationCap className="h-6 w-6 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold leading-tight transition-colors group-hover:text-primary">
                            {kelas.mata_pelajaran}
                          </h3>
                          <p className="truncate text-xs text-muted-foreground">
                            {kelas.guru_nama}
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="shrink-0">{kelas.kelas}</Badge>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{jadwalStr}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          {jumlahSiswa} siswa
                        </span>
                        <span>·</span>
                        <span>{jumlahMateri} materi</span>
                        <span>·</span>
                        <span>{jumlahTugas} tugas</span>
                      </div>
                      <Badge className="bg-green-100 text-green-800 text-[10px]">
                        {kelas.status}
                      </Badge>
                    </div>

                    <Button
                      variant="outline"
                      className="w-full group-hover:bg-primary group-hover:text-primary-foreground transition-colors"
                      onClick={(event) => {
                        event.stopPropagation()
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
