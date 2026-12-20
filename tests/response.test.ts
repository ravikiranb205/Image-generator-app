import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decodeInvokeBody,
  parseInvokeResponse,
  ResponseParseError,
} from "../lib/response";

describe("parseInvokeResponse", () => {
  it("reads a successful Stability response", () => {
    const parsed = parseInvokeResponse({
      seeds: [2130420379],
      finish_reasons: [null],
      images: ["abc123"],
    });
    assert.deepEqual(parsed, {
      imageBase64: "abc123",
      seed: 2130420379,
      finishReason: null,
    });
  });

  it("accepts string seeds from Bedrock", () => {
    const parsed = parseInvokeResponse({
      seeds: ["99"],
      finish_reasons: [null],
      images: ["img"],
    });
    assert.equal(parsed.seed, 99);
  });

  it("surfaces content filter finish reasons", () => {
    assert.throws(
      () =>
        parseInvokeResponse({
          finish_reasons: ["Filter reason: prompt"],
        }),
      (error: unknown) =>
        error instanceof ResponseParseError &&
        /Filter reason: prompt/.test((error as Error).message),
    );
  });

  it("rejects a response with no image", () => {
    assert.throws(
      () => parseInvokeResponse({ seeds: [1], finish_reasons: [null], images: [] }),
      ResponseParseError,
    );
  });

  it("decodes a JSON invoke body", () => {
    const payload = decodeInvokeBody(
      JSON.stringify({ images: ["zz"], finish_reasons: [null], seeds: [7] }),
    );
    assert.equal(parseInvokeResponse(payload).imageBase64, "zz");
  });
});
