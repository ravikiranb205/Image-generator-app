import sharp from "sharp";

const SIDE = 960;
const LIMIT = 16_000_000;
export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
export const MAX_MASK_BYTES = 512 * 1024;
export class MaskInputError extends Error {}

async function decodeSource(source: Buffer) {
  const decoder = sharp(source, { limitInputPixels: LIMIT, failOn: "warning" });
  const meta = await decoder.metadata();
  if (!["jpeg", "png", "webp"].includes(meta.format ?? "") || (meta.pages ?? 1) !== 1) {
    throw new MaskInputError("Use a single-frame JPEG, PNG or WebP.");
  }
  return decoder.autoOrient().toColourspace("srgb").ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true });
}

export async function prepareMaskedImage(source: Buffer, maskPng: Buffer) {
  let original: Awaited<ReturnType<typeof decodeSource>>;
  let painted: { data: Buffer; info: { width: number; height: number } };
  try {
    original = await decodeSource(source);
    const maskImage = sharp(maskPng, { limitInputPixels: 1_048_576, failOn: "warning" });
    const meta = await maskImage.metadata();
    if (meta.format !== "png" || !meta.hasAlpha) throw new Error();
    painted = await maskImage.extractChannel("alpha").toColourspace("b-w").raw()
      .toBuffer({ resolveWithObject: true });
  } catch (e) {
    if (e instanceof MaskInputError) throw e;
    throw new MaskInputError("Could not read the photo or mask. Use a photo up to 16 megapixels.");
  }
  const { width, height } = original.info;
  const mw = painted.info.width, mh = painted.info.height;
  if (Math.abs(mw - mh * width / height) > Math.max(2, width / height)) {
    throw new MaskInputError("The mask does not line up with the photo. Reload the image and paint again.");
  }
  const mask = Buffer.alloc(width * height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < height; y++) {
    const row = Math.min(mh - 1, Math.floor((y + 0.5) * mh / height)) * mw;
    for (let x = 0; x < width; x++) {
      const sx = Math.min(mw - 1, Math.floor((x + 0.5) * mw / width));
      if (painted.data[row + sx] < 128) continue;
      mask[y * width + x] = 255;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y); count++;
    }
  }
  if (!count) throw new MaskInputError("Paint the area you want to change.");
  if (count / mask.length > 0.8) throw new MaskInputError("Select a smaller area so the model has unpainted context.");
  const pad = Math.max(24, Math.round(Math.max(x1 - x0 + 1, y1 - y0 + 1) * 0.18));
  const left = Math.max(0, x0 - pad), top = Math.max(0, y0 - pad);
  const cw = Math.min(width, x1 + pad + 1) - left;
  const ch = Math.min(height, y1 + pad + 1) - top;
  const crop = { left, top, width: cw, height: ch };
  const w = Math.max(1, Math.round(cw * SIDE / Math.max(cw, ch)));
  const h = Math.max(1, Math.round(ch * SIDE / Math.max(cw, ch)));
  const px = Math.floor((SIDE - w) / 2), py = Math.floor((SIDE - h) / 2);
  const extend = { left: px, top: py, right: SIDE - w - px, bottom: SIDE - h - py };
  const cropMask = Buffer.alloc(cw * ch);
  for (let y = 0; y < ch; y++) {
    const start = (top + y) * width + left;
    mask.copy(cropMask, y * cw, start, start + cw);
  }

  const [sourceCrop, maskCrop] = await Promise.all([
    sharp(original.data, { raw: { width, height, channels: 4 } }).extract(crop)
      .resize(w, h, { fit: "fill" }).flatten({ background: "#fff" }).extend({ ...extend, extendWith: "copy" })
      .jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer(),
    sharp(cropMask, { raw: { width: cw, height: ch, channels: 1 } })
      .resize(w, h, { fit: "fill", kernel: "nearest" }).extend({ ...extend, background: "#000" })
      .toColourspace("b-w").png().toBuffer(),
  ]);
  return { original, cropMask, crop, w, h, px, py, sourceCrop, maskCrop };
}

export async function finishMaskedImage(
  prepared: Awaited<ReturnType<typeof prepareMaskedImage>>,
  generated: Buffer,
) {
  const { original, cropMask, crop, w, h, px, py } = prepared;
  const { width: cw, height: ch, top, left } = crop;
  const output = sharp(generated, { limitInputPixels: 2_000_000, failOn: "warning" });
  const meta = await output.metadata();
  if (meta.width !== SIDE || meta.height !== SIDE) {
    throw new Error("Unexpected model output dimensions");
  }
  const [rgb, feather] = await Promise.all([
    output.extract({ left: px, top: py, width: w, height: h }).resize(cw, ch, { fit: "fill" })
      .toColourspace("srgb").removeAlpha().raw().toBuffer(),
    sharp(cropMask, { raw: { width: cw, height: ch, channels: 1 } })
      .blur(Math.min(4, Math.max(1, Math.max(cw, ch) / 500))).toColourspace("b-w").raw().toBuffer(),
  ]);
  const { width, height } = original.info;
  const data = Buffer.from(original.data);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const q = y * cw + x;
    if (cropMask[q] === 0) continue;
    const a = feather[q] / 255;
    const i = ((top + y) * width + left + x) * 4;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c] * (1 - a) + rgb[q * 3 + c] * a);
    data[i + 3] = Math.round(data[i + 3] * (1 - a) + 255 * a);
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}
