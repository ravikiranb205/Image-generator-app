import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_CONTROL_STRENGTH,
  DEFAULT_FIDELITY,
  MAX_PROMPT_CHARS,
  MODELS,
  isAspectRatio,
  isModelId,
  isOutputFormat,
  type AspectRatio,
  type ModelId,
  type OutputFormat,
} from "./models";

export type ImageToImageInput = {
  modelId: string;
  prompt: string;
  imageBase64: string;
  controlStrength?: number;
  fidelity?: number;
  aspectRatio?: string;
  searchPrompt?: string;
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

function requirePrompt(prompt: string, searchReplace: boolean): string {
  const trimmed = prompt.trim();
  if (!trimmed) {
    throw new PayloadError(
      searchReplace
        ? "Enter what to replace the selected element with."
        : "Enter a prompt describing the transformation.",
    );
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

function normalizeUnitInterval(
  value: number | undefined,
  fallback: number,
  label: string,
): number {
  const next = value ?? fallback;
  if (!Number.isFinite(next) || next < 0 || next > 1) {
    throw new PayloadError(`${label} must be a number between 0.0 and 1.0.`);
  }
  return Math.round(next * 1000) / 1000;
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

function normalizeAspectRatio(value: string | undefined): AspectRatio {
  const ratio = (value ?? DEFAULT_ASPECT_RATIO).trim();
  if (!isAspectRatio(ratio)) {
    throw new PayloadError(
      "Aspect ratio must be one of 1:1, 16:9, 9:16, 3:2, 2:3, 4:5, 5:4, 21:9, or 9:21.",
    );
  }
  return ratio;
}

export function buildImageToImageRequest(
  input: ImageToImageInput,
): BuiltInvokeRequest {
  if (!isModelId(input.modelId)) {
    throw new PayloadError(
      "Choose Stable Image Search and Replace, Control Structure, or Style Guide.",
    );
  }

  const spec = MODELS[input.modelId];
  const prompt = requirePrompt(input.prompt, spec.kind === "search-replace");
  const image = requireImage(input.imageBase64);
  const outputFormat = normalizeOutputFormat(
    input.outputFormat,
    spec.outputFormats,
  );
  const negativePrompt = normalizeNegativePrompt(input.negativePrompt);
  const seed = normalizeSeed(input.seed, spec.seedMax);

  const body: Record<string, string | number> = {
    prompt,
    image,
    output_format: outputFormat,
  };

  if (spec.kind === "search-replace") {
    const searchPrompt = input.searchPrompt?.trim() ?? "";
    if (!searchPrompt) {
      throw new PayloadError("Enter what to replace in the source image.");
    }
    if (searchPrompt.length > MAX_PROMPT_CHARS) {
      throw new PayloadError(
        `What to replace must be ${MAX_PROMPT_CHARS.toLocaleString()} characters or fewer.`,
      );
    }
    body.search_prompt = searchPrompt;
  } else if (spec.kind === "control-structure") {
    body.control_strength = normalizeUnitInterval(
      input.controlStrength,
      DEFAULT_CONTROL_STRENGTH,
      "Control strength",
    );
  } else {
    body.fidelity = normalizeUnitInterval(
      input.fidelity,
      DEFAULT_FIDELITY,
      "Style fidelity",
    );
    body.aspect_ratio = normalizeAspectRatio(input.aspectRatio);
  }

  if (negativePrompt) {
    body.negative_prompt = negativePrompt;
  }
  if (seed !== undefined) {
    body.seed = seed;
  }

  return { modelId: spec.id, body };
}
