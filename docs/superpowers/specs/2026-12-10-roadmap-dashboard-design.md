# AI Asisten Guru di SIAPOS

## Tujuan

Menampilkan AI Asisten Guru di sidebar dan dashboard agar arah pengembangan yang sedang dipertimbangkan terlihat, tanpa memperluas paket POS, CBT, dan All-in-One dengan fitur yang belum disepakati.

## Cakupan

- Pertahankan item **AI Asisten Guru** di sidebar untuk superadmin, admin, dan guru.
- Tampilkan kartu AI Asisten Guru di dashboard superadmin, admin, dan guru; jangan tampilkan di dashboard siswa.
- Pertahankan tautan **Sekolah & Paket** yang sudah ada di sidebar superadmin.
- Deskripsikan AI sebagai bantuan untuk CP, ATP, dan administrasi guru; tandai sebagai rencana, bukan fitur yang sudah tersedia.
- Perlakukan integrasi Dapodik/e-Rapor, komunikasi wali, serta SPMB/keuangan sebagai calon fitur custom sesuai kebutuhan sekolah. Jangan masukkan ke UI roadmap saat ini.

## Bukan Cakupan

Tidak membangun fitur AI atau fitur custom lain. Tidak mengubah isi/harga/entitlement paket POS, CBT, dan All-in-One. Tidak membuat halaman roadmap terpisah atau mengubah otorisasi halaman Sekolah & Paket.

## Pendekatan

1. **Sidebar saja** — item sudah ada, tetapi rencana tidak terlihat di halaman utama.
2. **Dashboard saja** — terlihat setelah masuk, tetapi tidak tersedia sebagai petunjuk di menu.
3. **Sidebar dan dashboard** — dipilih pengguna; memakai item sidebar yang sudah ada dan menambah satu kartu dashboard yang informatif.

## Aturan Tampilan

- Superadmin/admin: kartu AI Asisten Guru; sidebar menampilkan item AI sesuai konfigurasi yang ada.
- Guru: kartu dan item sidebar AI Asisten Guru.
- Siswa: tidak melihat kartu AI Asisten Guru.
- Sekolah & Paket tetap dapat dibuka dari sidebar superadmin karena halamannya sudah tersedia.
- Paket sekolah dan daftar calon fitur custom tidak berubah.

## Pemeriksaan Penerimaan

Pastikan kartu AI tampil untuk superadmin, admin, dan guru tetapi tidak untuk siswa; item sidebar dan tautan Sekolah & Paket tetap bekerja; serta build dan tes dashboard/sidebar yang relevan lulus.
