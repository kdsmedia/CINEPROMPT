# CinePrompt API Worker

Worker kecil untuk dua hal:

1. **Gambar gratis** — memanggil Workers AI `@cf/black-forest-labs/flux-1-schnell` dari akun Cloudflare Anda. Free plan memberi 10.000 Neuron/hari (sekitar 170–230 gambar/hari), tanpa kartu kredit.
2. **Menyembunyikan API key** — key Gemini disimpan sebagai secret Worker, jadi tidak pernah muncul di HTML yang di-commit ke repo publik.

## Endpoint

| Method | Path | Body | Balasan |
| --- | --- | --- | --- |
| GET | `/health` | – | `{ ok, imageModel, scriptProxy }` |
| POST | `/image` | `{ prompt, steps? }` | `{ image: "<base64 jpeg>", mimeType }` |
| POST | `/script` | `{ model?, body }` | respons mentah Gemini `generateContent` |

Kalau `APP_TOKEN` diisi, semua request (kecuali `/health` dan preflight) harus menyertakan header `x-app-token`.

## Deploy lewat dashboard (tanpa CLI)

1. Buka <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Worker**.
2. Beri nama, misalnya `cineprompt-api`, lalu **Deploy**.
3. Klik **Edit code**, hapus isi default, tempel seluruh isi `src/index.js`, lalu **Deploy**.
4. Buka **Settings → Bindings → Add → Workers AI**, isi nama variabel `AI`, simpan.
5. (Opsional) **Settings → Variables and Secrets**:
   - `GEMINI_API_KEY` — untuk proxy naskah (`/script`).
   - `APP_TOKEN` — token acak, agar hanya aplikasi Anda yang bisa memakai Worker.
   - `ALLOWED_ORIGINS` — default sudah `https://kdsmedia.github.io`; tambahkan domain Anda bila perlu.
6. Salin URL Worker, misalnya `https://cineprompt-api.<subdomain>.workers.dev`.

## Deploy lewat CLI

```bash
cd worker
npx wrangler login
npx wrangler deploy
npx wrangler secret put APP_TOKEN
npx wrangler secret put GEMINI_API_KEY   # opsional
```

## Worker aktif

- URL: `https://cineprompt-api.appsidhanie.workers.dev`
- Akun Cloudflare: ALTOMEDIA
- Model: `@cf/black-forest-labs/flux-1-schnell`
- Aplikasi memakai URL ini sebagai bawaan (`DEFAULT_WORKER_URL`). Kosongkan kolom
  "URL Cloudflare Worker" di modal API Key bila ingin kembali ke Gemini Image.

Deploy ulang setelah mengubah `src/index.js`:

```bash
cd worker && npx wrangler deploy
```

## Deploy lewat API token (tanpa login browser)

Dipakai bila akun memakai 2FA atau bila deployment dijalankan oleh agen/CI.

1. Dashboard → **My Profile → API Tokens → Create Token → Custom token**.
2. Izin minimum:
   - Account → **Workers Scripts → Edit**
   - Account → **Workers AI → Read**
3. Salin **Account ID** (Dashboard → Workers & Pages, ada di sisi kanan) dan token-nya.

```bash
export CLOUDFLARE_API_TOKEN=...      # token, bukan password
export CLOUDFLARE_ACCOUNT_ID=...     # 32 karakter hex
./deploy.sh                          # unggah, aktifkan workers.dev, cek /health
```

Variabel opsional: `SCRIPT_NAME`, `ALLOWED_ORIGINS`, `APP_TOKEN`, `GEMINI_API_KEY`.

Token hanya berizin Workers, jadi tidak bisa menyentuh DNS, billing, atau akun lain.
Cabut token setelah deploy bila tidak dipakai lagi.

## Uji cepat

```bash
curl -s https://cineprompt-api.<subdomain>.workers.dev/health

curl -s -X POST https://cineprompt-api.<subdomain>.workers.dev/image \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"cinematic photo of a traditional Javanese living room, warm afternoon light"}' \
  | head -c 120
```

## Memakai di aplikasi

Buka CinePrompt → **Atur API Key** → isi **URL Cloudflare Worker**. Setelah itu tombol
Render Gambar/Thumbnail memakai Worker (FLUX.1 schnell) alih-alih Gemini.

Catatan: FLUX.1 schnell tidak menerima gambar referensi, jadi konsistensi wajah/kostum
bertumpu pada teks prompt (yang sudah memuat kunci busana dan arsitektur). Kalau butuh
konsistensi maksimal dengan referensi gambar, pakai key Google AI Studio dengan kuota
model gambar.
