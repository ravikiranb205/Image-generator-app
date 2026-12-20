export type ParsedGeneration = {
  imageBase64: string;
  seed: number | null;
  finishReason: string | null;
};

export class ResponseParseError extends Error {
  status = 502;
  constructor(message: string) {
    super(message);
    this.name = "ResponseParseError";
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function firstString(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value;
  return null;
}

function firstNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

export function parseInvokeResponse(payload: unknown): ParsedGeneration {
  const body = asRecord(payload);
  if (!body) {
    throw new ResponseParseError("Bedrock returned an unexpected response.");
  }

  const finishReasons = Array.isArray(body.finish_reasons)
    ? body.finish_reasons
    : [];
  const finishReason =
    finishReasons.length > 0 && finishReasons[0] != null
      ? String(finishReasons[0])
      : null;

  if (finishReason) {
    throw new ResponseParseError(
      `The model filtered this request (${finishReason}). Try a different prompt or source image.`,
    );
  }

  const images = Array.isArray(body.images) ? body.images : [];
  const imageBase64 = firstString(images[0]);
  if (!imageBase64) {
    throw new ResponseParseError(
      "Bedrock did not return an image. Check model access in us-west-2 and try again.",
    );
  }

  const seeds = Array.isArray(body.seeds) ? body.seeds : [];
  const seed = firstNumber(seeds[0]);

  return {
    imageBase64,
    seed,
    finishReason,
  };
}

export function decodeInvokeBody(bytes: Uint8Array | string): unknown {
  const text =
    typeof bytes === "string" ? bytes : new TextDecoder().decode(bytes);
  try {
    return JSON.parse(text);
  } catch {
    throw new ResponseParseError("Bedrock returned a response that was not JSON.");
  }
}
