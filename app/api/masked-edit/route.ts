import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { FillError, readAtMost, runFill } from "@/lib/fal-fill";
import { finishMaskedImage, MaskInputError, MAX_MASK_BYTES, MAX_SOURCE_BYTES, prepareMaskedImage } from "@/lib/masked-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BODY_LIMIT = MAX_SOURCE_BYTES + MAX_MASK_BYTES + 16 * 1024;
let lastStarted = 0;
let inFlight = false;

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const key = process.env.FAL_KEY?.trim();
  const access = process.env.IMAGE_STUDIO_ACCESS_TOKEN?.trim();
  if (!key || !access || access.length < 24) return error("Masked Edit is not configured on the server.", 503);
  const supplied = request.headers.get("x-image-studio-token") ?? "";
  const hash = (value: string) => createHash("sha256").update(value).digest();
  if (supplied.length > 256 || !timingSafeEqual(hash(supplied), hash(access))) {
    return error("Enter the studio access code.", 401);
  }
  if (inFlight || Date.now() - lastStarted < 10_000) return error("Wait for the current edit or try again in a few seconds.", 429);
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) return error("Send the photo, mask and prompt as form data.", 400);

  // Lock before decoding to bound memory and inference per warm process.
  inFlight = true;
  try {
    let form: FormData;
    try {
      const bytes = await readAtMost(new Response(request.body, { headers: request.headers }), BODY_LIMIT);
      form = await new Response(new Uint8Array(bytes), { headers: { "Content-Type": request.headers.get("content-type")! } }).formData();
    } catch {
      return error("Invalid upload or photo larger than 8 MB.", 400);
    }
    const image = form.get("image"), mask = form.get("mask"), prompt = form.get("prompt");
    if (!(image instanceof File) || !image.size || image.size > MAX_SOURCE_BYTES ||
        !(mask instanceof File) || !mask.size || mask.size > MAX_MASK_BYTES ||
        typeof prompt !== "string" || !prompt.trim() || prompt.trim().length > 1200) {
      return error("Attach a photo up to 8 MB, a painted mask, and a prompt between 1 and 1,200 characters.", 400);
    }
    const prepared = await prepareMaskedImage(Buffer.from(await image.arrayBuffer()), Buffer.from(await mask.arrayBuffer()));
    const signal = AbortSignal.any([AbortSignal.timeout(47_000), request.signal]);
    lastStarted = Date.now();
    let generated: Buffer;
    try {
      generated = await runFill(key, prompt.trim(), prepared.sourceCrop, prepared.maskCrop, signal);
    } catch (cause) {
      if (signal.aborted) return error("The edit timed out. It may still finish at fal; check usage before retrying.", 504);
      return error(cause instanceof FillError && cause.message ? cause.message : "fal did not return an edit. Check the provider dashboard before retrying.", 502);
    }
    const final = await finishMaskedImage(prepared, generated);
    return new Response(new Uint8Array(final), {
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  } catch (cause) {
    return cause instanceof MaskInputError ? error(cause.message, 400) : error("Could not assemble the edited PNG.", 502);
  } finally {
    inFlight = false;
  }
}
