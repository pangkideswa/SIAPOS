"use client"

import { Button } from "@/components/ui/button"
import { Mail, MessageCircle } from "lucide-react"
import { motion } from "framer-motion"

export function CtaSection() {
  return (
    <section className="py-20 md:py-28 bg-primary relative overflow-hidden text-white">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff14_1px,transparent_1px),linear-gradient(to_bottom,#ffffff14_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:linear-gradient(to_bottom,white,transparent)] pointer-events-none" />
      <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.4 }}
        >
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white leading-tight">
            Gunakan SIAPOS di Sekolah Anda
          </h2>
          <p className="mt-4 text-base sm:text-lg text-white/85 max-w-2xl mx-auto leading-relaxed">
            Hubungi admin untuk konsultasi implementasi manajemen kelas, bank soal, dan ujian CBT.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="https://wa.me/6281233436196?text=Halo%20Admin%20SIAPOS,%20saya%20ingin%20berkonsultasi%20seputar%20implementasi%20SIAPOS."
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto"
            >
              <Button
                size="lg"
                className="px-8 h-12 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 active:scale-[0.98] text-white shadow-lg border-none font-semibold w-full sm:w-auto gap-2 transition-all group"
              >
                <MessageCircle className="h-4 w-4 transition-transform group-hover:scale-105" />
                <span>Hubungi Admin via WhatsApp</span>
              </Button>
            </a>

            <a
              href="mailto:admin.siapos@gmail.com?subject=Konsultasi%20SIAPOS&body=Halo%20Admin%20SIAPOS,%20saya%20ingin%20berkonsultasi%20seputar%20implementasi%20SIAPOS."
              className="w-full sm:w-auto"
            >
              <Button
                size="lg"
                variant="secondary"
                className="px-8 h-12 bg-white text-primary hover:bg-white/90 active:bg-blue-50 active:scale-[0.98] shadow-lg font-semibold w-full sm:w-auto gap-2 transition-all group"
              >
                <Mail className="h-4 w-4 text-rose-500 transition-transform group-hover:scale-105" />
                <span>Hubungi Admin via Email</span>
              </Button>
            </a>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
