/* Plays the snapshots produced by nextfit.js. No allocation logic lives here. */
(function () {
  "use strict";

  const { LIMITS, parseSizes, simulate, freeOf } = window.NextFit;
  const STEP_MS = 1500;
  const COLORS = ["#7fe9ff", "#ffc861", "#c3a6ff", "#7ff5b8", "#ff9fc4", "#8fb4ff", "#ffa27a", "#d9f274", "#5fe0d0", "#f0a8ff", "#ffe08a", "#9fd0ff"];
  const PRESETS = [
    { name: "Textbook example", blocks: "100, 500, 200, 300, 600", procs: "212, 417, 112, 426" },
    { name: "Wrap-around", blocks: "300, 150, 400, 250", procs: "200, 350, 220, 120, 90" },
    { name: "Eight blocks", blocks: "180, 90, 420, 130, 260, 75, 340, 150", procs: "120, 300, 80, 250, 60, 140, 200, 100" },
    { name: "Running out of room", blocks: "120, 200, 90", procs: "80, 190, 150, 60" },
  ];
  const VERDICTS = { fit: "Fits here", small: "Too small", occupied: "Occupied" };

  const $ = (id) => document.getElementById(id);
  const colorOf = (process) => COLORS[process % COLORS.length];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lensRotor = window.Ring.rotor($("lensarm"), reducedMotion);
  const roverRotor = window.Ring.rotor($("rover"), reducedMotion);

  const mode = () => document.querySelector('input[name="mode"]:checked').value;
  const speed = () => Number(document.querySelector('input[name="speed"]:checked').value);

  let steps = [];
  let sizes = { blocks: [], procs: [] };
  let ring = null;
  let position = 0;
  let timer = 0;
  let playing = false;

  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };

  const restartAnimation = (element, className) => {
    element.classList.remove(className);
    void element.offsetWidth;
    element.classList.add(className);
  };

  function ruleLines() {
    const after = mode() === "fixed" ? "i + 1" : "i";
    return [
      "i = pointer",
      "check block i (at most n blocks)",
      `  fits: allocate, pointer = ${after}`,
      "  does not fit: i = i + 1",
      "  past the last block: i = Block 1",
      "none fit: the process waits",
    ];
  }

  function renderRing(state, direction, animate) {
    ring.sync(state.blocks, colorOf, animate);
    const trail = new Map(state.checked.map((c) => [c.block, c.verdict]));
    ring.blocks.forEach((block, i) => {
      const verdict = trail.get(i);
      block.group.setAttribute("class", verdict ? `block is-${verdict}` : "block");
      const free = freeOf(state.blocks[i]);
      const taken = mode() === "fixed" && state.blocks[i].used.length > 0;
      block.free.textContent = taken ? `${free} KB wasted` : `${free} KB free`;
    });
    lensRotor.aim(ring.blocks[state.block].geo.mid, direction, speed());
    roverRotor.aim(ring.blocks[state.pointer].geo.mid, direction, speed());
    const tone = state.type === "allocate" ? "is-fit" : state.type === "reject" || state.type === "fail" ? "is-reject" : "";
    $("lensarm").className = `rotor lensarm ${tone}`;
  }

  function renderReadout(state) {
    const hasProcess = state.process !== null;
    const who = $("who");
    const big = $("big");
    const verdict = $("verdict");
    const done = state.type === "done";
    const placed = state.results.filter((r) => r.status === "placed").length;

    who.textContent = hasProcess ? `Process P${state.process + 1}` : done ? "Finished" : "Ready";
    who.style.setProperty("--c", hasProcess ? colorOf(state.process) : "var(--ink-soft)");
    big.replaceChildren(
      document.createTextNode(hasProcess ? String(sizes.procs[state.process]) : done ? `${placed}/${sizes.procs.length}` : String(sizes.procs.length)),
      node("small", hasProcess ? "KB" : done ? "placed" : "processes"),
    );

    const labels = { arrive: "Searching", wrap: "Wrap around", fail: "No block fits", start: "Press play", done: "" };
    verdict.textContent = state.verdict ? VERDICTS[state.verdict]
      : state.type === "reject" ? VERDICTS[state.checked[state.checked.length - 1].verdict]
      : labels[state.type];
    const tone = state.type === "allocate" ? " is-fit" : state.type === "reject" || state.type === "fail" ? " is-reject" : state.type === "wrap" ? " is-wrap" : "";
    verdict.className = `verdict${tone}`;
  }

  function renderRecord(state) {
    Array.from($("queue").children).forEach((chip, i) => {
      chip.className = `chip is-${state.results[i].status}`;
    });
    state.results.forEach((result, i) => {
      const row = $("rows").children[i];
      row.className = `is-${result.status}`;
      row.cells[2].textContent = result.status === "placed" ? `Block ${result.block + 1}` : result.status === "failed" ? "Waiting" : "–";
      row.cells[3].textContent = result.checks || "–";
    });
    revealRow(state.process);
    Array.from($("code").children).forEach((line, i) => line.classList.toggle("on", i === state.line));

    const fixed = mode() === "fixed";
    const waste = state.blocks.reduce((sum, b) => sum + (!fixed || b.used.length ? freeOf(b) : 0), 0);
    $("statChecks").textContent = state.comparisons;
    $("statPlaced").textContent = `${state.results.filter((r) => r.status === "placed").length}/${state.results.length}`;
    $("statWasteLabel").textContent = fixed ? "Fragmentation (KB)" : "Free memory (KB)";
    $("statWaste").textContent = waste;
  }

  /** Keeps the active table row visible when the queue is longer than the panel. */
  function revealRow(process) {
    const row = $("rows").children[process ?? 0];
    const panel = row.closest(".panel");
    const offset = row.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom + 90;
    if (process !== null && offset > 0) panel.scrollBy({ top: offset, behavior: "smooth" });
    else if (process === null) panel.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** A copy of the queue chip flies into the block that accepted it. */
  function flyChip(process) {
    const chip = $("queue").children[process];
    const from = chip.getBoundingClientRect();
    const box = $("ringbox").getBoundingClientRect();
    const geo = ring.blocks[steps[position].block].geo;
    const radius = (225 / 760) * box.width;
    const rad = (geo.mid * Math.PI) / 180;
    const x = box.left + box.width / 2 + radius * Math.sin(rad) - (from.left + from.width / 2);
    const y = box.top + box.height / 2 - radius * Math.cos(rad) - (from.top + from.height / 2);

    const flyer = chip.cloneNode(true);
    flyer.className = "chip flyer";
    Object.assign(flyer.style, { left: `${from.left}px`, top: `${from.top}px` });
    document.body.appendChild(flyer);
    const flight = flyer.animate([
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${x * 0.55}px, ${y * 0.55 - 70}px) scale(1.18)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${x}px, ${y}px) scale(0.35)`, opacity: 0 },
    ], { duration: Math.max(320, 760 / speed()), easing: "cubic-bezier(0.45, 0, 0.25, 1)" });
    flight.onfinish = () => flyer.remove();
    flight.oncancel = () => flyer.remove();
  }

  /** direction: 1 forward one step, -1 back one step, 0 jump. */
  function show(index, direction) {
    position = Math.max(0, Math.min(index, steps.length - 1));
    const state = steps[position];
    const animate = direction === 1 && !reducedMotion.matches;

    renderRing(state, direction, animate);
    renderReadout(state);
    renderRecord(state);
    $("narration").textContent = state.message;
    if (direction !== 0) restartAnimation($("narration"), "pop");
    if (state.type === "arrive") restartAnimation($("readout"), "pop");
    if (animate && state.type === "allocate") flyChip(state.process);

    $("scrub").value = position;
    $("count").textContent = `Step ${position} of ${steps.length - 1}`;
    $("back").disabled = position === 0;
    $("next").disabled = position === steps.length - 1;
  }

  function setPlaying(value) {
    playing = value;
    clearTimeout(timer);
    $("play").classList.toggle("is-playing", value);
    $("play").setAttribute("aria-label", value ? "Pause (space)" : "Play (space)");
    // Announcing every step during autoplay would flood a screen reader.
    $("narration").setAttribute("aria-live", value ? "off" : "polite");
  }

  function advance() {
    if (!playing) return;
    if (position >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    show(position + 1, 1);
    timer = setTimeout(advance, STEP_MS / speed());
  }

  function togglePlay() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (position >= steps.length - 1) show(0, 0);
    setPlaying(true);
    timer = setTimeout(advance, 150);
  }

  function goTo(index, direction) {
    setPlaying(false);
    show(index, direction);
  }

  function build() {
    setPlaying(false);
    document.querySelectorAll(".flyer").forEach((flyer) => flyer.remove());
    steps = simulate(sizes.blocks, sizes.procs, mode());
    ring = window.Ring.create($("ring"), sizes.blocks);

    $("queue").replaceChildren(...sizes.procs.map((size, i) => {
      const chip = node("li", `P${i + 1}  ${size} KB`, "chip");
      chip.style.setProperty("--c", colorOf(i));
      return chip;
    }));
    $("rows").replaceChildren(...sizes.procs.map((size, i) => {
      const row = node("tr");
      row.style.setProperty("--c", colorOf(i));
      row.append(node("td", `P${i + 1}`), node("td", `${size} KB`), node("td"), node("td"));
      return row;
    }));
    $("code").replaceChildren(...ruleLines().map((line) => node("li", line)));
    $("scrub").max = steps.length - 1;
    show(0, 0);
  }

  function load() {
    try {
      const blocks = parseSizes($("blocks").value, "Memory blocks", LIMITS.minBlocks, LIMITS.maxBlocks);
      const procs = parseSizes($("procs").value, "Processes", 1, LIMITS.maxProcesses);
      sizes = { blocks, procs };
      $("error").textContent = "";
      build();
    } catch (error) {
      $("error").textContent = error.message;
    }
  }

  function applyPreset(index) {
    $("blocks").value = PRESETS[index].blocks;
    $("procs").value = PRESETS[index].procs;
    load();
  }

  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest('input[type="text"], input[type="range"], select')) return;
    // Space on a focused button or radio already activates it natively.
    if (event.key === " " && event.target.closest("button, input")) return;
    if (event.key.startsWith("Arrow") && event.target.closest('input[type="radio"]')) return;
    const actions = {
      " ": togglePlay,
      ArrowRight: () => goTo(position + 1, 1),
      ArrowLeft: () => goTo(position - 1, -1),
      r: () => goTo(0, 0),
      R: () => goTo(0, 0),
    };
    if (!actions[event.key]) return;
    event.preventDefault();
    actions[event.key]();
  }

  $("preset").replaceChildren(...PRESETS.map((preset, i) => new Option(preset.name, i)), new Option("Your values", "custom"));
  $("preset").lastElementChild.disabled = true;
  $("preset").addEventListener("change", (event) => applyPreset(Number(event.target.value)));
  $("form").addEventListener("submit", (event) => { event.preventDefault(); $("preset").value = "custom"; load(); });
  $("mode").addEventListener("change", build);
  $("play").addEventListener("click", togglePlay);
  $("next").addEventListener("click", () => goTo(position + 1, 1));
  $("back").addEventListener("click", () => goTo(position - 1, -1));
  $("reset").addEventListener("click", () => goTo(0, 0));
  $("scrub").addEventListener("input", (event) => goTo(Number(event.target.value), 0));
  document.addEventListener("keydown", onKey);
  // Refraction through an SVG filter only renders in Chromium.
  if (window.chrome) document.documentElement.classList.add("has-refraction");

  applyPreset(0);
})();
