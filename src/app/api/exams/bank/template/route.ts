import "server-only"
import { NextResponse } from "next/server"
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx"
import { requireApiUser } from "@/auth/api-authorization"

function line(text: string, bold = false) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text, bold, size: 22 })],
  })
}

export async function GET() {
  await requireApiUser("super_admin", "admin", "guru")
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
          line("1. Awali setiap soal dengan nomor (contoh: 1. , 2. , 3. )."),
          line("2. Untuk Pilihan Ganda, tulis opsi A., B., C., D. (opsional E.) lalu tulis Kunci: A/B/C/D."),
          line("3. Untuk Esai, tulis Tipe: ESAI lalu tulis Kunci: <jawaban singkat / rubrik>."),
          line("4. Baris Kesulitan: (MUDAH / SEDANG / SULIT) dan Pembahasan: bersifat opsional."),
          line("5. Jika soal butuh gambar, tempel langsung gambar di bawah baris pertanyaan atau tulis Gambar: https://..."),
          line("6. Hapus contoh soal di bawah ini sebelum mengunggah, atau langsung ganti isinya."),
          new Paragraph({ text: "", spacing: { after: 160 } }),

          line("1. Protokol yang digunakan untuk mengirim halaman web melalui internet secara aman dengan enkripsi adalah...", true),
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
