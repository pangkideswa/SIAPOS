# Auto-Publish CBT Susulan dan Remedial

## Tujuan

Mengurangi pekerjaan manual dengan memublikasikan CBT susulan/remedial saat jadwal mulai, tanpa bergantung pada Vercel Cron yang tidak tersedia per menit di paket Hobby.

## Pendekatan

1. **Vercel Cron** — dapat berjalan tanpa aktivitas pengguna, tetapi jadwal per menit memerlukan Pro/Enterprise.
2. **Aktivasi saat daftar siswa diminta** — dipilih pengguna untuk paket Hobby; tanpa biaya scheduler, tetapi status berubah pada permintaan pertama setelah jadwal mulai.
3. **Manual** — tidak mengurangi pekerjaan yang ingin dihilangkan.

## Cakupan

- Pada permintaan daftar CBT siswa, ubah ujian CBT susulan/remedial dari `DRAFT` menjadi `PUBLISH` jika `waktu_mulai` sudah tiba dan `waktu_selesai` belum lewat.
- Batasi transisi ke ujian yang memiliki `susulan_dari_id`; CBT reguler tidak berubah.
- Perbarui daftar CBT siswa setiap 60 detik selama halaman terbuka, supaya ujian aktif segera terlihat tanpa reload manual.
- Pertahankan pemeriksaan jadwal saat siswa memulai ujian; publikasi tidak mengizinkan pengerjaan sebelum waktu mulai.

## Batasan dan Bukan Cakupan

Tidak menjamin perubahan status tepat pada detik jadwal bila tidak ada permintaan ke aplikasi. Jika tidak ada siswa yang membuka/menyegarkan daftar, perubahan terjadi pada permintaan berikutnya. Ketepatan mandiri tanpa aktivitas memerlukan scheduler eksternal atau paket hosting yang mendukung Cron per menit.

Tidak memublikasikan CBT reguler atau ujian susulan yang sudah lewat waktu selesai. Tidak menambah job scheduler, endpoint cron, atau mengubah paket sekolah.

## Pemeriksaan Penerimaan

- Susulan/remedial DRAFT yang sedang dalam jendela jadwal menjadi PUBLISH saat daftar CBT siswa diminta.
- Ujian sebelum waktu mulai dan ujian yang sudah lewat waktu selesai tidak dipublikasikan.
- CBT reguler DRAFT tetap DRAFT.
- Halaman siswa memperbarui daftar saat tetap terbuka.
- Build dan tes terarah lulus.
