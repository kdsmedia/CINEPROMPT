#!/usr/bin/env bash
# Deploy CinePrompt Worker lewat Cloudflare API (tanpa login browser / 2FA).
#
# Butuh dua environment variable:
#   CLOUDFLARE_API_TOKEN   token dengan izin: Workers Scripts:Edit, Workers AI:Read
#   CLOUDFLARE_ACCOUNT_ID  ID akun (32 karakter hex)
#
# Opsional:
#   SCRIPT_NAME      default: cineprompt-api
#   ALLOWED_ORIGINS  default: https://kdsmedia.github.io,http://localhost:12000,http://localhost:12001
#   APP_TOKEN        secret untuk membatasi pemakaian Worker
#   GEMINI_API_KEY   secret untuk endpoint /script
set -euo pipefail

: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN belum diisi}"
: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID belum diisi}"

SCRIPT_NAME="${SCRIPT_NAME:-cineprompt-api}"
ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-https://kdsmedia.github.io,http://localhost:12000,http://localhost:12001}"
API="https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}"
DIR="$(cd "$(dirname "$0")" && pwd)"

json_field() { python3 -c "import json,sys;d=json.load(sys.stdin);print(json.dumps(d.get('$1')));"; }

check() {
    python3 -c "import json,sys;d=json.load(sys.stdin);ok=d.get('success');print('   ' + ('ok' if ok else 'GAGAL: ' + json.dumps(d.get('errors'))));sys.exit(0 if ok else 1)"
}

echo "== 1/5 Unggah kode Worker"
METADATA=$(python3 -c "
import json, os
print(json.dumps({
    'main_module': 'index.js',
    'compatibility_date': '2025-09-01',
    'bindings': [
        {'type': 'ai', 'name': 'AI'},
        {'type': 'plain_text', 'name': 'ALLOWED_ORIGINS', 'text': os.environ['ALLOWED_ORIGINS']},
    ],
}))
")
curl -sS -X PUT "${API}/workers/scripts/${SCRIPT_NAME}" \
    -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
    -F "metadata=${METADATA};type=application/json" \
    -F "index.js=@${DIR}/src/index.js;type=application/javascript+module" | check

echo "== 2/5 Aktifkan subdomain workers.dev"
curl -sS -X POST "${API}/workers/scripts/${SCRIPT_NAME}/subdomain" \
    -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
    -H 'Content-Type: application/json' \
    --data '{"enabled":true,"previews_enabled":false}' | check

if [ -n "${APP_TOKEN:-}" ]; then
    echo "== 3/5 Pasang secret APP_TOKEN"
    BODY=$(APP_TOKEN="$APP_TOKEN" python3 -c "import json,os;print(json.dumps({'name':'APP_TOKEN','text':os.environ['APP_TOKEN'],'type':'secret_text'}))")
    curl -sS -X PUT "${API}/workers/scripts/${SCRIPT_NAME}/secrets" \
        -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
        -H 'Content-Type: application/json' --data "$BODY" | check
else
    echo "== 3/5 Lewati APP_TOKEN (tidak diisi)"
fi

if [ -n "${GEMINI_API_KEY:-}" ]; then
    echo "== 4/5 Pasang secret GEMINI_API_KEY"
    BODY=$(GEMINI_API_KEY="$GEMINI_API_KEY" python3 -c "import json,os;print(json.dumps({'name':'GEMINI_API_KEY','text':os.environ['GEMINI_API_KEY'],'type':'secret_text'}))")
    curl -sS -X PUT "${API}/workers/scripts/${SCRIPT_NAME}/secrets" \
        -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
        -H 'Content-Type: application/json' --data "$BODY" | check
else
    echo "== 4/5 Lewati GEMINI_API_KEY (tidak diisi)"
fi

echo "== 5/5 Cek kesehatan Worker"
SUBDOMAIN=$(curl -sS "${API}/workers/subdomain" -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" | json_field result | tr -d '"')
URL="https://${SCRIPT_NAME}.${SUBDOMAIN}.workers.dev"
echo "   URL: ${URL}"
curl -sS "${URL}/health" && echo
echo "Selesai. Tempel URL di atas ke CinePrompt -> Atur API Key -> URL Cloudflare Worker."
