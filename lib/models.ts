export const SEARCH_REPLACE_MODEL_ID =
  "us.stability.stable-image-search-replace-v1:0";
export const CONTROL_STRUCTURE_MODEL_ID =
  "us.stability.stable-image-control-structure-v1:0";
export const STYLE_GUIDE_MODEL_ID = "us.stability.stable-image-style-guide-v1:0";

export const DEFAULT_MODEL_ID = SEARCH_REPLACE_MODEL_ID;
export const DEFAULT_CONTROL_STRENGTH = 0.7;
export const DEFAULT_FIDELITY = 0.5;
export const DEFAULT_ASPECT_RATIO = "1:1";
export const DEFAULT_REGION = "us-west-2";
export const MAX_PROMPT_CHARS = 10_000;
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MIN_IMAGE_SIDE = 64;
export const MAX_IMAGE_PIXELS = 9_437_184;
export const MIN_ASPECT_RATIO = 1 / 2.5;
export const MAX_ASPECT_RATIO = 2.5;
export const SEED_MAX = 4_294_967_294;

export const ASPECT_RATIOS = [
  "1:1",
  "16:9",
  "9:16",
  "3:2",
  "2:3",
  "4:5",
  "5:4",
  "21:9",
  "9:21",
] as const;

export type ModelId =
  | typeof SEARCH_REPLACE_MODEL_ID
  | typeof CONTROL_STRUCTURE_MODEL_ID
  | typeof STYLE_GUIDE_MODEL_ID;

export type OutputFormat = "png" | "jpeg" | "webp";
export type AspectRatio = (typeof ASPECT_RATIOS)[number];
export type ModelKind = "search-replace" | "control-structure" | "style-guide";

export type ModelSpec = {
  id: ModelId;
  kind: ModelKind;
  label: string;
  description: string;
  outputFormats: OutputFormat[];
  seedMax: number;
};

export const MODELS: Record<ModelId, ModelSpec> = {
  [SEARCH_REPLACE_MODEL_ID]: {
    id: SEARCH_REPLACE_MODEL_ID,
    kind: "search-replace",
    label: "Stable Image Search and Replace",
    description:
      "Preserves original face, body, and background — automatically masks and replaces only the element you name (like clothing).",
    outputFormats: ["png", "jpeg", "webp"],
    seedMax: SEED_MAX,
  },
  [CONTROL_STRUCTURE_MODEL_ID]: {
    id: CONTROL_STRUCTURE_MODEL_ID,
    kind: "control-structure",
    label: "Stable Image Control Structure",
    description:
      "Keeps the structure/layout of your uploaded image while generating a new image from your prompt.",
    outputFormats: ["png", "jpeg", "webp"],
    seedMax: SEED_MAX,
  },
  [STYLE_GUIDE_MODEL_ID]: {
    id: STYLE_GUIDE_MODEL_ID,
    kind: "style-guide",
    label: "Stable Image Style Guide",
    description:
      "Extracts the visual style from your uploaded image and applies it to a new image from your prompt.",
    outputFormats: ["png", "jpeg", "webp"],
    seedMax: SEED_MAX,
  },
};

export const MODEL_LIST = Object.values(MODELS);

export function isModelId(value: string): value is ModelId {
  return (
    value === SEARCH_REPLACE_MODEL_ID ||
    value === CONTROL_STRUCTURE_MODEL_ID ||
    value === STYLE_GUIDE_MODEL_ID
  );
}

export function isOutputFormat(value: string): value is OutputFormat {
  return value === "png" || value === "jpeg" || value === "webp";
}

export function isAspectRatio(value: string): value is AspectRatio {
  return (ASPECT_RATIOS as readonly string[]).includes(value);
}

export function mimeForFormat(format: OutputFormat): string {
  if (format === "jpeg") return "image/jpeg";
  if (format === "webp") return "image/webp";
  return "image/png";
}
