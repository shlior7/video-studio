// Thin client for the Wix AI Gateway over HTTPS, signed with an app's S2S token
// (the same way ai-hub's serverless does it in local dev).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import dotenv from 'dotenv';

const require = createRequire(import.meta.url);
const http = require('@wix/ambassador-ds-wix-ai-gateway-v1-prompt/http');
const { Signer } = require('@wix/wix-server-to-server-signer');

const BASE_URL = 'https://www.wixapis.com';

export function loadEnv(path) {
  const env = dotenv.parse(readFileSync(path));
  const appDefId = env.app_def_id?.trim();
  const appSecret = env.app_secret?.trim();
  if (!appDefId || !appSecret) throw new Error(`app_def_id / app_secret missing in ${path}`);
  return { appDefId, appSecret };
}

export async function call(creds, method, payload, { timeoutMs = 300_000 } = {}) {
  const meta = http[method](payload)({ isSSR: false, host: new URL(BASE_URL).host });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}${meta.url}`, {
      method: meta.method ?? 'POST',
      body: typeof meta.data === 'string' ? meta.data : JSON.stringify(meta.data),
      headers: {
        ...(meta.headers ?? {}),
        Authorization: new Signer(creds.appDefId, creds.appSecret).sign(),
        'X-Wix-Client-Artifact-ID': 'ai-hub',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} HTTP ${res.status}: ${text.slice(0, 800)}`);
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

// Gemini image generation with optional reference images.
// The gateway takes and returns media as URLs (inlineData.data is a WEB_URL both ways).
// refs: [{ mimeType, url }]. Returns { url, buf, mimeType }.
export async function geminiImage(creds, { prompt, refs = [], aspectRatio = '16:9', model = 'GEMINI_3_0_PRO_IMAGE' }) {
  const parts = [
    ...refs.map((r) => ({ inlineData: { mimeType: r.mimeType, data: r.url } })),
    { text: prompt },
  ];
  const out = await call(creds, 'generateContentByPromptObject', {
    prompt: {
      googleGeminiGenerateContentRequest: {
        model,
        contents: [{ role: 'USER', parts }],
        generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio, imageSize: '2K' } },
      },
    },
  });
  const cands = out?.response?.googleGeminiGenerateContentResponse?.candidates ?? [];
  for (const c of cands) {
    for (const p of c?.content?.parts ?? []) {
      const url = p?.inlineData?.data;
      if (url) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`download ${res.status}: ${url.slice(0, 120)}`);
        return { url, buf: Buffer.from(await res.arrayBuffer()), mimeType: p.inlineData.mimeType };
      }
    }
  }
  throw new Error(`no image in response: ${JSON.stringify(out).slice(0, 800)}`);
}
