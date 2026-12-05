/* Halftone helpers for plain HTML pages. No dependencies.

   halftoneWordmark(canvas, { text })  a giant word printed in dots, cropped by the bottom edge (the footer)
   halftoneField(canvas)               a quiet dot field that grows toward one corner (behind the top of a page)

   Both take their colours from the CSS tokens --halftone-ink and --halftone-warm, redraw when the
   canvas changes size, part around the pointer and warm toward the accent, and stay still for
   people who prefer reduced motion. Each returns { refresh, stop }: call refresh() after switching
   themes, stop() to remove it. Decorative only: give the canvas aria-hidden="true". */
(function (global) {
  "use strict";

  var reduced = !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function hexToRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return null;
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function cssVar(el, name, fallback) {
    var v = getComputedStyle(el).getPropertyValue(name).trim();
    return v || fallback;
  }

  function engine(canvas, opts, buildDots) {
    var ctx = canvas.getContext("2d");
    if (!ctx) return { refresh: function () {}, stop: function () {} };
    var push = opts.radius || 80;
    var dots = [];
    var w = 0, h = 0, dpr = 1, raf = 0, px = -1e5, py = -1e5, inside = false, stopped = false;
    var ink = [233, 228, 218], warm = [240, 65, 42];

    function readColors() {
      ink = hexToRgb(opts.ink || cssVar(canvas, "--halftone-ink", "#e9e4da")) || ink;
      warm = hexToRgb(opts.warm || cssVar(canvas, "--halftone-warm", "#f0412a")) || warm;
    }

    function layout() {
      if (stopped) return;
      var rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      readColors();
      dots = buildDots(w, h);
      draw();
    }

    function draw() {
      var moving = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i], tx = 0, ty = 0;
        if (!reduced && inside) {
          var dx = d.x - px, dy = d.y - py, dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < push && dist > 0.001) {
            var f = 1 - dist / push;
            f = f * f * push * 0.35;
            tx = (dx / dist) * f;
            ty = (dy / dist) * f;
          }
        }
        d.ox += (tx - d.ox) * 0.18;
        d.oy += (ty - d.oy) * 0.18;
        if (Math.abs(tx - d.ox) > 0.05 || Math.abs(ty - d.oy) > 0.05) moving = true;
        var heat = Math.min(1, Math.sqrt(d.ox * d.ox + d.oy * d.oy) / (push * 0.22));
        ctx.globalAlpha = d.a;
        ctx.fillStyle = heat < 0.02
          ? "rgb(" + ink[0] + "," + ink[1] + "," + ink[2] + ")"
          : "rgb(" + Math.round(ink[0] + (warm[0] - ink[0]) * heat) + "," + Math.round(ink[1] + (warm[1] - ink[1]) * heat) + "," + Math.round(ink[2] + (warm[2] - ink[2]) * heat) + ")";
        ctx.beginPath();
        ctx.arc(d.x + d.ox, d.y + d.oy, d.r, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return moving;
    }

    function tick() {
      raf = 0;
      if (!stopped && draw()) raf = requestAnimationFrame(tick);
    }
    function wake() {
      if (!raf && !reduced && !stopped) raf = requestAnimationFrame(tick);
    }
    function onMove(e) {
      var r = canvas.getBoundingClientRect();
      var now = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!now && !inside) return;
      inside = now;
      px = e.clientX - r.left;
      py = e.clientY - r.top;
      wake();
    }

    var pending = 0;
    var ro = typeof ResizeObserver === "function"
      ? new ResizeObserver(function () {
          cancelAnimationFrame(pending);
          pending = requestAnimationFrame(layout);
        })
      : null;
    if (ro) ro.observe(canvas);
    else global.addEventListener("resize", layout);
    global.addEventListener("pointermove", onMove, { passive: true });
    layout();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);

    return {
      refresh: layout,
      stop: function () {
        stopped = true;
        cancelAnimationFrame(raf);
        cancelAnimationFrame(pending);
        if (ro) ro.disconnect();
        else global.removeEventListener("resize", layout);
        global.removeEventListener("pointermove", onMove);
      }
    };
  }

  /** The giant footer word. opts: text, gap (px between dots, 6), crop (0–0.6 of the cap height
   *  hidden below the bottom edge, 0.2), weight (800), fontFamily, radius (pointer push, 80), ink, warm. */
  function halftoneWordmark(canvas, opts) {
    opts = opts || {};
    var text = opts.text || "your brand";
    var gap = opts.gap || 6;
    var crop = opts.crop == null ? 0.2 : Math.max(0, Math.min(0.6, opts.crop));
    var weight = opts.weight || 800;
    return engine(canvas, opts, function (w, h) {
      var family = opts.fontFamily || cssVar(canvas, "--font-display", "sans-serif");
      var off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      var c = off.getContext("2d");
      c.font = weight + " 100px " + family;
      var measured = c.measureText(text).width || 1;
      var size = Math.min((100 * w * 0.98) / measured, h / (0.72 * (1 - crop)));
      c.font = weight + " " + size + "px " + family;
      c.textAlign = "center";
      c.textBaseline = "alphabetic";
      c.fillStyle = "#000";
      c.fillText(text, w / 2, h + size * 0.72 * crop);
      var data = c.getImageData(0, 0, w, h).data;
      var dots = [], step = gap / 3;
      for (var y = gap / 2; y < h; y += gap) {
        for (var x = gap / 2; x < w; x += gap) {
          var cov = 0;
          for (var sy = -1; sy <= 1; sy++) {
            for (var sx = -1; sx <= 1; sx++) {
              var X = Math.min(w - 1, Math.max(0, Math.round(x + sx * step)));
              var Y = Math.min(h - 1, Math.max(0, Math.round(y + sy * step)));
              cov += data[(Y * w + X) * 4 + 3];
            }
          }
          cov /= 9 * 255;
          if (cov > 0.04) dots.push({ x: x, y: y, r: gap * 0.52 * Math.sqrt(cov), a: 1, ox: 0, oy: 0 });
        }
      }
      return dots;
    });
  }

  /** The dot field behind the top of a page. opts: gap (9), focusX / focusY (where the dots are
   *  biggest, as fractions, 0.86 / 0.08), reach (fraction of the diagonal, 0.72), opacity (0.2),
   *  radius (pointer push, 110), ink, warm. */
  function halftoneField(canvas, opts) {
    opts = opts || {};
    var gap = opts.gap || 9;
    var fx = opts.focusX == null ? 0.86 : opts.focusX;
    var fy = opts.focusY == null ? 0.08 : opts.focusY;
    var reach = opts.reach || 0.72;
    var base = opts.opacity == null ? 0.2 : opts.opacity;
    var merged = {};
    for (var k in opts) merged[k] = opts[k];
    if (!merged.radius) merged.radius = 110;
    return engine(canvas, merged, function (w, h) {
      var dots = [], span = Math.sqrt(w * w + h * h) * reach, cx = w * fx, cy = h * fy;
      for (var y = gap / 2; y < h; y += gap) {
        for (var x = gap / 2; x < w; x += gap) {
          var d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / span;
          if (d >= 1) continue;
          var t = 1 - d;
          t = t * t * (3 - 2 * t);
          dots.push({ x: x, y: y, r: gap * 0.42 * (0.25 + 0.75 * t), a: base * (0.35 + 0.65 * t), ox: 0, oy: 0 });
        }
      }
      return dots;
    });
  }

  global.halftoneWordmark = halftoneWordmark;
  global.halftoneField = halftoneField;
})(typeof window !== "undefined" ? window : this);
