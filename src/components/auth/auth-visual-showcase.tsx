"use client"

import Link from "next/link"
import Image from "next/image"
import { motion } from "framer-motion"
import {
  ArrowLeft,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react"

export function AuthVisualShowcase() {
  return (
    <div className="relative w-full h-full min-h-screen flex flex-col justify-between p-8 sm:p-12 lg:p-14 overflow-hidden bg-gradient-to-br from-blue-700 via-primary to-indigo-950 text-white select-none">
      {/* Subtle Dot-Grid Overlay & Ambient Motion */}
      <div className="absolute inset-0 bg-[radial-gradient(#ffffff1a_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
      <motion.div
        animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.35, 0.2], x: [0, 30, 0], y: [0, -20, 0] }}
        transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -top-24 -left-24 w-[400px] h-[400px] bg-sky-400/25 rounded-full blur-[90px] pointer-events-none"
      />
      <motion.div
        animate={{ scale: [1.15, 1, 1.15], opacity: [0.15, 0.3, 0.15], x: [0, -25, 0], y: [0, 25, 0] }}
        transition={{ duration: 13, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        className="absolute -bottom-28 -right-20 w-[420px] h-[420px] bg-orange/20 rounded-full blur-[100px] pointer-events-none"
      />

      {/* TOP BAR: Back to Home */}
      <div className="relative z-10 flex items-center justify-between w-full">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/90 hover:text-white border border-white/20 text-xs font-semibold backdrop-blur-md transition-all active:scale-95 group whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5 shrink-0" />
          <span>Kembali ke Beranda</span>
        </Link>
      </div>

      {/* CENTERPIECE */}
      <div className="relative z-10 my-auto py-6 max-w-lg w-full mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="text-center lg:text-left mb-8"
        >
          <Link href="/" className="inline-flex items-center gap-3 mb-5 group">
            <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md p-2 transition-transform group-hover:scale-105">
              <Image src="/favicon.png" alt="Logo SIAPOS" width={48} height={48} className="w-full h-full object-contain" />
            </div>
            <div className="flex flex-col text-left">
              <span className="font-bold text-2xl tracking-tight text-white leading-none">
                SIAPOS
              </span>
              <span className="text-xs font-medium text-white/80 mt-1">
                Education Operating System
              </span>
            </div>
          </Link>

          <h2 className="text-3xl xl:text-4xl font-bold text-white tracking-tight leading-tight">
            Belajar Lebih Mudah, <br />
            <span className="text-amber-300">Berkembang Lebih Cepat</span>
          </h2>
          <p className="mt-3 text-sm text-white/85 max-w-md leading-relaxed">
            Sistem Integrasi Akademik dan Pembelajaran Online Sekolah untuk manajemen kelas, bank soal, dan ujian CBT.
          </p>
        </motion.div>

        {/* Core Capabilities */}
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="rounded-2xl bg-white/10 border border-white/20 backdrop-blur-xl p-5 space-y-3 shadow-xl"
        >
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/25 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
            </div>
            <span className="text-sm font-medium text-white">Proteksi Ujian Anti-Cheat 3x</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-amber-500/25 flex items-center justify-center shrink-0">
              <Sparkles className="h-4 w-4 text-amber-300" />
            </div>
            <span className="text-sm font-medium text-white">Pembuatan Soal & Koreksi Esai AI</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-sky-400/25 flex items-center justify-center shrink-0">
              <GraduationCap className="h-4 w-4 text-sky-200" />
            </div>
            <span className="text-sm font-medium text-white">Manajemen Kelas & Nilai Kurikulum</span>
          </div>
        </motion.div>
      </div>

      {/* BOTTOM FOOTNOTE */}
      <div className="relative z-10 pt-4 border-t border-white/15 text-xs text-white/80 text-center sm:text-left">
        <p>
          &copy; {new Date().getFullYear()} <strong>SIAPOS V1.1</strong> — Hak Cipta Dilindungi
        </p>
        <p className="mt-1">
          Created by{" "}
          <Link
            href="https://github.com/pangkideswa"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-white hover:underline"
          >
            PD-Dev
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
