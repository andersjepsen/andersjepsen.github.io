(function () {
  "use strict";

  var root = document.documentElement;
  var STYLES = ["groovy", "brick", "pixel"];

  /* ---------------------------------------------------------
     Style + day/night switching
     --------------------------------------------------------- */
  var toggle = document.getElementById("theme-toggle");
  var toggleLabel = toggle.querySelector(".toggle__label");
  var styleButtons = document.querySelectorAll("[data-set-style]");
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  function syncUi() {
    var theme = root.dataset.theme;
    var style = root.dataset.style;
    toggleLabel.textContent = theme === "day" ? "Night" : "Day";
    toggle.setAttribute("aria-pressed", String(theme === "night"));
    styleButtons.forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.setStyle === style));
    });
    themeMeta.setAttribute("content", getComputedStyle(root).getPropertyValue("--bg").trim());
    renderPortrait();
  }

  toggle.addEventListener("click", function () {
    var next = root.dataset.theme === "day" ? "night" : "day";
    root.dataset.theme = next;
    localStorage.setItem("theme", next);
    syncUi();
  });

  styleButtons.forEach(function (b) {
    b.addEventListener("click", function () {
      var s = b.dataset.setStyle;
      if (STYLES.indexOf(s) < 0) return;
      root.dataset.style = s;
      localStorage.setItem("style", s);
      syncUi();
    });
  });

  document.getElementById("year").textContent = new Date().getFullYear();

  /* ---------------------------------------------------------
     Photo filters: groovify, brickify, pixelify
     The original photo stays in the HTML as the no-JS fallback.
     --------------------------------------------------------- */
  var portrait = document.querySelector(".portrait");
  var photo = null;
  var cache = {};
  var renderToken = 0;

  function canvas(w, h) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h || w;
    return c;
  }

  // Downscale in halving steps so the small version averages properly.
  function downscale(img, size) {
    var src = img;
    var w = img.naturalWidth || img.width;
    while (w / 2 > size) {
      w = Math.round(w / 2);
      var step = canvas(w);
      var sctx = step.getContext("2d");
      sctx.imageSmoothingQuality = "high";
      sctx.drawImage(src, 0, 0, w, w);
      src = step;
    }
    var out = canvas(size);
    var ctx = out.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, size, size);
    return out;
  }

  function hex(h) {
    h = h.trim().replace("#", "");
    if (h.length === 3) h = h.replace(/./g, "$&$&");
    var n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function cssColor(name) {
    return hex(getComputedStyle(root).getPropertyValue(name));
  }

  function luma(r, g, b) {
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  // Perceptually weighted RGB distance ("redmean").
  function dist(a, b) {
    var rm = (a[0] + b[0]) / 2;
    var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
  }

  function nearest(pal, c) {
    var best = pal[0], bd = Infinity;
    for (var i = 0; i < pal.length; i++) {
      var d = dist(pal[i], c);
      if (d < bd) { bd = d; best = pal[i]; }
    }
    return best;
  }

  /* Groovy: soft blur, then a hard-banded gradient map through the palette,
     like a 70s screen print. */
  function groovify(img) {
    var pal = ["--deep", "--purple", "--magenta", "--red", "--orange", "--yellow", "--cream"].map(cssColor);
    var size = 420;
    var soft = canvas(size);
    var sctx = soft.getContext("2d");
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(downscale(img, 110), 0, 0, size, size);
    var data = sctx.getImageData(0, 0, size, size);
    var d = data.data;

    var lo = 1, hi = 0, i, L;
    for (i = 0; i < d.length; i += 4) {
      L = luma(d[i], d[i + 1], d[i + 2]);
      if (L < lo) lo = L;
      if (L > hi) hi = L;
    }
    var span = Math.max(hi - lo, 0.01);
    for (i = 0; i < d.length; i += 4) {
      L = (luma(d[i], d[i + 1], d[i + 2]) - lo) / span;
      var c = pal[Math.min(pal.length - 1, Math.floor(L * pal.length))];
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
    }
    sctx.putImageData(data, 0, 0);
    return soft;
  }

  /* Brick: a mosaic of studded 1x1 plates in a toy-brick colour range. */
  var BRICK_PALETTE = [
    "#f4f4f4", "#a0a5a9", "#6c6e68", "#1b2a34", "#c91a09", "#720e0f",
    "#0055bf", "#5a93db", "#078bc9", "#9fc3e9", "#f2cd37", "#fe8a18",
    "#e4cd9e", "#958a73", "#582a12", "#352100", "#f6d7b3", "#d09168",
    "#aa7d55", "#237841", "#a0bcac", "#a95500", "#f8bb3d", "#ffffff"
  ].map(hex);

  // sRGB -> CIELAB, for matching colours the way eyes do.
  function lab(c) {
    var v = c.map(function (x) {
      x /= 255;
      return x > 0.04045 ? Math.pow((x + 0.055) / 1.055, 2.4) : x / 12.92;
    });
    var X = (v[0] * 0.4124 + v[1] * 0.3576 + v[2] * 0.1805) / 0.95047;
    var Y = v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722;
    var Z = (v[0] * 0.0193 + v[1] * 0.1192 + v[2] * 0.9505) / 1.08883;
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    var fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  var BRICK_LAB = BRICK_PALETTE.map(lab);

  function nearestLab(c) {
    var L = lab(c), best = 0, bd = Infinity;
    for (var i = 0; i < BRICK_LAB.length; i++) {
      var p = BRICK_LAB[i];
      var d = 0.6 * (L[0] - p[0]) * (L[0] - p[0]) + 1.3 * ((L[1] - p[1]) * (L[1] - p[1]) + (L[2] - p[2]) * (L[2] - p[2]));
      if (d < bd) { bd = d; best = i; }
    }
    return BRICK_PALETTE[best];
  }

  function brickify(img) {
    var n = 40, s = 18;
    var small = downscale(img, n);
    var px = small.getContext("2d").getImageData(0, 0, n, n).data;
    var out = canvas(n * s);
    var ctx = out.getContext("2d");
    var r = s * 0.3;

    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var k = (y * n + x) * 4;
        // warm up, lift and saturate so faces don't sink into greys
        var blue = px[k + 2] - px[k] > 25;
        var r0 = blue ? px[k] * 1.05 : px[k] * 1.18 + 8;
        var g0 = blue ? px[k + 1] * 1.05 : px[k + 1] * 1.08 + 6;
        var b0 = blue ? px[k + 2] * 1.08 : px[k + 2] * 0.9;
        var m0 = (r0 + g0 + b0) / 3;
        var c = nearestLab([r0, g0, b0].map(function (v) {
          return Math.max(0, Math.min(255, m0 + (v - m0) * 1.5));
        }));
        var col = "rgb(" + c + ")";
        var X = x * s, Y = y * s, cx = X + s / 2, cy = Y + s / 2;

        // plate with a bevel
        ctx.fillStyle = col;
        ctx.fillRect(X, Y, s, s);
        ctx.fillStyle = "rgba(255,255,255,.18)";
        ctx.fillRect(X, Y, s, 2);
        ctx.fillRect(X, Y, 2, s);
        ctx.fillStyle = "rgba(0,0,0,.22)";
        ctx.fillRect(X, Y + s - 2, s, 2);
        ctx.fillRect(X + s - 2, Y, 2, s);

        // stud: shadow, body, highlight
        ctx.beginPath();
        ctx.arc(cx + 1, cy + 1.5, r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,.3)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, r - 1, Math.PI * 1.05, Math.PI * 1.6);
        ctx.strokeStyle = "rgba(255,255,255,.55)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    return out;
  }

  /* Pixel: handheld-console sprite look. Low resolution, a bit more punch,
     15-bit colour, then squeezed into a 16-colour palette with k-means. */
  function pixelify(img) {
    var n = 76, K = 16;
    var small = downscale(img, n);
    var ctx = small.getContext("2d");
    var data = ctx.getImageData(0, 0, n, n);
    var d = data.data;
    var pts = [], i, j;

    for (i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      var m = (r + g + b) / 3;
      // saturation and contrast boost
      r = m + (r - m) * 1.3; g = m + (g - m) * 1.3; b = m + (b - m) * 1.3;
      r = (r - 128) * 1.12 + 128; g = (g - 128) * 1.12 + 128; b = (b - 128) * 1.12 + 128;
      pts.push([clamp5(r), clamp5(g), clamp5(b)]);
    }

    // k-means, seeded evenly across brightness
    var sorted = pts.slice().sort(function (a, b) { return luma(a[0], a[1], a[2]) - luma(b[0], b[1], b[2]); });
    var cents = [];
    for (j = 0; j < K; j++) cents.push(sorted[Math.floor((j + 0.5) * sorted.length / K)].slice());
    var assign = new Array(pts.length);
    for (var it = 0; it < 10; it++) {
      var sums = cents.map(function () { return [0, 0, 0, 0]; });
      for (i = 0; i < pts.length; i++) {
        var best = 0, bd = Infinity;
        for (j = 0; j < K; j++) {
          var dd = dist(pts[i], cents[j]);
          if (dd < bd) { bd = dd; best = j; }
        }
        assign[i] = best;
        var sm = sums[best];
        sm[0] += pts[i][0]; sm[1] += pts[i][1]; sm[2] += pts[i][2]; sm[3]++;
      }
      for (j = 0; j < K; j++) {
        if (sums[j][3]) cents[j] = [sums[j][0] / sums[j][3], sums[j][1] / sums[j][3], sums[j][2] / sums[j][3]];
      }
    }
    cents = cents.map(function (c) { return [clamp5(c[0]), clamp5(c[1]), clamp5(c[2])]; });

    for (i = 0; i < pts.length; i++) {
      var c = cents[assign[i]];
      d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
    return small;
  }

  // Snap to 5 bits per channel, like a 15-bit handheld screen.
  function clamp5(v) {
    v = Math.max(0, Math.min(255, v));
    return Math.round(v / 255 * 31) * 255 / 31 | 0;
  }

  var FILTERS = { groovy: groovify, brick: brickify, pixel: pixelify };

  function renderPortrait() {
    if (!photo || !portrait) return;
    var style = root.dataset.style;
    // Only the Groovy filter uses theme colours.
    var key = style === "groovy" ? style + "-" + root.dataset.theme : style;
    if (cache[key]) { portrait.src = cache[key]; return; }
    var token = ++renderToken;
    setTimeout(function () {
      try {
        var url = FILTERS[style](photo).toDataURL("image/png");
        cache[key] = url;
        if (token === renderToken) portrait.src = url;
      } catch (e) {
        // e.g. a canvas security error when opened from file://: keep the original
      }
    }, 0);
  }

  if (portrait) {
    var img = new Image();
    img.onload = function () { photo = img; renderPortrait(); };
    img.src = portrait.getAttribute("src");
  }

  syncUi();
})();
