"use client"

import { motion } from "framer-motion"
import { CheckCircle2, GraduationCap, Laptop, ShieldCheck } from "lucide-react"

const highlights = [
  "Ekosistem digital sekolah untuk manajemen KBM",
  "Akses lintas perangkat (Desktop, Tablet, Mobile)",
  "Sistem CBT mandiri dengan proteksi kecurangan dan koreksi otomatis",
]

const roles = [
  {
    title: "Guru Pengajar",
    desc: "Menyusun materi, bank soal kurikulum, kuis, dan koreksi nilai CBT dengan bantuan analisis AI.",
    color: "text-primary",
    bg: "bg-primary/10",
    border: "border-primary/25",
    icon: GraduationCap,
    delay: 0,
  },
  {
    title: "Siswa Peserta Didik",
    desc: "Mengakses bahan ajar, mengerjakan tugas, dan mengikuti ujian online dengan proteksi anti-cheat 3x.",
    color: "text-orange",
    bg: "bg-orange/10",
    border: "border-orange/25",
    icon: Laptop,
    delay: 0.15,
  },
  {
    title: "Administrator Sekolah",
    desc: "Mengelola akun pengguna, kelas mengajar, jadwal akademik, dan rekapitulasi nilai sekolah.",
    color: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/25",
    icon: ShieldCheck,
    delay: 0.3,
  },
]

export function AboutSection() {
  return (
    <section id="tentang" className="relative py-20 md:py-28 bg-transparent overflow-hidden scroll-mt-24">
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Left Column: Description & Highlights */}
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6"
          >
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground leading-tight">
              Platform Pendidikan Digital{" "}
              <span className="text-primary">Terpadu</span>
            </h2>
            <p className="mt-5 text-base text-muted-foreground leading-relaxed">
              SIAPOS (Sistem Integrasi Akademik dan Pembelajaran Online Sekolah) mengelola kegiatan belajar mengajar, materi, tugas, dan ujian CBT dalam satu sistem.
            </p>

            <div className="mt-8 space-y-3">
              {highlights.map((item) => (
                <div key={item} className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-full bg-emerald-500/10 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <span className="text-sm font-medium text-foreground">{item}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right Column: 3 Dedicated Roles */}
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="rounded-3xl bg-card/90 backdrop-blur-xl border border-border/80 p-5 sm:p-7 shadow-xl shadow-black/5 space-y-4">
              <div className="pb-3 border-b border-border/60">
                <h3 className="text-base font-bold text-foreground">Peran Pengguna</h3>
              </div>

              {/* 3 Role Cards Stack */}
              <div className="space-y-3 pt-1">
                {roles.map((r) => {
                  const Icon = r.icon
                  return (
                    <motion.div
                      key={r.title}
                      animate={{ y: [-2, 2, -2] }}
                      transition={{ duration: 4.5 + r.delay, repeat: Infinity, ease: "easeInOut" }}
                      className={`p-4 sm:p-5 rounded-2xl bg-card border ${r.border} shadow-sm hover:shadow-md transition-all group`}
                    >
                      <div className="flex items-start gap-3.5">
                        <div className={`w-10 h-10 rounded-xl ${r.bg} ${r.color} flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className={`text-base font-bold ${r.color} mb-1`}>
                            {r.title}
                          </h4>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {r.desc}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
