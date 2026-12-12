# SIAPOS

**Sistem Integrasi Akademik dan Pembelajaran Online Sekolah**

SIAPOS adalah aplikasi web untuk membantu sekolah mengelola kegiatan akademik, pembelajaran, penilaian, dan ujian dalam satu tempat.

![Halaman utama SIAPOS](./public/siapos-screenshot.png)

## Fitur

- **Portal berbasis peran** untuk admin, guru, siswa, dan wali.
- **Administrasi akademik:** data guru dan siswa, kelas, mata pelajaran, tahun ajaran, jadwal, dan kalender.
- **Pembelajaran:** kelas, materi, tugas, pengumpulan, dan penilaian.
- **Ujian:** bank dan paket soal, Quiz, CBT terjadwal, pemantauan, dan hasil ujian.
- **Nilai akademik:** input nilai manual per kelas, tarik nilai dari ujian, serta rekap Tugas, Praktik, UTS, dan UAS.
- **Laporan:** analitik nilai, absensi, dan ekspor Excel.
- **Bantuan AI:** pembuatan soal dan dukungan penilaian esai jika integrasi AI dikonfigurasi.

## Teknologi

| Bagian | Teknologi |
|---|---|
| Aplikasi web | Next.js 15, React 18, TypeScript |
| UI | Tailwind CSS 4, Base UI, Lucide |
| Database | PostgreSQL, Prisma 7 |
| Autentikasi | Auth.js / NextAuth |
| Validasi dan data | Zod, TanStack Query |

## Menjalankan secara lokal

### Persyaratan

- Node.js 20 atau lebih baru
- PostgreSQL 14 atau lebih baru

### Setup

```bash
git clone https://github.com/pangkideswa/SIAPOS.git
cd SIAPOS
npm ci
```

Salin `.env.example` menjadi `.env` (di PowerShell gunakan `Copy-Item .env.example .env`; di macOS/Linux gunakan `cp .env.example .env`). Isi setidaknya `DATABASE_URL` dan `AUTH_SECRET`, lalu jalankan:

```bash
npm run db:generate
npm run db:push
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000).

`npm run db:seed` hanya untuk database lokal sekali pakai. Perintah ini menghapus data aplikasi yang ada sebelum membuat data demo; jangan jalankan pada database yang berisi data penting atau produksi.

## Portal utama

| Peran | Halaman |
|---|---|
| Admin | `/admin` |
| Guru | `/guru` |
| Siswa | `/siswa` |
| Wali | `/wali` |

Beberapa halaman utama: `/admin/nilai-akademik`, `/guru/nilai-akademik`, `/guru/cbt`, `/siswa/cbt`, dan `/wali/laporan`.

## Struktur proyek

```text
prisma/          Skema dan seed database
public/          Aset statis dan tangkapan layar
src/app/         Halaman Next.js dan API routes
src/features/    Modul antarmuka per fitur
src/hooks/       React Query hooks
src/services/    Logika layanan
src/repositories/ Akses data
docs/            Panduan operasional dan pengembangan
```

## Pemeriksaan

```bash
npx tsc --noEmit
npm run build
```

Tes terarah dapat dijalankan dengan `npx tsx --test <path-file-test>`.

## Dokumentasi dan keamanan

Dokumentasi yang dipertahankan ada di [`docs/`](./docs/), termasuk panduan deployment, hak akses, standar kode, dan desain UI. Jangan commit `.env`, kredensial, atau kunci layanan. Lihat [`SECURITY.md`](./SECURITY.md) untuk pelaporan masalah keamanan.

## Lisensi

MIT. Lihat [`LICENSE`](./LICENSE).
