// Shared engine for the optimization slider pages.
// Each page calls OPT.init({...}) with its function, slider range and scene drawing.
const OPT = (() => {
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const colors = () => ({ bg: css('--bg'), ink: css('--ink'), soft: css('--soft'), line: css('--line'),
    panel: css('--panel'), grid: css('--grid'), axis: css('--axis'), a: css('--a'), b: css('--b'),
    c: css('--c'), d: css('--d'), e: css('--e'), fillA: css('--fillA'), fillC: css('--fillC') });

  function niceStep(range, target) {
    const raw = range / target, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  }

  function fit(canvas) {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function init(cfg) {
    const goal = cfg.goal || 'max';
    const slider = document.getElementById('x');
    slider.min = cfg.min; slider.max = cfg.max; slider.step = cfg.step; slider.value = cfg.start;
    const sceneC = document.getElementById('scene'), graphC = document.getElementById('graph');
    const inVal = document.getElementById('inVal'), outVal = document.getElementById('outVal');
    const bestVal = document.getElementById('bestVal'), meter = document.getElementById('meter');
    const play = document.getElementById('play');

    // Sample the function densely to find the extreme value and graph range
    const lo = cfg.domain ? cfg.domain[0] : cfg.min, hi = cfg.domain ? cfg.domain[1] : cfg.max;
    const N = 2000, pts = [];
    let best = goal === 'max' ? -Infinity : Infinity, yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i <= N; i++) {
      const x = lo + (hi - lo) * i / N, y = cfg.f(x);
      pts.push([x, y]);
      if (goal === 'max' ? y > best : y < best) best = y;
      yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
    }
    // refine
    let bx = pts.reduce((p, q) => (goal === 'max' ? q[1] > p[1] : q[1] < p[1]) ? q : p)[0];
    let a = bx - (hi - lo) / N, b = bx + (hi - lo) / N;
    for (let k = 0; k < 60; k++) {
      const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
      const better = goal === 'max' ? cfg.f(m1) > cfg.f(m2) : cfg.f(m1) < cfg.f(m2);
      if (better) b = m2; else a = m1;
    }
    best = cfg.f((a + b) / 2);
    const gLo = cfg.yRange ? cfg.yRange[0] : Math.min(0, yMin);
    const gHi = cfg.yRange ? cfg.yRange[1] : yMax + (yMax - gLo) * 0.08;
    bestVal.textContent = cfg.fmtOut(best);

    function drawGraph(x, y, C) {
      const { ctx, w, h } = fit(graphC);
      const L = 58, R = 16, T = 18, B = 46;
      const X = v => L + (v - cfg.min) / (cfg.max - cfg.min) * (w - L - R);
      const Y = v => T + (gHi - v) / (gHi - gLo) * (h - T - B);
      ctx.font = '12px Inter, system-ui, sans-serif';
      // grid + ticks
      const xs = cfg.xTick || niceStep(cfg.max - cfg.min, 6), ys = niceStep(gHi - gLo, 5);
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.fillStyle = C.soft;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let v = Math.ceil(cfg.min / xs) * xs; v <= cfg.max + 1e-9; v += xs) {
        ctx.beginPath(); ctx.moveTo(X(v), T); ctx.lineTo(X(v), h - B); ctx.stroke();
        ctx.fillText((cfg.xTickFmt || (t => +t.toFixed(4)))(v), X(v), h - B + 6);
      }
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let v = Math.ceil(gLo / ys) * ys; v <= gHi + 1e-9; v += ys) {
        ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(w - R, Y(v)); ctx.stroke();
        ctx.fillText(+v.toFixed(4), L - 6, Y(v));
      }
      // axes
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(L, T); ctx.lineTo(L, h - B); ctx.lineTo(w - R, h - B); ctx.stroke();
      ctx.fillStyle = C.soft; ctx.font = '600 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(cfg.xAxis, (L + w - R) / 2, h - 4);
      ctx.save(); ctx.translate(14, (T + h - B) / 2); ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = 'middle'; ctx.fillText(cfg.yAxis, 0, 0); ctx.restore();
      // best line
      ctx.setLineDash([6, 5]); ctx.strokeStyle = C.c; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(L, Y(best)); ctx.lineTo(w - R, Y(best)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.c; ctx.font = '700 13px Inter, system-ui, sans-serif';
      ctx.textAlign = goal === 'max' ? 'right' : 'left'; ctx.textBaseline = goal === 'max' ? 'bottom' : 'top';
      ctx.fillText((goal === 'max' ? 'max ' : 'min ') + cfg.fmtOut(best), goal === 'max' ? w - R - 4 : L + 6, Y(best) + (goal === 'max' ? -4 : 4));
      // curve
      ctx.save(); ctx.beginPath(); ctx.rect(L, T, w - L - R, h - T - B); ctx.clip();
      ctx.strokeStyle = C.a; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.beginPath();
      pts.forEach(([px, py], i) => i ? ctx.lineTo(X(px), Y(py)) : ctx.moveTo(X(px), Y(py)));
      ctx.stroke(); ctx.restore();
      // current point
      ctx.setLineDash([4, 4]); ctx.strokeStyle = C.b; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(x), h - B); ctx.lineTo(X(x), Y(y)); ctx.lineTo(L, Y(y)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = C.b; ctx.strokeStyle = C.bg; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(X(x), Y(y), 8, 0, 7); ctx.fill(); ctx.stroke();
    }

    let x = +slider.value;
    function update() {
      const C = colors(), y = cfg.f(x);
      inVal.textContent = cfg.fmtIn(x);
      outVal.textContent = cfg.fmtOut(y);
      const ratio = goal === 'max' ? (y - gLo) / (best - gLo) : best / y;
      meter.firstElementChild.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
      meter.classList.toggle('hit', Math.abs(y - best) <= Math.abs(best) * 0.002);
      const s = fit(sceneC);
      cfg.draw(s.ctx, s.w, s.h, x, C, y);
      drawGraph(x, y, C);
    }
    slider.addEventListener('input', () => { x = +slider.value; stop(); update(); });

    // Play: sweep the slider back and forth
    let raf = null, dir = 1, last = 0;
    function tick(t) {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
      x += dir * (cfg.max - cfg.min) * dt / (cfg.sweep || 6);
      if (x >= cfg.max) { x = cfg.max; dir = -1; }
      if (x <= cfg.min) { x = cfg.min; dir = 1; }
      slider.value = x; update();
      raf = requestAnimationFrame(tick);
    }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = null; last = 0; play.textContent = 'Play'; }
    play.addEventListener('click', () => {
      if (raf) return stop();
      play.textContent = 'Pause'; raf = requestAnimationFrame(tick);
    });
    document.getElementById('reset').addEventListener('click', () => { stop(); x = cfg.start; slider.value = x; update(); });

    new ResizeObserver(update).observe(sceneC);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', update);
    update();
  }

  // small drawing helpers for scenes
  function label(ctx, text, x, y, color, opts = {}) {
    ctx.font = (opts.weight || 600) + ' ' + (opts.size || 14) + 'px Inter, system-ui, sans-serif';
    ctx.textAlign = opts.align || 'center'; ctx.textBaseline = opts.base || 'middle';
    if (opts.halo) { ctx.lineWidth = 4; ctx.strokeStyle = opts.halo; ctx.lineJoin = 'round'; ctx.strokeText(text, x, y); }
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function arrow(ctx, x1, y1, x2, y2, color, head = 8) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    ctx.strokeStyle = color; ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(a - 0.4), y2 - head * Math.sin(a - 0.4));
    ctx.lineTo(x2 - head * Math.cos(a + 0.4), y2 - head * Math.sin(a + 0.4)); ctx.closePath(); ctx.fill();
  }
  return { init, label, arrow };
})();
