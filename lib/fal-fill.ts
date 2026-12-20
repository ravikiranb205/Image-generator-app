import { setTimeout as delay } from "node:timers/promises";

const ORIGIN = "https://queue.fal.run";
export const FILL_ENDPOINT = "fal-ai/flux-pro/v1/fill";
const MAX_RESPONSE = 8 * 1024 * 1024;
export class FillError extends Error {}

function queueURL(value: string, id: string, status: boolean) {
  const url = new URL(value);
  const pattern = new RegExp("^/fal-ai/flux-pro(?:/v1/fill)?/requests/" + id + (status ? "/status$" : "$"));
  if (url.origin !== ORIGIN || url.username || url.password || !pattern.test(url.pathname)) throw new FillError();
  url.search = "";
  return url;
}
export async function readAtMost(response: Response, limit: number): Promise<Buffer> {
  if (!response.body || Number(response.headers.get("content-length")) > limit) throw new Error("Response too large");
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(parts, total);
      total += value.length;
      if (total > limit) throw new Error("Response too large");
      parts.push(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

export async function runFill(
  key: string, prompt: string, source: Buffer, mask: Buffer, signal: AbortSignal, request = fetch,
) {
  const headers = { Authorization: "Key " + key, "Content-Type": "application/json" };
  const opts = { headers, signal, redirect: "error" as const, cache: "no-store" as const };
  async function json(url: string | URL, init?: RequestInit) {
    const res = await request(url, { ...opts, ...init });
    if (!res.ok) throw new FillError(res.status === 422 ? "fal rejected the edit. Try a different photo or prompt." : "");
    return JSON.parse((await readAtMost(res, MAX_RESPONSE)).toString("utf8"));
  }
  const queue = await json(ORIGIN + "/" + FILL_ENDPOINT, {
    method: "POST",
    headers: {
      ...headers, "X-Fal-Request-Start-Timeout": "20", "X-Fal-Store-IO": "0", "X-Fal-No-Retry": "1",
    },
    body: JSON.stringify({
      prompt, num_images: 1, output_format: "png", sync_mode: true,
      image_url: "data:image/jpeg;base64," + source.toString("base64"),
      mask_url: "data:image/png;base64," + mask.toString("base64"),
    }),
  });
  if (typeof queue.request_id !== "string" || !/^[a-f0-9-]{36}$/i.test(queue.request_id)) throw new FillError();
  const statusURL = queueURL(queue.status_url, queue.request_id, true);
  const resultURL = queueURL(queue.response_url, queue.request_id, false);
  for (;;) {
    const status = await json(statusURL);
    if (status.status === "COMPLETED") break;
    if (!["IN_QUEUE", "IN_PROGRESS"].includes(status.status)) throw new FillError();
    await delay(750, undefined, { signal });
  }
  const data = await json(resultURL);
  const image = data.images?.[0]?.url;
  if (typeof image !== "string") throw new FillError();
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image)) {
    return Buffer.from(image.slice(image.indexOf(",") + 1), "base64");
  }
  const url = new URL(image);
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      !(url.hostname === "fal.media" || url.hostname.endsWith(".fal.media"))) throw new FillError();
  // Never forward the fal API key to the media host.
  const res = await request(url, { signal, redirect: "error", cache: "no-store" });
  if (!res.ok) throw new FillError();
  return readAtMost(res, MAX_RESPONSE);
}
