import { NextResponse } from "next/server";
import { invokeImageToImage, BedrockCallError } from "@/lib/bedrock";
import {
  MISSING_CREDENTIALS_MESSAGE,
  readAwsRuntimeConfig,
} from "@/lib/credentials";
import { prepareSourceImage } from "@/lib/image";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_CONTROL_STRENGTH,
  DEFAULT_FIDELITY,
  DEFAULT_MODEL_ID,
  isModelId,
  mimeForFormat,
  type OutputFormat,
} from "@/lib/models";
import { buildImageToImageRequest, PayloadError } from "@/lib/payload";
import { clientKey, consumeRateLimit } from "@/lib/rate-limit";
import { ResponseParseError } from "@/lib/response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

function readString(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export async function POST(request: Request) {
  if (process.env.ENABLE_BEDROCK_EDITS !== "true") {
    return jsonError("The legacy Bedrock editor is disabled. Use Masked Edit instead.", 503);
  }
  const limit = consumeRateLimit(clientKey(request));
  if (!limit.allowed) {
    return jsonError(
      `Too many generation requests. Try again in ${limit.retryAfterSec} seconds.`,
      429,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Send the source image and prompt as form data.", 400);
  }

  const prompt = readString(form, "prompt");
  const modelId = readString(form, "modelId") || DEFAULT_MODEL_ID;
  const outputFormat = (readString(form, "outputFormat") || "png") as OutputFormat;
  const negativePrompt = readString(form, "negativePrompt");
  const searchPrompt = readString(form, "searchPrompt");
  const controlStrengthRaw = readString(form, "controlStrength");
  const fidelityRaw = readString(form, "fidelity");
  const aspectRatio = readString(form, "aspectRatio") || DEFAULT_ASPECT_RATIO;
  const seedRaw = readString(form, "seed").trim();
  const image = form.get("image");

  if (!isModelId(modelId)) {
    return jsonError(
      "Choose Stable Image Search and Replace, Control Structure, or Style Guide.",
      400,
    );
  }
  if (!(image instanceof File)) {
    return jsonError("Attach a PNG, JPEG, or WebP source image.", 400);
  }

  const controlStrength =
    controlStrengthRaw === ""
      ? DEFAULT_CONTROL_STRENGTH
      : Number(controlStrengthRaw);
  const fidelity = fidelityRaw === "" ? DEFAULT_FIDELITY : Number(fidelityRaw);
  let seed: number | null = null;
  if (seedRaw) {
    if (!/^\d+$/.test(seedRaw)) {
      return jsonError("Seed must be a whole number.", 400);
    }
    seed = Number(seedRaw);
  }

  try {
    const bytes = Buffer.from(await image.arrayBuffer());
    const prepared = await prepareSourceImage(bytes, image.type || undefined);
    const built = buildImageToImageRequest({
      modelId,
      prompt,
      imageBase64: prepared.base64,
      controlStrength,
      fidelity,
      aspectRatio,
      searchPrompt,
      negativePrompt,
      seed,
      outputFormat,
    });

    const config = readAwsRuntimeConfig();
    if (!config.configured) {
      return jsonError(MISSING_CREDENTIALS_MESSAGE, 503, {
        credentialsConfigured: false,
        region: config.region,
        modelId,
      });
    }

    const result = await invokeImageToImage(built);
    return NextResponse.json({
      imageBase64: result.imageBase64,
      mimeType: mimeForFormat(
        (built.body.output_format as OutputFormat) || "png",
      ),
      seed: result.seed,
      modelId: built.modelId,
      outputFormat: built.body.output_format,
      source: {
        width: prepared.width,
        height: prepared.height,
        resized: prepared.resized,
      },
    });
  } catch (error) {
    if (error instanceof PayloadError) {
      return jsonError(error.message, error.status);
    }
    if (error instanceof BedrockCallError) {
      return jsonError(error.message, error.status, {
        region: error.region,
        modelId: error.modelId ?? modelId,
      });
    }
    if (error instanceof ResponseParseError) {
      return jsonError(error.message, error.status, {
        region: readAwsRuntimeConfig().region,
        modelId,
      });
    }
    return jsonError("Could not generate an image from that request.", 500, {
      region: readAwsRuntimeConfig().region,
      modelId,
    });
  }
}
