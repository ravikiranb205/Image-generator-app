import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CONTROL_STRUCTURE_MODEL_ID,
  SEARCH_REPLACE_MODEL_ID,
  STYLE_GUIDE_MODEL_ID,
} from "../lib/models";
import { buildImageToImageRequest, PayloadError } from "../lib/payload";

const IMAGE = "aGVsbG8=";

describe("buildImageToImageRequest", () => {
  it("builds the Search and Replace payload without unsupported keys", () => {
    const built = buildImageToImageRequest({
      modelId: SEARCH_REPLACE_MODEL_ID,
      prompt: "  a navy wool coat  ",
      imageBase64: IMAGE,
      searchPrompt: " clothing, outfit ",
      negativePrompt: " blurry ",
      seed: 42,
      outputFormat: "png",
      controlStrength: 0.7,
      fidelity: 0.5,
      aspectRatio: "16:9",
    });

    assert.equal(built.modelId, SEARCH_REPLACE_MODEL_ID);
    assert.deepEqual(built.body, {
      prompt: "a navy wool coat",
      image: IMAGE,
      output_format: "png",
      search_prompt: "clothing, outfit",
      negative_prompt: "blurry",
      seed: 42,
    });
    assert.equal("control_strength" in built.body, false);
    assert.equal("fidelity" in built.body, false);
    assert.equal("aspect_ratio" in built.body, false);
    assert.equal("mode" in built.body, false);
    assert.equal("strength" in built.body, false);
  });

  it("requires search_prompt for Search and Replace", () => {
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: SEARCH_REPLACE_MODEL_ID,
          prompt: "a navy coat",
          imageBase64: IMAGE,
          searchPrompt: "  ",
        }),
      PayloadError,
    );
  });

  it("builds the Control Structure payload without mode or strength", () => {
    const built = buildImageToImageRequest({
      modelId: CONTROL_STRUCTURE_MODEL_ID,
      prompt: "  watercolor portrait  ",
      imageBase64: IMAGE,
      controlStrength: 0.7,
      negativePrompt: " blurry ",
      seed: 42,
      outputFormat: "webp",
    });

    assert.equal(built.modelId, CONTROL_STRUCTURE_MODEL_ID);
    assert.deepEqual(built.body, {
      prompt: "watercolor portrait",
      image: IMAGE,
      output_format: "webp",
      control_strength: 0.7,
      negative_prompt: "blurry",
      seed: 42,
    });
    assert.equal("mode" in built.body, false);
    assert.equal("strength" in built.body, false);
    assert.equal("fidelity" in built.body, false);
  });

  it("builds the Style Guide payload with fidelity and aspect ratio", () => {
    const built = buildImageToImageRequest({
      modelId: STYLE_GUIDE_MODEL_ID,
      prompt: "modern metropolis",
      imageBase64: IMAGE,
      fidelity: 0.5,
      aspectRatio: "16:9",
      outputFormat: "jpeg",
    });

    assert.equal(built.modelId, STYLE_GUIDE_MODEL_ID);
    assert.deepEqual(built.body, {
      prompt: "modern metropolis",
      image: IMAGE,
      output_format: "jpeg",
      fidelity: 0.5,
      aspect_ratio: "16:9",
    });
    assert.equal("mode" in built.body, false);
    assert.equal("strength" in built.body, false);
    assert.equal("control_strength" in built.body, false);
  });

  it("defaults Control Structure strength to 0.7 and Style Guide fidelity to 0.5", () => {
    const structure = buildImageToImageRequest({
      modelId: CONTROL_STRUCTURE_MODEL_ID,
      prompt: "oil painting",
      imageBase64: IMAGE,
    });
    assert.equal(structure.body.control_strength, 0.7);
    assert.equal(structure.body.output_format, "png");

    const style = buildImageToImageRequest({
      modelId: STYLE_GUIDE_MODEL_ID,
      prompt: "oil painting",
      imageBase64: IMAGE,
    });
    assert.equal(style.body.fidelity, 0.5);
    assert.equal(style.body.aspect_ratio, "1:1");
  });

  it("rejects an empty prompt, bad sliders, and unknown models", () => {
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: CONTROL_STRUCTURE_MODEL_ID,
          prompt: "   ",
          imageBase64: IMAGE,
        }),
      PayloadError,
    );
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: CONTROL_STRUCTURE_MODEL_ID,
          prompt: "ok",
          imageBase64: IMAGE,
          controlStrength: 1.4,
        }),
      PayloadError,
    );
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: STYLE_GUIDE_MODEL_ID,
          prompt: "ok",
          imageBase64: IMAGE,
          aspectRatio: "7:3",
        }),
      PayloadError,
    );
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: "stability.sd3-5-large-v1:0",
          prompt: "ok",
          imageBase64: IMAGE,
        }),
      PayloadError,
    );
  });

  it("rejects seeds outside the documented range", () => {
    assert.throws(
      () =>
        buildImageToImageRequest({
          modelId: CONTROL_STRUCTURE_MODEL_ID,
          prompt: "ok",
          imageBase64: IMAGE,
          seed: 4_294_967_295,
        }),
      PayloadError,
    );
  });
});
