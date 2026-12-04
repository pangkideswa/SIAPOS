"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  BookOpen,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Clock,
  Award,
} from "lucide-react"
import { motion } from "framer-motion"

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-transparent">
      {/* Subtle Grid & Ambient Depth */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800d_1px,transparent_1px),linear-gradient(to_bottom,#8080800d_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:linear-gradient(to_bottom,white,transparent)] pointer-events-none" />
      <div className="absolute top-6 left-1/4 w-[420px] h-[420px] bg-primary/10 rounded-full blur-[100px] pointer-events-none hidden md:block" />
      <div className="absolute bottom-[-10%] right-[-5%] w-[450px] h-[450px] bg-orange/10 rounded-full blur-[110px] pointer-events-none hidden md:block" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-20 sm:pt-32 sm:pb-24 md:pt-36 md:pb-32 lg:pb-36">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Column */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="lg:col-span-6 text-center lg:text-left"
          >
            <h1 className="text-3xl sm:text-4xl lg:text-5xl xl:text-6xl font-bold tracking-tight text-foreground leading-[1.12]">
              Belajar Lebih{" "}
              <span className="text-primary">Mudah</span>,{" "}
              <br className="hidden sm:inline" />
              Berkembang Lebih{" "}
              <span className="text-orange">Cepat</span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Ekosistem digital sekolah untuk manajemen kelas, materi pelajaran, bank soal kurikulum, serta ujian online <strong>CBT dengan proteksi anti-cheat</strong> dalam satu tempat.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
              <Link href="/masuk" className="w-full sm:w-auto">
                <Button size="lg" className="px-7 h-12 shadow-md shadow-primary/20 w-full sm:w-auto font-semibold active:bg-blue-700 active:scale-[0.98] transition-all">
                  Masuk ke Akun
                </Button>
              </Link>
              <a href="#fitur" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="outline"
                  className="px-7 h-12 border-border bg-card hover:bg-muted active:bg-primary/10 active:text-primary active:border-primary/40 active:scale-[0.98] text-foreground w-full sm:w-auto font-semibold transition-all"
                >
                  Jelajahi Fitur
                </Button>
              </a>
            </div>

            {/* Quick Facts */}
            <div className="mt-8 pt-6 border-t border-border/60 flex flex-wrap items-center justify-center lg:justify-start gap-4 sm:gap-6 text-xs text-muted-foreground">
              <div className="flex items-center gap-2 whitespace-nowrap">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Bebas Biaya</span>
              </div>
              <div className="flex items-center gap-2 whitespace-nowrap">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                <span>Anti-Cheat 3x Proteksi</span>
              </div>
              <div className="flex items-center gap-2 whitespace-nowrap">
                <Award className="h-4 w-4 text-primary shrink-0" />
                <span>Koreksi AI</span>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Interactive Preview with Gentle Float */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
            className="lg:col-span-6 relative flex items-center justify-center pt-4 sm:pt-0"
          >
            <div className="relative w-full max-w-[460px] animate-float-gentle">
              <div className="relative rounded-3xl bg-card/95 border border-border/80 p-5 sm:p-7 shadow-xl shadow-black/5 space-y-4 sm:space-y-5">
                {/* Simulated Header */}
                <div className="flex items-center justify-between pb-3.5 border-b border-border/60">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                      <GraduationCap className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">SIAPOS CBT</h4>
                      <span className="text-[11px] text-muted-foreground font-medium">Simulasi Ruang Ujian</span>
                    </div>
                  </div>
                </div>

                {/* Simulated Exam Card */}
                <div className="p-4 rounded-2xl bg-muted/40 border border-border/70 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">Penilaian Akhir Semester (PAS)</span>
                    <span className="text-primary font-semibold font-mono">Soal 8 / 10</span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full w-full bg-primary rounded-full animate-progress-smooth" />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                    <div className="flex items-center gap-1">
                      <Clock className="h-3 w-3 text-orange animate-spin [animation-duration:8s]" />
                      <span>Sisa Waktu: 42:15</span>
                    </div>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      Pelanggaran: 0 / 3
                    </span>
                  </div>
                </div>

                {/* Simulated Quick Action Modules */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-primary/5 border border-primary/15 flex items-center gap-2.5 sm:gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center text-primary shrink-0">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">Bank Soal</p>
                      <p className="text-[10px] text-muted-foreground">10 Butir Siap</p>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-orange/5 border border-orange/15 flex items-center gap-2.5 sm:gap-3">
                    <div className="w-8 h-8 rounded-lg bg-orange/15 flex items-center justify-center text-orange shrink-0">
                      <Award className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">Nilai Otomatis</p>
                      <p className="text-[10px] text-muted-foreground">Koreksi Cepat</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating Badge 1: Anti-Cheat Shield */}
              <div className="absolute -top-3 left-1 sm:-top-5 sm:-left-8 inline-flex items-center gap-2 sm:gap-2.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-card/95 border border-emerald-500/30 shadow-lg shadow-black/5 animate-float-reverse whitespace-nowrap">
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-foreground leading-tight whitespace-nowrap">Anti-Cheat 3x</p>
                  <p className="text-[10px] text-muted-foreground whitespace-nowrap">Proteksi Tab & Window</p>
                </div>
              </div>

              {/* Floating Badge 2: AI Evaluation */}
              <div className="absolute -bottom-3 right-1 sm:-bottom-5 sm:-right-6 inline-flex items-center gap-2 sm:gap-2.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-card/95 border border-primary/30 shadow-lg shadow-black/5 animate-float-gentle whitespace-nowrap">
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-primary/15 flex items-center justify-center text-primary shrink-0">
                  <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-500" />
                </div>
                <div>
                  <p className="text-xs font-bold text-foreground leading-tight whitespace-nowrap">Analisis AI Guru</p>
                  <p className="text-[10px] text-muted-foreground whitespace-nowrap">Koreksi Esai Presisi</p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
