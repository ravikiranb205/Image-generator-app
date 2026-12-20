import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BedrockCallError } from "../lib/bedrock";

describe("BedrockCallError", () => {
  it("keeps region and model id for API responses", () => {
    const error = new BedrockCallError(
      "Amazon Bedrock rejected the model identifier. Use the US inference profile IDs from us-west-2. Region: us-east-1. Model: us.stability.stable-image-control-structure-v1:0.",
      400,
      {
        region: "us-east-1",
        modelId: "us.stability.stable-image-control-structure-v1:0",
      },
    );

    assert.equal(error.region, "us-east-1");
    assert.equal(error.modelId, "us.stability.stable-image-control-structure-v1:0");
    assert.match(error.message, /us-east-1/);
    assert.match(error.message, /us\.stability\.stable-image-control-structure-v1:0/);
  });
});
