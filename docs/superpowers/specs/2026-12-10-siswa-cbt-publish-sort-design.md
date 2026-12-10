# Urutan Ujian CBT Siswa

## Intent
Memudahkan siswa menemukan ujian yang sudah dipublikasikan dan masih perlu dikerjakan.

## Goals and non-goals
- Ujian berstatus `PUBLISH` yang belum selesai tampil di atas dalam daftar CBT siswa.
- Setelah siswa menyelesaikan ujian, ujian itu kembali ke posisi sesuai urutan dasar.
- Urutan stabil untuk ujian dalam kelompok yang sama.
- Tidak mengubah endpoint bersama atau daftar Quiz.

## Approaches
- **Urutkan stabil di halaman CBT (dipilih):** pertahankan urutan API sebagai urutan dasar, promosikan ujian `PUBLISH` yang belum selesai. Perubahan hanya berlaku di CBT siswa.
- **Urutkan di API:** memengaruhi semua konsumen endpoint bersama, termasuk Quiz; tidak sesuai cakupan.

## Constraints and implementation calls
Gunakan status ujian `PUBLISH` dan status peserta `SELESAI` yang sudah tersedia. Ujian yang telah selesai tidak dipromosikan, sehingga urutan dasarnya tetap berlaku. Tidak ada perubahan pada tampilan kartu, filter, atau paginasi selain urutan data yang ditampilkan.
