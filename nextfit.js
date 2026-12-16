/* Next Fit allocator: a pure function that turns (blocks, processes, mode)
 * into an ordered list of snapshots. The UI only plays these back.
 *
 *  mode "dynamic": the chosen hole shrinks; the next search starts at that same block.
 *  mode "fixed":   one process per block; the next search starts at the following block.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NextFit = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const LIMITS = Object.freeze({ minBlocks: 2, maxBlocks: 10, maxProcesses: 12, maxSize: 9999 });

  function parseSizes(text, label, min, max) {
    const parts = String(text).split(/[\s,;]+/).filter(Boolean);
    if (parts.length < min || parts.length > max) {
      throw new Error(`${label}: enter ${min} to ${max} sizes, separated by commas.`);
    }
    return parts.map((part) => {
      const value = Number(part);
      if (!/^\d+$/.test(part) || value < 1 || value > LIMITS.maxSize) {
        throw new Error(`${label}: "${part}" is not a whole number from 1 to ${LIMITS.maxSize}.`);
      }
      return value;
    });
  }

  const sum = (list) => list.reduce((total, item) => total + item, 0);
  const freeOf = (block) => block.size - sum(block.used.map((u) => u.size));

  function verdictFor(block, need, mode) {
    if (mode === "fixed" && block.used.length > 0) return "occupied";
    return freeOf(block) >= need ? "fit" : "small";
  }

  function simulate(blockSizes, processSizes, mode) {
    const count = blockSizes.length;
    let blocks = blockSizes.map((size) => ({ size, used: [] }));
    let results = processSizes.map((size) => ({ size, status: "waiting", block: null, checks: 0 }));
    let pointer = 0;
    let comparisons = 0;
    const steps = [];

    const push = (type, extra) => {
      steps.push({
        type, pointer, comparisons, blocks, results,
        process: null, block: 0, verdict: null, checked: [], line: null, ...extra,
      });
    };
    const setResult = (index, patch) => {
      results = results.map((r, i) => (i === index ? { ...r, ...patch } : r));
    };

    push("start", { message: "Memory is empty. The first search starts at Block 1." });

    processSizes.forEach((need, p) => {
      const name = `P${p + 1}`;
      let index = pointer;
      let checked = [];
      setResult(p, { status: "searching" });
      push("arrive", {
        process: p, block: index, line: 0,
        message: `${name} needs ${need} KB. The search resumes at Block ${index + 1}, where the pointer is.`,
      });

      for (let visit = 1; visit <= count; visit += 1) {
        const verdict = verdictFor(blocks[index], need, mode);
        const free = freeOf(blocks[index]);
        const label = `Block ${index + 1}`;
        comparisons += 1;
        checked = [...checked, { block: index, verdict }];

        if (verdict === "fit") {
          blocks = blocks.map((b, i) => (i === index ? { ...b, used: [...b.used, { process: p, size: need }] } : b));
          const left = free - need;
          const next = mode === "fixed" ? (index + 1) % count : index;
          pointer = next;
          setResult(p, { status: "placed", block: index, checks: visit });
          const tail = mode === "fixed"
            ? `${left} KB is wasted inside it. The pointer moves to Block ${next + 1}.`
            : `${left} KB stays free. The pointer stays on ${label}.`;
          push("allocate", {
            process: p, block: index, verdict, checked, line: 2,
            message: `${label} has ${free} KB, so ${name} fits. ${tail}`,
          });
          return;
        }

        const why = verdict === "occupied"
          ? `${label} is already occupied.`
          : `${label} has ${free} KB free, less than ${need} KB.`;
        push("reject", { process: p, block: index, verdict, checked, line: 3, message: `${why} Move on.` });

        const following = (index + 1) % count;
        if (following === 0 && visit < count) {
          push("wrap", {
            process: p, block: 0, checked, line: 4,
            message: "End of memory. Wrap around to Block 1 and keep searching.",
          });
        }
        index = following;
      }

      setResult(p, { status: "failed", checks: count });
      push("fail", {
        process: p, block: pointer, checked, line: 5,
        message: `All ${count} blocks checked. ${name} cannot be placed and has to wait.`,
      });
    });

    const placed = results.filter((r) => r.status === "placed").length;
    push("done", {
      block: pointer,
      message: `Finished: ${placed} of ${results.length} processes placed using ${comparisons} block checks.`,
    });
    return steps;
  }

  return { LIMITS, parseSizes, simulate, freeOf };
});
