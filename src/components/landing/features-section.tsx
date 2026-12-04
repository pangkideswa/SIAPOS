"use client"

import { BookOpen, Users, BarChart3, Shield, Smartphone, Sparkles } from "lucide-react"
import { motion } from "framer-motion"

const features = [
  {
    icon: BookOpen,
    title: "Materi Pelajaran",
    description:
      "Akses bahan ajar dan dokumen pelajaran sesuai kelas dan mata pelajaran.",
    color: "text-primary",
    bg: "bg-primary/10",
    border: "hover:border-primary/40",
  },
  {
    icon: Users,
    title: "Kolaborasi Kelas",
    description:
      "Kelola kelas, jadwal, absensi, dan pengumpulan tugas antara guru dan siswa.",
    color: "text-orange",
    bg: "bg-orange/10",
    border: "hover:border-orange/40",
  },
  {
    icon: BarChart3,
    title: "Kuis & Ujian CBT",
    description:
      "Pelaksanaan kuis dan ujian CBT dengan rekap nilai otomatis.",
    color: "text-primary",
    bg: "bg-primary/10",
    border: "hover:border-primary/40",
  },
  {
    icon: Shield,
    title: "Proteksi Anti-Cheat",
    description:
      "Deteksi perpindahan tab maksimal 3 kali dan penguncian layar ujian.",
    color: "text-orange",
    bg: "bg-orange/10",
    border: "hover:border-orange/40",
  },
  {
    icon: Sparkles,
    title: "Bantuan AI Soal & Nilai",
    description:
      "Pembuatan soal dengan kunci jawaban serta koreksi esai berbasis AI.",
    color: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-500/10",
    border: "hover:border-purple-500/40",
  },
  {
    icon: Smartphone,
    title: "Responsif Lintas Perangkat",
    description:
      "Dapat digunakan di layar laptop, tablet, maupun ponsel.",
    color: "text-orange",
    bg: "bg-orange/10",
    border: "hover:border-orange/40",
  },
]

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.08,
    },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: "easeOut" as const } },
}

export function FeaturesSection() {
  return (
    <section id="fitur" className="relative py-20 md:py-28 bg-transparent overflow-hidden scroll-mt-24">
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.4 }}
          className="text-center max-w-2xl mx-auto mb-12"
        >
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
            Fitur Utama SIAPOS
          </h2>
          <p className="mt-3 text-base sm:text-lg text-muted-foreground">
            Perangkat pembelajaran digital dan ujian CBT untuk sekolah.
          </p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {features.map((feature) => (
            <motion.div
              key={feature.title}
              variants={itemVariants}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className={`group p-6 rounded-2xl border border-border/80 bg-card/90 hover:shadow-xl hover:shadow-black/5 transition-all duration-300 ${feature.border}`}
            >
              <div
                className={`inline-flex items-center justify-center w-12 h-12 rounded-xl ${feature.bg} ${feature.color} mb-4 group-hover:scale-105 transition-transform`}
              >
                <feature.icon className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">
                {feature.title}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
