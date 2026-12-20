import { DEFAULT_REGION } from "./models";

export type AwsRuntimeConfig = {
  configured: boolean;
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
  const accessKeyId = firstNonEmpty(
    env.AWS_ACCESS_KEY_ID,
    env.BEDROCK_ACCESS_KEY_ID,
  );
  const secretAccessKey = firstNonEmpty(
    env.AWS_SECRET_ACCESS_KEY,
    env.BEDROCK_SECRET_ACCESS_KEY,
  );
  const sessionToken = firstNonEmpty(
    env.AWS_SESSION_TOKEN,
    env.BEDROCK_SESSION_TOKEN,
  );
  const region =
    firstNonEmpty(env.AWS_REGION, env.BEDROCK_REGION) ?? DEFAULT_REGION;

  return {
    configured: Boolean(accessKeyId && secretAccessKey),
    region,
    accessKeyId,
    secretAccessKey,
    sessionToken,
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
