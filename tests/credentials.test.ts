import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MISSING_CREDENTIALS_MESSAGE,
  publicHealthStatus,
  readAwsRuntimeConfig,
} from "../lib/credentials";

describe("AWS credential handling", () => {
  it("reports credentials as missing without exposing values", () => {
    const health = publicHealthStatus({});
    assert.deepEqual(health, {
      ok: true,
      credentialsConfigured: false,
      region: "us-west-2",
    });
    assert.equal("accessKeyId" in health, false);
  });

  it("reads standard AWS environment variables and defaults the region", () => {
    const config = readAwsRuntimeConfig({
      AWS_ACCESS_KEY_ID: "AKIATEST",
      AWS_SECRET_ACCESS_KEY: "secret",
    });
    assert.equal(config.configured, true);
    assert.equal(config.region, "us-west-2");
  });

  it("mentions both AWS and hosted Bedrock variable names in the setup error", () => {
    for (const name of [
      "AWS_ACCESS_KEY_ID",
      "AWS_SECRET_ACCESS_KEY",
      "AWS_REGION",
      "BEDROCK_ACCESS_KEY_ID",
      "BEDROCK_SECRET_ACCESS_KEY",
      "BEDROCK_REGION",
    ]) {
      assert.match(MISSING_CREDENTIALS_MESSAGE, new RegExp(name));
    }
  });

  it("accepts hosted alias variables when AWS_* names are unset", () => {
    const health = publicHealthStatus({
      BEDROCK_ACCESS_KEY_ID: "AKIATEST",
      BEDROCK_SECRET_ACCESS_KEY: "secret",
      BEDROCK_REGION: "us-west-2",
    });
    assert.equal(health.credentialsConfigured, true);
    assert.equal(health.region, "us-west-2");
  });
});
