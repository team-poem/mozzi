import assert from "node:assert/strict";
import { cropRect, masksIn } from "./crop.ts";

assert.deepEqual(cropRect({ x: 10, y: 20 }, { x: 110, y: 70 }, 1, 1920, 1080), { x: 10, y: 20, w: 100, h: 50 });
assert.deepEqual(
  cropRect({ x: 110, y: 70 }, { x: 10, y: 20 }, 2, 2880, 1800),
  { x: 20, y: 40, w: 200, h: 100 },
  "reverse drag on a 2x display maps to image pixels",
);
assert.deepEqual(cropRect({ x: 0, y: 0 }, { x: 100, y: 100 }, 1.25, 2400, 1350), { x: 0, y: 0, w: 125, h: 125 }, "125% DPI");
assert.deepEqual(cropRect({ x: -5, y: 1000 }, { x: 50, y: 1200 }, 1, 1920, 1080), { x: 0, y: 1000, w: 50, h: 80 }, "clamped to image");
assert.equal(cropRect({ x: 10, y: 10 }, { x: 17, y: 300 }, 2, 2880, 1800), null, "7px wide drag cancels");
assert.equal(cropRect({ x: 10, y: 10 }, { x: 10, y: 10 }, 1, 100, 100), null, "click cancels");
const crop = { x: 100, y: 100, w: 200, h: 100 };
assert.deepEqual(masksIn([{ x: 120, y: 110, w: 30, h: 20 }], crop), [{ x: 20, y: 10, w: 30, h: 20 }], "erased box moves with the crop");
assert.deepEqual(masksIn([{ x: 50, y: 150, w: 100, h: 100 }], crop), [{ x: 0, y: 50, w: 50, h: 50 }], "box hanging off the crop is clipped");
assert.deepEqual(masksIn([{ x: 0, y: 0, w: 50, h: 50 }, { x: 300, y: 100, w: 10, h: 10 }], crop), [], "boxes outside the crop are dropped");
console.log("crop ok");
