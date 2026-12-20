import { DEFAULT_REGION } from "./models";

export type CredentialSource = "bedrock" | "aws" | "none";

export type AwsRuntimeConfig = {
  configured: boolean;
  source: CredentialSource;
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
};

function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

export function readAwsRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): AwsRuntimeConfig {
  const bedrockAccessKeyId = firstNonEmpty(env.BEDROCK_ACCESS_KEY_ID);
  const bedrockSecretAccessKey = firstNonEmpty(env.BEDROCK_SECRET_ACCESS_KEY);

  // Hosted runtimes reserve AWS_* and may inject their own AWS_REGION or
  // AWS_SESSION_TOKEN. When BEDROCK_* keys are present, use that set alone.
  if (bedrockAccessKeyId && bedrockSecretAccessKey) {
    return {
      configured: true,
      source: "bedrock",
      region: firstNonEmpty(env.BEDROCK_REGION) ?? DEFAULT_REGION,
      accessKeyId: bedrockAccessKeyId,
      secretAccessKey: bedrockSecretAccessKey,
      sessionToken: firstNonEmpty(env.BEDROCK_SESSION_TOKEN),
    };
  }

  const awsAccessKeyId = firstNonEmpty(env.AWS_ACCESS_KEY_ID);
  const awsSecretAccessKey = firstNonEmpty(env.AWS_SECRET_ACCESS_KEY);
  if (awsAccessKeyId && awsSecretAccessKey) {
    return {
      configured: true,
      source: "aws",
      region: firstNonEmpty(env.AWS_REGION) ?? DEFAULT_REGION,
      accessKeyId: awsAccessKeyId,
      secretAccessKey: awsSecretAccessKey,
      sessionToken: firstNonEmpty(env.AWS_SESSION_TOKEN),
    };
  }

  return {
    configured: false,
    source: "none",
    region: firstNonEmpty(env.BEDROCK_REGION) ?? DEFAULT_REGION,
  };
}

export function publicHealthStatus(
  env: Record<string, string | undefined> = process.env,
) {
  const config = readAwsRuntimeConfig(env);
  return {
    ok: true,
    credentialsConfigured: config.configured,
    region: config.region,
  };
}

export const MISSING_CREDENTIALS_MESSAGE =
  "AWS credentials are not configured. Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY, and set AWS_REGION=us-west-2. On the hosted app, set BEDROCK_ACCESS_KEY_ID, BEDROCK_SECRET_ACCESS_KEY, and BEDROCK_REGION=us-west-2. Optional: AWS_SESSION_TOKEN or BEDROCK_SESSION_TOKEN.";
