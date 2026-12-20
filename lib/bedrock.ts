import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { readAwsRuntimeConfig } from "./credentials";
import { decodeInvokeBody, parseInvokeResponse, type ParsedGeneration } from "./response";
import type { BuiltInvokeRequest } from "./payload";

export class BedrockCallError extends Error {
  status: number;
  region?: string;
  modelId?: string;
  constructor(
    message: string,
    status = 502,
    details?: { region?: string; modelId?: string },
  ) {
    super(message);
    this.name = "BedrockCallError";
    this.status = status;
    this.region = details?.region;
    this.modelId = details?.modelId;
  }
}

function withCallContext(
  message: string,
  region: string,
  modelId: string,
): string {
  return `${message} Region: ${region}. Model: ${modelId}.`;
}

function safeAwsMessage(error: unknown): { message: string; status: number } {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name?: string }).name)
      : "";
  const raw =
    error instanceof Error ? error.message : "Amazon Bedrock request failed.";

  if (name === "AccessDeniedException" || /not authorized|access denied/i.test(raw)) {
    return {
      status: 403,
      message:
        "Amazon Bedrock denied this request. Confirm the IAM user can call bedrock:InvokeModel on Stability models in us-west-2, and that the models are enabled for the account.",
    };
  }
  if (name === "ResourceNotFoundException" || /could not find model/i.test(raw)) {
    return {
      status: 404,
      message:
        "The selected Stability model is not available from this region. Use us-west-2 and the US inference profile IDs, and enable the models in Amazon Bedrock.",
    };
  }
  if (name === "ValidationException") {
    const invalidModel = /model identifier is invalid/i.test(raw);
    return {
      status: 400,
      message: invalidModel
        ? "Amazon Bedrock rejected the model identifier. Use the US inference profile IDs from us-west-2."
        : `Amazon Bedrock rejected the request: ${raw}`,
    };
  }
  if (name === "ThrottlingException" || /throttl/i.test(raw)) {
    return {
      status: 429,
      message: "Amazon Bedrock is throttling requests. Wait a moment and try again.",
    };
  }
  if (/credential|security token|UnrecognizedClient/i.test(raw + name)) {
    return {
      status: 401,
      message:
        "AWS rejected the configured credentials. Check BEDROCK_ACCESS_KEY_ID, BEDROCK_SECRET_ACCESS_KEY, and BEDROCK_SESSION_TOKEN, or the matching AWS_* variables.",
    };
  }
  return {
    status: 502,
    message: "Amazon Bedrock could not generate an image. Try again in a moment.",
  };
}

export async function invokeImageToImage(
  request: BuiltInvokeRequest,
): Promise<ParsedGeneration> {
  const config = readAwsRuntimeConfig();
  if (!config.configured || !config.accessKeyId || !config.secretAccessKey) {
    throw new BedrockCallError("AWS credentials are not configured.", 503, {
      region: config.region,
      modelId: request.modelId,
    });
  }

  const client = new BedrockRuntimeClient({
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      sessionToken: config.sessionToken,
    },
  });

  try {
    const response = await client.send(
      new InvokeModelCommand({
        modelId: request.modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(request.body),
      }),
    );
    if (!response.body) {
      throw new BedrockCallError(
        withCallContext(
          "Amazon Bedrock returned an empty response.",
          config.region,
          request.modelId,
        ),
        502,
        { region: config.region, modelId: request.modelId },
      );
    }
    return parseInvokeResponse(decodeInvokeBody(response.body));
  } catch (error) {
    if (error instanceof BedrockCallError) throw error;
    if (error && typeof error === "object" && "name" in error && (error as { name: string }).name === "ResponseParseError") {
      throw error;
    }
    const mapped = safeAwsMessage(error);
    throw new BedrockCallError(
      withCallContext(mapped.message, config.region, request.modelId),
      mapped.status,
      { region: config.region, modelId: request.modelId },
    );
  }
}
