const test = require("node:test");
const assert = require("node:assert/strict");
const { simulate, parseSizes, freeOf } = require("../nextfit.js");

const BLOCKS = [100, 500, 200, 300, 600];
const PROCS = [212, 417, 112, 426];
const last = (steps) => steps[steps.length - 1];
const placements = (steps) => last(steps).results.map((r) => (r.block === null ? null : r.block + 1));

test("dynamic partitions: hole shrinks and pointer stays on it", () => {
  const steps = simulate(BLOCKS, PROCS, "dynamic");
  assert.deepEqual(placements(steps), [2, 5, 5, null]);
  assert.deepEqual(last(steps).blocks.map(freeOf), [100, 288, 200, 300, 71]);
  assert.equal(last(steps).pointer, 4);
  assert.deepEqual(last(steps).results.map((r) => r.checks), [2, 4, 1, 5]);
  assert.equal(last(steps).comparisons, 12);
});

test("fixed partitions: one process per block, pointer moves past it", () => {
  const steps = simulate(BLOCKS, PROCS, "fixed");
  assert.deepEqual(placements(steps), [2, 5, 3, null]);
  assert.deepEqual(last(steps).results.map((r) => r.checks), [2, 3, 3, 5]);
});

test("search wraps from the last block to the first", () => {
  const steps = simulate([200, 500], [450, 150], "dynamic");
  assert.ok(steps.some((s) => s.type === "wrap"));
  assert.deepEqual(placements(steps), [2, 1]);
});

test("next fit resumes where it stopped instead of restarting", () => {
  assert.deepEqual(placements(simulate([200, 500], [300, 150], "dynamic")), [2, 2]);
});

test("a process that fits nowhere checks each block exactly once", () => {
  const steps = simulate([10, 20, 30], [99], "dynamic");
  assert.equal(steps.filter((s) => s.type === "reject").length, 3);
  assert.equal(last(steps).results[0].status, "failed");
  assert.equal(last(steps).pointer, 0);
});

test("snapshots are not mutated by later steps", () => {
  const steps = simulate(BLOCKS, PROCS, "dynamic");
  assert.ok(steps[0].blocks.every((b) => b.used.length === 0));
  assert.ok(steps[0].results.every((r) => r.status === "waiting"));
});

test("input parsing rejects bad values", () => {
  assert.deepEqual(parseSizes("100, 200 300", "Blocks", 2, 10), [100, 200, 300]);
  for (const bad of ["", "100", "100,-5", "100,1.5", "100,abc", "100,10000"]) {
    assert.throws(() => parseSizes(bad, "Blocks", 2, 10), Error, bad);
  }
});
