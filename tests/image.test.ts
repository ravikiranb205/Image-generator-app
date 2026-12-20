import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fitSourceDimensions } from "../lib/image";
import { MAX_IMAGE_PIXELS } from "../lib/models";

describe("fitSourceDimensions", () => {
  it("keeps a valid image unchanged", () => {
    assert.deepEqual(fitSourceDimensions(1024, 768), {
      width: 1024,
      height: 768,
    });
  });

  it("crops an overly wide image to the 2.5:1 limit", () => {
    const fitted = fitSourceDimensions(3000, 800);
    assert.ok(fitted.width / fitted.height <= 2.5 + 0.01);
    assert.ok(fitted.width * fitted.height <= MAX_IMAGE_PIXELS);
  });

  it("scales down images above the pixel cap", () => {
    const fitted = fitSourceDimensions(4000, 3000);
    assert.ok(fitted.width * fitted.height <= MAX_IMAGE_PIXELS);
    assert.ok(fitted.width >= 64 && fitted.height >= 64);
  });
});
