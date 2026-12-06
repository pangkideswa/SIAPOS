# Deployment SIAPOS untuk ASAS

Simpan cadangan basis data produksi dan verifikasi pemulihannya di staging. Jalankan staging dengan salinan basis data yang terpisah dari produksi. Gunakan sumber PostgreSQL yang sama ketika merilis ulang produksi agar perubahan dari antarmuka SIAPOS tetap tersimpan.

## Migrasi data

- Untuk basis data yang sudah dikelola oleh Prisma Migrate, periksa status dan riwayat migrasi pada staging, lalu uji `prisma migrate deploy`. Dua migrasi CBT membuat tabel yang belum tersedia dan menambahkan kolom kelas yang opsional. Soal lama tanpa kelas tetap tersimpan.
- Jika produksi sebelumnya disinkronkan dengan `db push`, periksa status riwayat terlebih dahulu. Uji dua skrip migrasi CBT terbaru pada salinan data. Tetapkan baseline riwayat migrasi secara terpisah setelah struktur lama diverifikasi sebelum menjalankan `migrate deploy` secara umum.
- Untuk rilis ini, hindari `migrate reset`, `db push --accept-data-loss`, dan `db:seed` pada produksi. Seed saat ini menghapus data dari beberapa tabel.
- Bandingkan jumlah baris dan sampel data sebelum dan sesudah migrasi, termasuk siswa, pengguna, soal, paket, peserta, jawaban, serta nilai. Cek juga URL lampiran.

## Gladi bersih

Tetapkan kelas pada soal yang akan dimasukkan ke paket baru. Paket yang sudah ada tetap mempertahankan anggota lama. Buka jadwal dan verifikasi jam WIB dengan pengawas. Uji paket tiap mapel dan kelas dengan akun siswa berbeda, lalu cek jawaban dan status di panel pengawas setelah peserta mengumpulkan. Gunakan staging yang setara dengan produksi untuk mengukur beban serentak dan latensi jaringan sekolah.
