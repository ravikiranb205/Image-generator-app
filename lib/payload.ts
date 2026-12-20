import {
  DEFAULT_STRENGTH,
  MAX_PROMPT_CHARS,
  MODELS,
  isModelId,
  isOutputFormat,
  type ModelId,
  type OutputFormat,
} from "./models";

export type ImageToImageInput = {
  modelId: string;
  prompt: string;
  imageBase64: string;
  strength?: number;
  negativePrompt?: string;
  seed?: number | null;
  outputFormat?: string;
};

export type BuiltInvokeRequest = {
  modelId: ModelId;
  body: Record<string, string | number>;
};

export class PayloadError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = "PayloadError";
  }
}

function requirePrompt(prompt: string): string {
  const trimmed = prompt.trim();
  if (!trimmed) {
    throw new PayloadError("Enter a prompt describing the transformation.");
  }
  if (trimmed.length > MAX_PROMPT_CHARS) {
    throw new PayloadError(
      `Prompt must be ${MAX_PROMPT_CHARS.toLocaleString()} characters or fewer.`,
    );
  }
  return trimmed;
}

function requireImage(imageBase64: string): string {
  const trimmed = imageBase64.trim();
  if (!trimmed) {
    throw new PayloadError("Attach a source image before generating.");
  }
  if (trimmed.startsWith("data:")) {
    throw new PayloadError("Image must be raw base64 without a data URL prefix.");
  }
  return trimmed;
}

function normalizeStrength(strength: number | undefined): number {
  const value = strength ?? DEFAULT_STRENGTH;
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new PayloadError("Strength must be a number between 0.0 and 1.0.");
  }
  return Math.round(value * 1000) / 1000;
}

function normalizeSeed(
  seed: number | null | undefined,
  seedMax: number,
): number | undefined {
  if (seed === undefined || seed === null) return undefined;
  if (!Number.isInteger(seed) || seed < 0 || seed > seedMax) {
    throw new PayloadError(`Seed must be an integer from 0 to ${seedMax}.`);
  }
  return seed;
}

function normalizeNegativePrompt(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_PROMPT_CHARS) {
    throw new PayloadError(
      `Negative prompt must be ${MAX_PROMPT_CHARS.toLocaleString()} characters or fewer.`,
    );
  }
  return trimmed;
}

function normalizeOutputFormat(
  value: string | undefined,
  allowed: OutputFormat[],
): OutputFormat {
  const format = (value ?? "png").toLowerCase();
  if (!isOutputFormat(format)) {
    throw new PayloadError("Output format must be png, jpeg, or webp.");
  }
  if (!allowed.includes(format)) {
    throw new PayloadError(
      `This model supports ${allowed.join(", ")} output. Choose one of those formats.`,
    );
  }
  return format;
}

export function buildImageToImageRequest(
  input: ImageToImageInput,
): BuiltInvokeRequest {
  if (!isModelId(input.modelId)) {
    throw new PayloadError(
      "Choose Stable Diffusion 3.5 Large or Stable Image Ultra.",
    );
  }

  const spec = MODELS[input.modelId];
  const prompt = requirePrompt(input.prompt);
  const image = requireImage(input.imageBase64);
  const strength = normalizeStrength(input.strength);
  const outputFormat = normalizeOutputFormat(
    input.outputFormat,
    spec.outputFormats,
  );
  const negativePrompt = normalizeNegativePrompt(input.negativePrompt);
  const seed = normalizeSeed(input.seed, spec.seedMax);

  const body: Record<string, string | number> = {
    prompt,
    image,
    strength,
    output_format: outputFormat,
  };

  if (spec.supportsMode) {
    body.mode = "image-to-image";
  }
  if (negativePrompt) {
    body.negative_prompt = negativePrompt;
  }
  if (seed !== undefined) {
    body.seed = seed;
  }

  return { modelId: spec.id, body };
}
