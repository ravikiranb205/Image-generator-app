export const SD35_LARGE_MODEL_ID = "stability.sd3-5-large-v1:0";
export const STABLE_IMAGE_ULTRA_MODEL_ID = "stability.stable-image-ultra-v1:1";

export const DEFAULT_MODEL_ID = SD35_LARGE_MODEL_ID;
export const DEFAULT_STRENGTH = 0.65;
export const DEFAULT_REGION = "us-west-2";
export const MAX_PROMPT_CHARS = 10_000;
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export type ModelId =
  | typeof SD35_LARGE_MODEL_ID
  | typeof STABLE_IMAGE_ULTRA_MODEL_ID;

export type OutputFormat = "png" | "jpeg" | "webp";

export type ModelSpec = {
  id: ModelId;
  label: string;
  description: string;
  supportsMode: boolean;
  outputFormats: OutputFormat[];
  seedMax: number;
  minSide: number;
  maxSide: number;
};

export const MODELS: Record<ModelId, ModelSpec> = {
  [SD35_LARGE_MODEL_ID]: {
    id: SD35_LARGE_MODEL_ID,
    label: "Stable Diffusion 3.5 Large",
    description: "Versatile image-to-image with PNG, JPEG, or WebP output.",
    supportsMode: true,
    outputFormats: ["png", "jpeg", "webp"],
    seedMax: 4_294_967_294,
    minSide: 64,
    maxSide: 1536,
  },
  [STABLE_IMAGE_ULTRA_MODEL_ID]: {
    id: STABLE_IMAGE_ULTRA_MODEL_ID,
    label: "Stable Image Ultra",
    description: "Higher-fidelity image-to-image. Bedrock accepts PNG or JPEG output.",
    supportsMode: false,
    outputFormats: ["png", "jpeg"],
    seedMax: 4_294_967_295,
    minSide: 640,
    maxSide: 1536,
  },
};

export const MODEL_LIST = Object.values(MODELS);

export function isModelId(value: string): value is ModelId {
  return value === SD35_LARGE_MODEL_ID || value === STABLE_IMAGE_ULTRA_MODEL_ID;
}

export function isOutputFormat(value: string): value is OutputFormat {
  return value === "png" || value === "jpeg" || value === "webp";
}

export function mimeForFormat(format: OutputFormat): string {
  if (format === "jpeg") return "image/jpeg";
  if (format === "webp") return "image/webp";
  return "image/png";
}
