import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { prepareMaskedImage, finishMaskedImage } from "../lib/masked-image";
import { FILL_ENDPOINT, runFill, readAtMost } from "../lib/fal-fill";
import { POST } from "../app/api/masked-edit/route";

const png = (width: number, height: number, color: string) => sharp({
  create: { width, height, channels: 4, background: color },
}).png().toBuffer();

async function maskAt(w: number, h: number, rect?: [number, number, number, number]) {
  const raw = Buffer.alloc(w * h * 4);
  if (rect) for (let y = rect[1]; y < rect[3]; y++) for (let x = rect[0]; x < rect[2]; x++) {
    raw[(y * w + x) * 4 + 3] = 255;
  }
  return sharp(raw, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

test("preserves every unpainted RGBA pixel and full output dimensions despite a wholly red model result", async () => {
  const w = 216, h = 140;
  const sourceRaw = Buffer.alloc(w * h * 4);
  for (let i = 0; i < sourceRaw.length; i += 4) {
    sourceRaw[i] = 18; sourceRaw[i + 1] = (i / 4) % 256; sourceRaw[i + 2] = 122; sourceRaw[i + 3] = 255;
  }
  const source = await sharp(sourceRaw, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  const mask = await maskAt(w, h, [15, 30, 115, 55]);
  const prepared = await prepareMaskedImage(source, mask);
  const [cropInfo, maskInfo] = await Promise.all([sharp(prepared.sourceCrop).metadata(), sharp(prepared.maskCrop).metadata()]);
  assert.deepEqual([cropInfo.width, cropInfo.height, maskInfo.width, maskInfo.height], [960, 960, 960, 960]);
  const modelMask = await sharp(prepared.maskCrop).toColourspace("b-w").raw().toBuffer();
  assert.equal(modelMask[0], 0);
  assert(modelMask.includes(255));
  const output = await finishMaskedImage(prepared, await png(960, 960, "#ff0000"));
  const { data, info } = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [w, h]);
  let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const difference = !sourceRaw.subarray(i, i + 4).equals(data.subarray(i, i + 4));
    if (x < 15 || x >= 115 || y < 30 || y >= 55) assert.equal(difference, false, `pixel ${x},${y}`);
    else if (difference) changed++;
  }
  assert(changed > 2000);
  assert.deepEqual([...data.subarray((42 * w + 65) * 4, (42 * w + 65) * 4 + 4)], [255, 0, 0, 255]);
});

test("honors photo orientation and refuses empty, mismatched and oversized selections", async () => {
  const portrait = await sharp({ create: { width: 200, height: 120, channels: 3, background: "#aaa" } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const painted = await maskAt(60, 100, [0, 45, 24, 65]);
  const p = await prepareMaskedImage(portrait, painted);
  assert.deepEqual([p.original.info.width, p.original.info.height], [120, 200]);
  assert.equal(p.crop.left, 0);
  await assert.rejects(prepareMaskedImage(portrait, await maskAt(60, 100)), /Paint/);
  await assert.rejects(prepareMaskedImage(portrait, await maskAt(100, 60, [0, 0, 10, 10])), /line up/);
  await assert.rejects(prepareMaskedImage(portrait, await maskAt(60, 100, [0, 0, 60, 95])), /smaller/);
  await assert.rejects(finishMaskedImage(p, await png(20, 20, "#f00")), /dimensions/);
});

const id = "764cabcf-b745-4b3e-ae38-1200304cf45b";
const root = "https://queue.fal.run/fal-ai/flux-pro/requests/" + id;

test("sends one fixed fal request with inline images and no retries; reads only the trusted queue", async () => {
  const calls: string[] = [];
  const mock: typeof fetch = async (url, options) => {
    calls.push(String(url));
    assert.equal(options?.redirect, "error");
    if (options?.method === "POST") {
      const body = JSON.parse(String(options.body));
      assert.equal(body.num_images, 1);
      assert.equal(body.image_url, "data:image/jpeg;base64,YQ==");
      assert.equal(body.mask_url, "data:image/png;base64,Yg==");
      assert.equal(new Headers(options.headers).get("x-fal-no-retry"), "1");
      return Response.json({ request_id: id, status_url: root + "/status", response_url: root });
    }
    if (String(url).endsWith("/status")) return Response.json({ status: "COMPLETED" });
    return Response.json({ images: [{ url: "data:image/png;base64,Yw==" }] });
  };
  const output = await runFill("test", "new fabric", Buffer.from("a"), Buffer.from("b"), AbortSignal.timeout(2000), mock);
  assert.equal(output.toString(), "c");
  assert.deepEqual(calls, ["https://queue.fal.run/" + FILL_ENDPOINT, root + "/status", root]);
});

test("does not forward credentials to unexpected queue URLs or beyond the CDN", async () => {
  let calls = 0;
  const badQueue: typeof fetch = async () => {
    calls++;
    return Response.json({ request_id: id, status_url: "https://elsewhere.test" + new URL(root + "/status").pathname, response_url: root });
  };
  await assert.rejects(runFill("test", "p", Buffer.alloc(1), Buffer.alloc(1), AbortSignal.timeout(2000), badQueue));
  assert.equal(calls, 1);
  const goodMedia: typeof fetch = async (url, options) => {
    if (options?.method === "POST") return Response.json({ request_id: id, status_url: root + "/status", response_url: root });
    if (String(url).endsWith("/status")) return Response.json({ status: "COMPLETED" });
    if (String(url) === root) return Response.json({ images: [{ url: "https://v3.fal.media/files/x/paint.png" }] });
    assert.equal(new Headers(options?.headers).has("authorization"), false);
    assert.equal(options?.redirect, "error");
    return new Response("c");
  };
  const result = await runFill("test", "p", Buffer.alloc(1), Buffer.alloc(1), AbortSignal.timeout(2000), goodMedia);
  assert.equal(result.toString(), "c");
  await assert.rejects(readAtMost(new Response("abc"), 2), /too large/i);
});

test("the route is disabled without secrets and refuses an incorrect code before uploads", async () => {
  const old = [process.env.FAL_KEY, process.env.IMAGE_STUDIO_ACCESS_TOKEN];
  try {
    delete process.env.FAL_KEY;
    delete process.env.IMAGE_STUDIO_ACCESS_TOKEN;
    const req = () => new Request("https://studio.test/api/masked-edit", { method: "POST" });
    assert.equal((await POST(req())).status, 503);
    process.env.FAL_KEY = "test-only";
    process.env.IMAGE_STUDIO_ACCESS_TOKEN = "test-only-passcode-not-production";
    assert.equal((await POST(req())).status, 401);
    const right = new Request("https://studio.test/api/masked-edit", {
      method: "POST", headers: { "x-image-studio-token": process.env.IMAGE_STUDIO_ACCESS_TOKEN },
    });
    assert.equal((await POST(right)).status, 400);
  } finally {
    for (const [i, key] of ["FAL_KEY", "IMAGE_STUDIO_ACCESS_TOKEN"].entries()) {
      if (old[i] === undefined) delete process.env[key];
      else process.env[key] = old[i];
    }
  }
});
