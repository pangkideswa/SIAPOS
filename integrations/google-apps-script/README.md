# SIAPOS Google Drive Storage Engine

Apps Script ini adalah gateway storage kecil untuk SIAPOS. Jangan gunakan script SIMAKGENBI lama atau memasukkan secret ke source code.

## Konfigurasi

1. Buat folder root `SIAPOS Storage` di akun Google Drive tujuan dan salin ID foldernya.
2. Buat proyek Apps Script baru, lalu salin `Code.gs` dan `appsscript.json`.
3. Di **Project Settings → Script Properties**, tambahkan:
   - `SIAPOS_ROOT_FOLDER_ID`: ID folder root.
   - `SIAPOS_STORAGE_SECRET`: random secret minimal 32 byte.
4. Deploy sebagai Web App, **Execute as: Me**, akses **Anyone**. Endpoint tetap membutuhkan secret pada body; URL saja tidak cukup untuk upload/delete.
5. Simpan URL deployment dan secret hanya pada environment server SIAPOS:

```env
GDRIVE_APPS_SCRIPT_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
GDRIVE_APPS_SCRIPT_SECRET=replace-with-random-secret
```

Jangan memakai variabel `NEXT_PUBLIC_*` untuk secret.

## Batasan

- Payload upload maksimal 8 MB karena Apps Script menerima Base64.
- Materi, tugas, pengumpulan, dan backup besar harus memakai Google Drive resumable API yang sudah ada.
- Kategori branding/avatar/bank-soal dibuat public-by-link agar bisa dirender browser. Berkas pembelajaran dan backup tetap privat.
- `schoolId` harus berasal dari sesi server SIAPOS. Browser tidak boleh menentukan tenant secara bebas.

## Request upload

```json
{
  "secret": "server-only",
  "action": "upload",
  "category": "school_branding",
  "schoolId": "uuid-sekolah",
  "ownerId": "123",
  "fileName": "logo.webp",
  "mimeType": "image/webp",
  "base64": "..."
}
```

Kategori: `platform_branding`, `database_backups`, `school_branding`, `avatars`, `bank_soal`, `materials`, `assignments`, dan `submissions`.
