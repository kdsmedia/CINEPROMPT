# CINEPROMPT

Studio pembuat naskah & visual film konsisten (satu file HTML, tanpa build step).

**Situs:** https://kdsmedia.github.io/CINEPROMPT/

## Isi repo

| File | Keterangan |
| --- | --- |
| `index.html` | Halaman pembuka, mengarahkan ke aplikasi |
| `cineprompt.html` | Aplikasi lengkap (UI + logika) |

## Menjalankan

Buka situs di atas, atau unduh file aplikasinya dan buka langsung di browser — tidak perlu server.

## API Key

Aplikasi memanggil Google Gemini langsung dari browser, jadi key tidak disimpan di repo ini.
Klik **Atur API Key** di aplikasi, lalu isi:

- **Google Gemini API Key** — untuk naskah dan sinopsis.
- **Gemini API Key untuk Gambar** — opsional, dipakai bila key utama tidak punya kuota model gambar.
- **Grok (xAI) API Key** — opsional, alternatif penyedia naskah/gambar.

Key disimpan hanya di `sessionStorage` tab tersebut dan dikirim langsung ke Google/xAI, tidak lewat server lain.

> Catatan: model gambar Gemini memerlukan billing aktif di project Google Cloud terkait. Tanpa billing, permintaan gambar akan dijawab `429` dengan `limit: 0`.

## Gambar tanpa biaya

Tiga jalur, pilih satu:

| Jalur | Kuota gratis | Catatan |
| --- | --- | --- |
| Google AI Studio (`gemini-2.5-flash-image`) | ±500–1.500 gambar/hari | Key harus dibuat di AI Studio, bukan key project GCP. Mendukung gambar referensi (wajah & kostum konsisten). |
| Cloudflare Workers AI (`flux-1-schnell`) | 10.000 Neuron/hari, ±170–230 gambar | Tanpa kartu kredit. Key tersembunyi di Worker. Tidak menerima gambar referensi. |
| Pollinations (`image.pollinations.ai`) | Tanpa key | Tanpa SLA, kualitas bervariasi. |

Worker Cloudflare sudah disiapkan di folder [`worker/`](worker/README.md): endpoint `/image`
untuk gambar, `/script` untuk proxy naskah, CORS terbatas ke origin aplikasi.

## Keamanan

Jangan menaruh API key di dalam file yang di-commit. Repo ini publik, dan GitHub Push Protection akan menolak push yang memuat kredensial.

## Sumber Gambar

Gambar scene dan thumbnail memakai Cloudflare Workers AI (FLUX.1 schnell) lewat
Worker `https://cineprompt-api.appsidhanie.workers.dev`. URL ini terisi otomatis
sebagai nilai bawaan; bisa diganti atau dikosongkan di **Atur API Key**.
Bila dikosongkan, aplikasi kembali memakai Gemini Image dengan API key manual.

## Login Google & Sinkronisasi Proyek

Konfigurasi Firebase ada di `window.CINEPROMPT_FIREBASE_CONFIG` di dalam
`cineprompt.html`, memakai project `cineprompt-8a29c`. Login, logout, dan
sinkronisasi proyek ke Firestore sudah ada di kode aplikasi.

Terverifikasi: popup Google terbuka normal dari `https://kdsmedia.github.io`
dan `http://localhost:12000`, jadi kedua origin itu sudah terdaftar sebagai
authorized domain.

### Aturan Firestore wajib diganti

Aturan project ini masih terbuka: permintaan tulis tanpa login pun lolos
pemeriksaan aturan. Artinya siapa pun yang tahu project ID bisa membaca,
mengubah, atau menghapus proyek semua pengguna.

Buka Firebase Console -> Firestore Database -> Rules, lalu pakai:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /artifacts/{appId}/users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

Dengan aturan itu setiap pengguna hanya bisa mengakses dokumennya sendiri.

## Konsistensi wajah pemeran

Foto pemeran di panel "Referensi Wajah Pemeran" hanya bisa dibaca model yang
mendukung input gambar. Pembagian tugasnya:

- Ada foto acuan + API Key Gemini: Gemini image dipakai lebih dulu karena bisa
  membaca foto, dan prompt menyebut urutan gambar acuan satu per satu.
- Tanpa API Key Gemini: sumber gratis Cloudflare FLUX hanya memproses teks,
  jadi foto tidak dipakai. Aplikasi memberi peringatan, dan keterangan di bawah
  gambar menyebut sumbernya.

Setiap gambar yang dirender menampilkan keterangan sumber di sudut bawah, jadi
terlihat apakah foto acuan benar-benar dipakai atau tidak.
