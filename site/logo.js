// The header mark as a small 3D object: a cube with a round hole in each face and a
// sphere inside (a one-colour redrawing of the InterPore logo). It is drawn as SVG
// paths each frame by orthographic projection; drag it to spin it. At rest it shows
// the isometric view of the static logo. The static SVG in the page stays as the
// fallback without JS. Exposes window.spinLogo() (a quarter turn, used by the reset).
"use strict";

(() => {
  const svg = document.querySelector(".brand .logo");
  if (!svg) return;
  const link = svg.closest("a");
  const S = 9.49; // projected size of a half-edge: the isometric hexagon has radius 15.5
  const HOLE = 0.81; // hole radius, in half-edges
  const BALL = 0.98; // sphere radius
  const N = 28; // points on a hole's outline
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // 3x3 rotation matrices, row-major arrays.
  const mul = (a, b) => a.map((_, i) => {
    const r = Math.floor(i / 3), c = i % 3;
    return a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  });
  const rx = (t) => [1, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t)];
  const ry = (t) => [Math.cos(t), 0, Math.sin(t), 0, 1, 0, -Math.sin(t), 0, Math.cos(t)];
  const apply = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
  // Isometric: front corner in the middle, a vertical edge going down from it.
  const HOME = mul(rx(Math.atan(Math.SQRT1_2)), ry(-Math.PI / 4));
  let rot = HOME;

  // Faces: normal n and two in-plane axes u, v (cube from -1 to 1).
  const faces = [];
  for (const axis of [0, 1, 2]) for (const sign of [1, -1]) {
    const n = [0, 0, 0], u = [0, 0, 0], v = [0, 0, 0];
    n[axis] = sign;
    u[(axis + 1) % 3] = 1;
    v[(axis + 2) % 3] = 1;
    faces.push({ n, u, v });
  }
  const at = (f, a, b) => f.n.map((c, i) => c + a * f.u[i] + b * f.v[i]);
  for (const f of faces) {
    f.outer = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(f, a, b));
    f.hole = Array.from({ length: N }, (_, k) => {
      const t = (2 * Math.PI * k) / N;
      return at(f, HOLE * Math.cos(t), HOLE * Math.sin(t));
    });
  }

  const ring = (pts) => "M" + pts.map((p) => {
    const [x, y] = apply(rot, p);
    return `${(x * S).toFixed(2)} ${(-y * S).toFixed(2)}`;
  }).join("L") + "Z";

  function draw() {
    // Inside faces first (seen through the holes), then the sphere, then the outside.
    const back = [], front = [];
    for (const f of faces) (apply(rot, f.n)[2] > 0 ? front : back).push(ring(f.outer) + ring(f.hole));
    svg.innerHTML =
      `<path d="${back.join("")}" fill="currentColor" fill-rule="evenodd" opacity=".16"/>` +
      `<circle r="${BALL * S}" fill="currentColor" opacity=".45"/>` +
      `<path d="${front.join("")}" fill="currentColor" fill-rule="evenodd"/>`;
  }

  svg.setAttribute("viewBox", "-16.5 -16.5 33 33");
  svg.style.touchAction = "none";
  draw();

  // Drag to spin, with a little inertia; a drag is not a click on the home link.
  let drag = null, vx = 0, vy = 0, frame = 0, dragged = false;
  const turn = (dx, dy) => {
    rot = mul(mul(ry(dx * 0.025), rx(dy * 0.025)), rot);
    draw();
  };
  const coast = () => {
    vx *= 0.94;
    vy *= 0.94;
    if (Math.abs(vx) + Math.abs(vy) < 0.05) return void (frame = 0);
    turn(vx, vy);
    frame = requestAnimationFrame(coast);
  };
  svg.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    cancelAnimationFrame(frame);
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
    dragged = false;
    vx = vy = 0;
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 4 && !dragged) {
      dragged = true;
      try {
        localStorage.setItem("logoSpun", "1"); // found it: no more nudges
      } catch {}
    }
    vx = dx;
    vy = dy;
    turn(dx, dy);
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    if (!reduce.matches) frame = requestAnimationFrame(coast);
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
  link?.addEventListener("click", (e) => {
    if (!dragged) return;
    dragged = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  link?.addEventListener("dragstart", (e) => e.preventDefault());

  // Until someone has spun it, a small turn and back shortly after load hints that
  // it can be turned (skipped with reduced motion).
  let spun = false;
  try {
    spun = localStorage.getItem("logoSpun") === "1";
  } catch {}
  if (!spun && !reduce.matches) {
    setTimeout(() => {
      if (drag || frame) return;
      const t0 = performance.now(), ms = 1400;
      const nudge = (now) => {
        if (drag) return void (frame = 0);
        const k = Math.min(1, (now - t0) / ms);
        rot = k < 1 ? mul(ry(0.6 * Math.sin(Math.PI * k) * (1 - k * 0.3)), HOME) : HOME;
        draw();
        frame = k < 1 ? requestAnimationFrame(nudge) : 0;
      };
      frame = requestAnimationFrame(nudge);
    }, 1500);
  }

  // Back to the resting view with a turn about the vertical axis (a quarter turn when
  // already there: the cube looks the same, so it reads as a spin).
  window.spinLogo = () => {
    cancelAnimationFrame(frame);
    const from = rot;
    if (reduce.matches) {
      rot = HOME;
      return draw();
    }
    const t0 = performance.now(), ms = 600;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - k) ** 3;
      // Blend toward home, plus a spin that ends at a full quarter turn (same look).
      const spin = ry((1 - e) * (Math.PI / 2));
      rot = k < 1 ? mix(mul(spin, HOME), from, 1 - e) : HOME;
      draw();
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  // Blend two rotations and re-orthonormalise (good enough for a short animation).
  function mix(a, b, t) {
    const m = a.map((x, i) => x * (1 - t) + b[i] * t);
    const r0 = norm(m.slice(0, 3));
    let r1 = m.slice(3, 6);
    const d = r0[0] * r1[0] + r0[1] * r1[1] + r0[2] * r1[2];
    r1 = norm(r1.map((x, i) => x - d * r0[i]));
    const r2 = [r0[1] * r1[2] - r0[2] * r1[1], r0[2] * r1[0] - r0[0] * r1[2], r0[0] * r1[1] - r0[1] * r1[0]];
    return [...r0, ...r1, ...r2];
  }
  function norm(v) {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  }
})();
