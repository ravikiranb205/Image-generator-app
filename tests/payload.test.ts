import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SD35_LARGE_MODEL_ID,
  STABLE_IMAGE_ULTRA_MODEL_ID,
} from "../lib/models";
import { buildImageToImageRequest, PayloadError } from "../lib/payload";

const IMAGE = "aGVsbG8=";

describe("buildImageToImageRequest", () => {
  it("builds the SD 3.5 Large image-to-image payload", () => {
    const built = buildImageToImageRequest({
      modelId: SD35_LARGE_MODEL_ID,
      prompt: "  watercolor portrait  ",
      imageBase64: IMAGE,
      strength: 0.65,
      negativePrompt: " blurry ",
      seed: 42,
      outputFormat: "webp",
    });

    assert.equal(built.modelId, SD35_LARGE_MODEL_ID);
    assert.deepEqual(built.body, {
      prompt: "watercolor portrait",
      image: IMAGE,
      strength: 0.65,
      output_format: "webp",
      mode: "image-to-image",
      negative_prompt: "blurry",
      seed: 42,
    });
  });

  it("builds the Stable Image Ultra payload without mode", () => {
    const built = buildImageToImageRequest({
      modelId: STABLE_IMAGE_ULTRA_MODEL_ID,
      prompt: "studio product photo",
      imageBase64: IMAGE,
      strength: 0.4,
      outputFormat: "jpeg",
    });

    assert.equal(built.modelId, STABLE_IMAGE_ULTRA_MODEL_ID);
    assert.deepEqual(built.body, {
      prompt: "studio product photo",
      image: IMAGE,
      strength: 0.4,
      output_format: "jpeg",
    });
    assert.equal("mode" in built.body, false);
  });

  it("defaults strength to 0.65 and output format to png", () => {
    const built = buildImageToImageRequest({
      modelId: SD35_LARGE_MODEL_ID,
      prompt: "oil painting",
      imageBase64: IMAGE,
    });
    assert.equal(built.body.strength, 0.65);
    assert.equal(built.body.output_format, "png");
    assert.equal(built.body.mode, "image-to-image");
  });

  it("rejects webp output for Stable Image Ultra", () => {
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: STABLE_IMAGE_ULTRA_MODEL_ID,
          prompt: "poster",
          imageBase64: IMAGE,
          outputFormat: "webp",
        }),
      (error: unknown) =>
        error instanceof PayloadError &&
        /png, jpeg/.test((error as Error).message),
    );
  });

  it("rejects an empty prompt, bad strength, and unknown models", () => {
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: SD35_LARGE_MODEL_ID,
          prompt: "   ",
          imageBase64: IMAGE,
        }),
      PayloadError,
    );
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: SD35_LARGE_MODEL_ID,
          prompt: "ok",
          imageBase64: IMAGE,
          strength: 1.4,
        }),
      PayloadError,
    );
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: "stability.sd3-large-v1:0",
          prompt: "ok",
          imageBase64: IMAGE,
        }),
      PayloadError,
    );
  });

  it("rejects seeds outside the model range", () => {
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: SD35_LARGE_MODEL_ID,
          prompt: "ok",
          imageBase64: IMAGE,
          seed: 4_294_967_295,
        }),
      PayloadError,
    );

    const ultra = buildImageToImageRequest({
      modelId: STABLE_IMAGE_ULTRA_MODEL_ID,
      prompt: "ok",
      imageBase64: IMAGE,
      seed: 4_294_967_295,
    });
    assert.equal(ultra.body.seed, 4_294_967_295);
  });
});
