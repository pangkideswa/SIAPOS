# Menambahkan Peserta CBT Susulan dan Remedial

## Intent
Memungkinkan guru menambahkan siswa yang terlewat setelah CBT susulan atau remedial dibuat.

## Goals and non-goals
- Tambahkan siswa dari halaman Monitor ujian susulan/remedial.
- Izinkan saat ujian berstatus Draf atau Publish, hanya jika belum ada peserta yang mulai.
- Pertahankan peserta dan progres yang sudah ada; fitur ini tidak menghapus peserta.
- Tidak mengubah detail ujian atau alur pembuatan susulan/remedial.

## Approaches
- **Aksi Tambah Peserta di Monitor (dipilih):** dekat dengan daftar peserta yang dikelola dan tidak mencampur pengaturan ujian dengan roster.
- **Edit CBT dialog:** menyatukan pengaturan ujian dan roster, sehingga kurang sesuai dengan konteks kerja.

## Constraints and implementation calls
Validasi kelayakan siswa tetap dilakukan di server dengan aturan cakupan susulan/remedial yang berlaku, termasuk otorisasi staf dan pencegahan duplikat. Tolak perubahan jika ujian bukan Draf/Publish atau ada peserta yang sudah mulai. Perubahan hanya menambahkan peserta berstatus awal; peserta dan riwayat yang sudah ada tidak dihapus atau diubah.
