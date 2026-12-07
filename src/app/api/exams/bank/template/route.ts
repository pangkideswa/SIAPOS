import "server-only"
import { NextResponse } from "next/server"
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx"

function line(text: string, bold = false) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text, bold, size: 22 })],
  })
}

export async function GET() {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { after: 160 },
            children: [new TextRun({ text: "TEMPLATE IMPORT BANK SOAL SIAPOS", bold: true })],
          }),
          line("Panduan Singkat:", true),
          line("Awali setiap soal dengan nomor (contoh: 1. , 2. , 3. )."),
          line("Untuk pilihan ganda, tulis opsi A., B., C., D. (opsional E.) lalu tulis satu huruf kunci."),
          line("Untuk PG kompleks, tulis Tipe: PILIHAN_GANDA_KOMPLEKS lalu pisahkan huruf kunci dengan koma."),
          line("Untuk isian, tulis Tipe: ISIAN_SINGKAT dan pisahkan alternatif kunci dengan |."),
          line("Untuk esai, tulis Tipe: ESAI, Kunci: contoh jawaban, dan Rubrik 0: sampai skor maksimum."),
          line("Baris Bobot: menetapkan poin maksimum butir sesuai pedoman."),
          line("Baris Kesulitan: (MUDAH / SEDANG / SULIT) dan Pembahasan: bersifat opsional."),
          line("Jika soal butuh gambar, tempel langsung gambar di bawah baris pertanyaan atau tulis Gambar: https://..."),
          line("Hapus contoh soal di bawah ini sebelum mengunggah, atau langsung ganti isinya."),
          new Paragraph({ text: "", spacing: { after: 160 } }),

          line("Protokol yang digunakan untuk mengirim halaman web melalui internet secara aman dengan enkripsi adalah...", true),
          line("Tipe: PILIHAN_GANDA"),
          line("Kesulitan: MUDAH"),
          line("A. HTTP"),
          line("B. HTTPS"),
          line("C. FTP"),
          line("D. SMTP"),
          line("Kunci: B"),
          line("Pembahasan: HTTPS menggunakan SSL/TLS untuk mengenkripsi komunikasi antara browser dan server."),
          new Paragraph({ text: "", spacing: { after: 160 } }),

          line("2. Jelaskan fungsi utama DNS (Domain Name System) dalam jaringan komputer!", true),
          line("Tipe: ESAI"),
          line("Kesulitan: SEDANG"),
          line("Kunci: Menerjemahkan nama domain yang mudah dibaca manusia menjadi alamat IP."),
          line("Pembahasan: DNS memetakan nama domain seperti google.com ke alamat IP server tujuan."),
          line("Bobot: 3"),
          line("Rubrik 3: Fungsi dijelaskan tepat dengan contoh."),
          line("Rubrik 2: Fungsi dijelaskan tepat tanpa contoh."),
          line("Rubrik 1: Jawaban sebagian tepat."),
          line("Rubrik 0: Tidak menjawab atau jawaban tidak relevan."),
          new Paragraph({ text: "" }),
          line("3. Manakah protokol untuk mengakses halaman web?"),
          line("Tipe: PILIHAN_GANDA_KOMPLEKS"),
          line("A. HTTP"),
          line("B. SMTP"),
          line("C. HTTPS"),
          line("D. IMAP"),
          line("Kunci: A, C"),
          line("Bobot: 2"),
          new Paragraph({ text: "" }),
          line("4. Apa kepanjangan dari DNS?"),
          line("Tipe: ISIAN_SINGKAT"),
          line("Kunci: Domain Name System | Sistem Nama Domain"),
          line("Bobot: 2"),
        ],
      },
    ],
  })

  const buffer = await Packer.toBuffer(doc)

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": 'attachment; filename="Template-Bank-Soal-SIAPOS.docx"',
    },
  })
}
