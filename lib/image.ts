import sharp from "sharp";
import {
  MAX_UPLOAD_BYTES,
  MODELS,
  type ModelId,
} from "./models";
import { PayloadError } from "./payload";

const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

export type PreparedImage = {
  base64: string;
  mimeType: string;
  width: number;
  height: number;
  resized: boolean;
};

function detectMime(buffer: Buffer): string | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function fitWithin(
  width: number,
  height: number,
  minSide: number,
  maxSide: number,
): { width: number; height: number } {
  let nextWidth = width;
  let nextHeight = height;

  const longest = Math.max(nextWidth, nextHeight);
  if (longest > maxSide) {
    const scale = maxSide / longest;
    nextWidth = Math.max(1, Math.round(nextWidth * scale));
    nextHeight = Math.max(1, Math.round(nextHeight * scale));
  }

  const shortest = Math.min(nextWidth, nextHeight);
  if (shortest < minSide) {
    const scale = minSide / shortest;
    nextWidth = Math.round(nextWidth * scale);
    nextHeight = Math.round(nextHeight * scale);
  }

  if (Math.max(nextWidth, nextHeight) > maxSide) {
    const scale = maxSide / Math.max(nextWidth, nextHeight);
    nextWidth = Math.max(minSide, Math.round(nextWidth * scale));
    nextHeight = Math.max(minSide, Math.round(nextHeight * scale));
  }

  return {
    width: Math.min(maxSide, Math.max(minSide, nextWidth)),
    height: Math.min(maxSide, Math.max(minSide, nextHeight)),
  };
}

export async function prepareSourceImage(
  bytes: Buffer,
  declaredType: string | undefined,
  modelId: ModelId,
): Promise<PreparedImage> {
  if (!bytes.length) {
    throw new PayloadError("The uploaded image is empty.");
  }
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new PayloadError("Images must be 8 MB or smaller.");
  }

  const detected = detectMime(bytes);
  if (!detected || !ALLOWED_MIME.has(detected)) {
    throw new PayloadError("Upload a PNG, JPEG, or WebP image.");
  }
  if (declaredType && ALLOWED_MIME.has(declaredType) && declaredType !== detected) {
    throw new PayloadError("The file type does not match the image contents.");
  }

  const spec = MODELS[modelId];
  let pipeline = sharp(bytes, { failOn: "truncated" }).rotate();
  const metadata = await pipeline.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (!width || !height) {
    throw new PayloadError("Could not read the image dimensions.");
  }
  if (width < 64 || height < 64) {
    throw new PayloadError("Each side of the source image must be at least 64 pixels.");
  }

  const target = fitWithin(width, height, spec.minSide, spec.maxSide);
  const resized = target.width !== width || target.height !== height;
  if (resized) {
    pipeline = pipeline.resize(target.width, target.height, { fit: "fill" });
  }

  let output: Buffer;
  let mimeType = detected;
  if (detected === "image/jpeg") {
    output = await pipeline.jpeg({ quality: 92 }).toBuffer();
  } else if (detected === "image/webp") {
    output = await pipeline.webp({ quality: 92 }).toBuffer();
  } else {
    output = await pipeline.png().toBuffer();
    mimeType = "image/png";
  }

  return {
    base64: output.toString("base64"),
    mimeType,
    width: target.width,
    height: target.height,
    resized,
  };
}
