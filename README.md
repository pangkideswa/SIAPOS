<div align="center">

# SIAPOS v2.0

**Sistem Integrasi Akademik dan Pembelajaran Online Sekolah**

> Education Operating System (EduOS) untuk sekolah masa kini

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)](https://typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss)](https://tailwindcss.com)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma)](https://prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql)](https://postgresql.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

---

**v2.0** — Production Ready (CBT, Quiz, AI Engine & Anti-Cheat Split-Screen)

</div>

---

## Tentang

SIAPOS adalah platform pendidikan digital terpadu (Full-Stack Next.js) yang mengintegrasikan seluruh aktivitas pembelajaran, asesmen CBT/Quiz, koreksi berbasis AI, administrasi akademik, dan komunikasi sekolah ke dalam satu ekosistem yang ringan, aman, dan responsif di desktop maupun perangkat mobile.

**Belajar Lebih Mudah, Berkembang Lebih Cepat.**

---

## Fitur Utama

### Modul & Kapabilitas v2.0

| Modul | Fitur |
|-------|-------|
| **Landing Page & Aspirasi** | Desain modern *glassmorphism*, animasi ringan akselerasi GPU (60–120 FPS di HP), responsif mobile, dan form saran terhubung WhatsApp |
| **Authentication** | Login (Email / NIP / NISN) berbasis NextAuth v5, Role-Based Access (`Super Admin`, `Admin`, `Guru`, `Siswa`) |
| **Dashboard Terpadu** | Penamaan & struktur selaras untuk Admin, Guru, dan Siswa dengan shortcut cepat serta jam real-time format **24 jam WIB** |
| **Manajemen Pengguna & Master Data** | CRUD Pengguna, Jurusan, Guru, Siswa, Kelas Mengajar, dan Pengaturan Sekolah |
| **Jadwal Pelajaran & Absensi** | Jadwal per hari/guru/kelas, rekap absensi siswa terintegrasi |
| **Materi, Tugas & Penilaian** | Materi interaktif (HTML, lampiran, video), tugas dengan deadline WIB, pengumpulan tugas, dan feedback nilai guru |
| **Bank Soal & Paket Soal** | CRUD soal (Pilihan Ganda & Esai), multi-soal selection, cetak naskah ujian resmi dengan KOP sekolah |
| **AI Smart Engine** | Pembuatan soal otomatis (*AI Question Generator*) dan koreksi jawaban esai berbantuan AI (`@google/genai`) |
| **CBT (Computer Based Test)** | Ujian formal (PTS / PAS / ASAS) dengan token 6 digit, jadwal 24 jam WIB, acak soal & jawaban deterministik, timer server-side, auto-save + cadangan `localStorage`, serta panel pengawas real-time (*Unlock*, *Reset*, *Force Submit*) |
| **Quiz & Ujian Harian** | Asesmen formatif mandiri siswa yang sinkron otomatis per kelas/jenjang |
| **Anti-Cheat Berlapis** | Mode Layar Penuh (*Fullscreen Barrier*, kompatibel PC/Laptop/Android + fallback aman iOS Safari), deteksi pindah tab/blur (maks. 3x), blokir copy/DevTools, serta **deteksi instan Split Screen / Pop-up Window** |
| **Analitik, Kalender & Pengumuman** | Grafik analitik performa (`recharts`), Kalender Akademik, dan Pengumuman multi-kategori |

---

## Instalasi

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [PostgreSQL](https://postgresql.org/) 14+ (atau [Supabase](https://supabase.com/))

### Langkah Setup

```bash
# 1. Clone repository
git clone https://github.com/pangkideswa/SIAPOS.git
cd SIAPOS

# 2. Install dependencies
npm install

# 3. Salin dan sesuaikan environment variables
cp .env.example .env

# 4. Generate Prisma Client & sinkronkan database
npm run db:generate
npm run db:push
npm run db:seed

# 5. Jalankan development server
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000).

---

## Struktur Project

```text
SIAPOS/
├── prisma/                     # Schema database & seeder
├── public/                     # Static assets & logo
├── scripts/                    # Utility scripts
├── src/
│   ├── app/                    # Next.js App Router (Pages & API Routes)
│   │   ├── (auth)/             # Halaman login & register
│   │   ├── (dashboard)/        # Portal Dashboard Admin, Guru, Siswa
│   │   └── api/                # REST API Routes (exams, users, AI, dll.)
│   ├── auth/                   # Konfigurasi NextAuth v5 & otorisasi API
│   ├── components/             # Shared UI (landing, layout, auth, shadcn/ui)
│   ├── contexts/               # React Contexts (settings, dll.)
│   ├── features/               # Feature-based modules (cbt, quiz, bank-soal, dashboard, dll.)
│   ├── hooks/                  # Custom React hooks
│   ├── lib/                    # Utilitas (prisma, date-utils WIB, anti-cheat, dll.)
│   ├── services/               # Service layer (exam.service, dll.)
│   └── types/                  # TypeScript definitions
├── docs/                       # Dokumentasi teknis & arsitektur
└── package.json
```

---

## Tech Stack

| Teknologi | Versi | Kegunaan |
|-----------|-------|----------|
| [Next.js](https://nextjs.org) | 15 | Full-Stack React Framework (App Router & API Routes) |
| [TypeScript](https://typescriptlang.org) | 5 | Type Safety |
| [Tailwind CSS](https://tailwindcss.com) | 4 | Styling & Responsive Design |
| [Prisma](https://prisma.io) | 7 | ORM & Database Management (`@prisma/adapter-pg`) |
| [PostgreSQL](https://postgresql.org) | 16 | Relational Database (Supabase compatible) |
| [NextAuth.js](https://authjs.dev) | 5 (beta) | Authentication & Session |
| [Google GenAI](https://ai.google.dev) | 2 | AI Question Generator & AI Essay Grading |
| [shadcn/ui](https://ui.shadcn.com) | - | UI Components |
| [Recharts](https://recharts.org) | 3 | Analytics Charts |
| [Framer Motion](https://framer.com) | 12 | Animations |
| [React Hook Form](https://react-hook-form.com) + [Zod](https://zod.dev) | 7 / 3 | Form Management & Validation |
| [Sonner](https://sonner.emilkowal.ski) | 2 | Toast Notifications |

---

## Routes Utama

### Admin (`/admin`)

| Route | Halaman |
|-------|---------|
| `/admin` | Dashboard Admin |
| `/admin/pengguna` | Manajemen Pengguna |
| `/admin/jurusan`, `/admin/guru`, `/admin/siswa`, `/admin/kelas` | Master Data Sekolah |
| `/admin/jadwal`, `/admin/penugasan-guru`, `/admin/absensi` | Akademik & KBM |
| `/admin/cbt`, `/admin/quiz`, `/admin/bank-soal`, `/admin/paket-soal` | Evaluasi & Ujian |
| `/admin/pengaturan` | Pengaturan Sekolah |

### Guru (`/guru`)

| Route | Halaman |
|-------|---------|
| `/guru` | Dashboard Guru |
| `/guru/kelas`, `/guru/jadwal`, `/guru/absensi` | Akademik & KBM |
| `/guru/tugas`, `/guru/pengumpulan`, `/guru/penilaian` | Tugas & Penilaian |
| `/guru/bank-soal`, `/guru/paket-soal`, `/guru/quiz`, `/guru/cbt` | Evaluasi, AI Soal & Ujian |

### Siswa (`/siswa`)

| Route | Halaman |
|-------|---------|
| `/siswa` | Dashboard Siswa |
| `/siswa/kelas-saya`, `/siswa/jadwal`, `/siswa/absensi` | Pembelajaran & Jadwal |
| `/siswa/quiz`, `/siswa/cbt` | Ujian Harian & CBT Online (Anti-Cheat) |

---

## Contributing

Kontribusi diterima! Silakan buka issue atau pull request.

1. Fork repository
2. Buat branch baru (`git checkout -b feature/nama-fitur`)
3. Commit perubahan (`git commit -m 'Tambahkan fitur baru'`)
4. Push ke branch (`git push origin feature/nama-fitur`)
5. Buka Pull Request

---

## License

MIT License — Lihat [LICENSE](./LICENSE) untuk detail.

---

<div align="center">

**SIAPOS v2.0** — Education Operating System

Pangki Deswa Rayhandi (PD-Dev) © 2026

</div>
