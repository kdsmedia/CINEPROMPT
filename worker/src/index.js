/**
 * CinePrompt API Worker
 *
 * Endpoint:
 *   GET  /health  -> status + model
 *   POST /image   -> { prompt, steps? } -> { image: "<base64 jpeg>", mimeType }
 *   POST /script  -> proxy Gemini generateContent (opsional, butuh secret GEMINI_API_KEY)
 *
 * Tujuan: menyembunyikan API key dari browser dan memberi jalur gambar gratis
 * lewat Workers AI (FLUX.1 schnell, kuota gratis harian Cloudflare).
 */

const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const DEFAULT_ALLOWED_ORIGINS = 'https://kdsmedia.github.io,http://localhost:12000,http://localhost:12001';
const MAX_PROMPT_CHARS = 2000;

function parseOrigins(env) {
    return String(env.ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS)
        .split(',')
        .map(o => o.trim())
        .filter(Boolean);
}

function corsHeaders(env, origin) {
    const allowed = parseOrigins(env);
    const ok = allowed.includes('*') || allowed.some(o => origin === o);
    return {
        'Access-Control-Allow-Origin': ok ? (origin || '*') : (allowed[0] || 'null'),
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type,x-app-token',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin'
    };
}

function json(payload, cors, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors }
    });
}

function authorized(request, env) {
    if (!env.APP_TOKEN) return true;
    return request.headers.get('x-app-token') === env.APP_TOKEN;
}

async function handleImage(request, env, cors) {
    let body;
    try {
        body = await request.json();
    } catch {
        return json({ error: 'Body harus JSON.' }, cors, 400);
    }

    const prompt = String(body?.prompt || '').trim().slice(0, MAX_PROMPT_CHARS);
    if (prompt.length < 3) return json({ error: 'Prompt terlalu pendek.' }, cors, 400);

    const steps = Math.min(8, Math.max(1, Number(body?.steps) || 4));

    try {
        const out = await env.AI.run(IMAGE_MODEL, { prompt, steps });
        if (!out?.image) return json({ error: 'Model tidak mengembalikan gambar.' }, cors, 502);
        return json({ image: out.image, mimeType: 'image/jpeg', model: IMAGE_MODEL }, cors);
    } catch (err) {
        const message = String(err?.message || err);
        const quota = /neuron|quota|429|limit/i.test(message);
        return json(
            {
                error: quota
                    ? 'Kuota gratis Workers AI habis atau sedang dibatasi. Coba lagi setelah 00:00 UTC.'
                    : `Gagal membuat gambar: ${message}`
            },
            cors,
            quota ? 429 : 502
        );
    }
}

async function handleScript(request, env, cors) {
    if (!env.GEMINI_API_KEY) return json({ error: 'Secret GEMINI_API_KEY belum diisi.' }, cors, 500);

    let body;
    try {
        body = await request.json();
    } catch {
        return json({ error: 'Body harus JSON.' }, cors, 400);
    }

    const model = String(body?.model || 'gemini-2.5-flash').replace(/[^a-zA-Z0-9.\-]/g, '');
    const payload = body?.body;
    if (!payload) return json({ error: 'Field "body" wajib diisi.' }, cors, 400);

    const upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
            body: JSON.stringify(payload)
        }
    );

    return new Response(upstream.body, {
        status: upstream.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors }
    });
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const origin = request.headers.get('Origin') || '';
        const cors = corsHeaders(env, origin);

        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

        if (url.pathname === '/health') {
            return json({ ok: true, imageModel: IMAGE_MODEL, scriptProxy: Boolean(env.GEMINI_API_KEY) }, cors);
        }

        if (!authorized(request, env)) return json({ error: 'Token aplikasi tidak valid.' }, cors, 401);

        if (url.pathname === '/image' && request.method === 'POST') return handleImage(request, env, cors);
        if (url.pathname === '/script' && request.method === 'POST') return handleScript(request, env, cors);

        return json({ error: 'Endpoint tidak ditemukan.' }, cors, 404);
    }
};
