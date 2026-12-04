"use client"

import { motion } from "framer-motion"
import { BookOpen, Users, GraduationCap, Award } from "lucide-react"

const stats = [
  {
    icon: BookOpen,
    value: "50+",
    label: "Materi Pembelajaran",
    color: "text-primary",
    bg: "bg-primary/10",
    borderHover: "hover:border-primary/40",
    delay: 0,
  },
  {
    icon: Users,
    value: "20+",
    label: "Guru Pengajar Aktif",
    color: "text-orange",
    bg: "bg-orange/10",
    borderHover: "hover:border-orange/40",
    delay: 0.1,
  },
  {
    icon: GraduationCap,
    value: "500+",
    label: "Siswa Terdaftar",
    color: "text-primary",
    bg: "bg-primary/10",
    borderHover: "hover:border-primary/40",
    delay: 0.2,
  },
  {
    icon: Award,
    value: "100%",
    label: "Gratis & Mandiri",
    color: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-500/10",
    borderHover: "hover:border-emerald-500/40",
    delay: 0.3,
  },
]

export function StatsSection() {
  return (
    <section className="relative py-16 md:py-24 bg-transparent overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8">
          {stats.map((stat, index) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ delay: index * 0.08, duration: 0.4 }}
              className={`p-4 sm:p-6 rounded-3xl bg-card/90 border border-border/80 ${stat.borderHover} shadow-sm hover:shadow-xl hover:shadow-black/5 transition-all duration-300 hover:-translate-y-1.5 group flex flex-col items-center justify-center text-center`}
            >
              <motion.div
                animate={{ y: [-2, 2, -2] }}
                transition={{ duration: 3.5 + stat.delay, repeat: Infinity, ease: "easeInOut" }}
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${stat.bg} ${stat.color} flex items-center justify-center mb-3 sm:mb-4 group-hover:scale-105 transition-transform`}
              >
                <stat.icon className="h-6 w-6 sm:h-7 sm:w-7" />
              </motion.div>

              <p className="text-2xl sm:text-4xl lg:text-5xl font-bold text-foreground tracking-tight group-hover:text-primary transition-colors">
                {stat.value}
              </p>

              <p className="mt-1.5 text-xs sm:text-sm font-medium text-muted-foreground whitespace-nowrap">
                {stat.label}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
