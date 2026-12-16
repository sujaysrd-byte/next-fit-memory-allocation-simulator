/* Draws memory as a ring and drives the two rotating pointers with springs. */
(function () {
  "use strict";

  const SVG = "http://www.w3.org/2000/svg";
  const CENTER = 300;
  const RADIUS = 225;
  const LABEL_RADIUS = 276;
  const GAP = 2.4;
  const MIN_SWEEP = 20;

  const point = (radius, degrees) => {
    const rad = (degrees * Math.PI) / 180;
    return [CENTER + radius * Math.sin(rad), CENTER - radius * Math.cos(rad)];
  };

  const arc = (from, to, radius = RADIUS) => {
    const [x0, y0] = point(radius, from);
    const [x1, y1] = point(radius, to);
    return `M ${x0} ${y0} A ${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };

  const el = (name, attrs = {}, parent) => {
    const node = document.createElementNS(SVG, name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    if (parent) parent.appendChild(node);
    return node;
  };

  /** Arc per block, proportional to its size but never too thin to label. */
  function layout(sizes) {
    const spare = 360 - sizes.length * (MIN_SWEEP + GAP);
    const total = sizes.reduce((sum, size) => sum + size, 0);
    let cursor = 0;
    return sizes.map((size) => {
      const sweep = MIN_SWEEP + (spare * size) / total;
      const from = cursor + GAP / 2;
      cursor = from + sweep + GAP / 2;
      return { size, from, to: from + sweep, mid: from + sweep / 2 };
    });
  }

  function drawBlock(svg, geo, index) {
    const group = el("g", { class: "block" }, svg);
    el("path", { class: "track", d: arc(geo.from, geo.to) }, group);
    el("path", { class: "rim", d: arc(geo.from, geo.to, RADIUS + 29) }, group);
    el("path", { class: "rim", d: arc(geo.from, geo.to, RADIUS - 29) }, group);
    const fills = el("g", {}, group);

    const [x, y] = point(LABEL_RADIUS, geo.mid);
    const side = Math.sin((geo.mid * Math.PI) / 180);
    const anchor = side > 0.3 ? "start" : side < -0.3 ? "end" : "middle";
    const lift = -Math.cos((geo.mid * Math.PI) / 180) * 10;
    const label = el("text", { "text-anchor": anchor }, group);
    el("tspan", { class: "name", x, y: y + lift - 4 }, label).textContent = `Block ${index + 1}`;
    const free = el("tspan", { class: "free", x, y: y + lift + 16 }, label);
    return { group, fills, free, geo };
  }

  function create(svg, sizes) {
    svg.replaceChildren();
    const geos = layout(sizes);
    const blocks = geos.map((geo, i) => drawBlock(svg, geo, i));
    const segments = new Map();

    function addSegment(block, used, offset, color, animate) {
      const { from, to } = block.geo;
      const start = from + ((to - from) * offset) / block.geo.size;
      const end = start + ((to - from) * used.size) / block.geo.size;
      const path = el("path", {
        class: animate ? "used entering" : "used",
        d: arc(start, end), pathLength: 1, stroke: color,
      }, block.fills);
      const nodes = [path];
      if (end - start >= 17) {
        const [x, y] = point(RADIUS, (start + end) / 2);
        const text = el("text", { class: animate ? "used-label entering" : "used-label", x, y }, block.fills);
        text.textContent = `P${used.process + 1}`;
        nodes.push(text);
      }
      return nodes;
    }

    /** Make the filled arcs match a snapshot, pouring in only the new ones. */
    function sync(state, colorOf, animate) {
      const wanted = new Set();
      state.forEach((snapshot, b) => {
        let offset = 0;
        snapshot.used.forEach((used) => {
          const key = `${b}:${used.process}`;
          wanted.add(key);
          if (!segments.has(key)) {
            segments.set(key, addSegment(blocks[b], used, offset, colorOf(used.process), animate));
          }
          offset += used.size;
        });
      });
      segments.forEach((nodes, key) => {
        if (wanted.has(key)) return;
        nodes.forEach((node) => node.remove());
        segments.delete(key);
      });
    }

    return { blocks, sync };
  }

  /** A damped spring over an unbounded angle, so wrap-around keeps turning clockwise. */
  function rotor(element, reducedMotion) {
    let angle = 0;
    let target = 0;
    let velocity = 0;
    let previous = 0;
    let frame = 0;
    let stiffness = 120;

    const paint = () => { element.style.transform = `rotate(${angle}deg)`; };

    function tick(now) {
      const dt = Math.min((now - previous) / 1000, 1 / 30);
      previous = now;
      const damping = 2 * Math.sqrt(stiffness) * 0.86;
      // Small fixed sub-steps keep the spring stable on slow frames.
      for (let i = 0; i < 4; i += 1) {
        velocity += ((target - angle) * stiffness - velocity * damping) * (dt / 4);
        angle += velocity * (dt / 4);
      }
      const settled = Math.abs(target - angle) < 0.05 && Math.abs(velocity) < 0.5;
      if (settled) angle = target;
      paint();
      frame = settled ? 0 : requestAnimationFrame(tick);
    }

    /** direction: 1 clockwise, -1 anticlockwise, 0 shortest way. */
    function aim(degrees, direction, speed = 1) {
      const clockwise = (((degrees - target) % 360) + 360) % 360;
      let delta = clockwise;
      if (clockwise > 359.99) delta = 0;
      else if (direction < 0 && clockwise > 0.01) delta = clockwise - 360;
      else if (direction === 0 && clockwise > 180) delta = clockwise - 360;
      target += delta;
      stiffness = 120 * Math.max(1, speed * speed * 0.8);
      if (reducedMotion.matches) {
        angle = target;
        paint();
      } else if (!frame) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    paint();
    return { aim };
  }

  window.Ring = { create, rotor };
})();
