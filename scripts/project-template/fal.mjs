// fal models through the Wix AI Gateway. The gateway may answer with the finished output, or with a queue id
// to poll; falRun handles both and returns the model's output body.
import { call } from './gateway.mjs';

export async function falRun(creds, modelId, input, { maxMin = 20 } = {}) {
  const out = await call(
    creds,
    'generateContentByPromptObject',
    { prompt: { falGatewayPayload: { modelId, falRequestPayload: input } } },
    { timeoutMs: maxMin * 60_000 },
  );
  // The gateway flattens fal's output into { videos: [{url}], audios: [{url}], images: [...] }.
  const flat = find(out, (o) => Array.isArray(o.videos) && Array.isArray(o.audios));
  const url = flat?.videos?.[0]?.url ?? flat?.audios?.[0]?.url;
  if (url) return { url, cost: Number(find(out, (o) => typeof o.cost === 'string')?.cost ?? 0) / 1e8 };
  const queued = find(out, (o) => o.request_id);
  if (queued) return falPoll(creds, modelId, queued.request_id, maxMin);
  throw new Error(`fal: unexpected reply: ${JSON.stringify(out).slice(0, 600)}`);
}

async function falPoll(creds, modelId, requestId, maxMin) {
  const end = Date.now() + maxMin * 60_000;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 8000));
    const out = await call(creds, 'pollImageGenerationResult', {
      falGetQueueResultRequest: { modelVendorId: modelId, requestId },
    }).catch((e) => ({ error: e.message }));
    const body = out?.falGetQueueResultResponse?.body;
    const url = body?.video?.url ?? body?.audio?.url;
    if (url) return { url };
    if (body?.status === 'FAILED' || body?.error) throw new Error(`fal failed: ${JSON.stringify(body).slice(0, 600)}`);
  }
  throw new Error(`fal poll timeout ${requestId}`);
}

function find(o, pred) {
  if (!o || typeof o !== 'object') return null;
  if (pred(o)) return o;
  for (const v of Object.values(o)) {
    const b = find(v, pred);
    if (b) return b;
  }
  return null;
}
