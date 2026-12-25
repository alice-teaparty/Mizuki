// The original tea party's stars, card suits and drifting dots, timed in seconds.
(() => {
  const root = document.documentElement;
  const canvas = document.getElementById('wonderland-canvas');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  let width, height, request = 0, last = 0, particles = [], palette;
  function updatePalette() {
    const hue = Number(getComputedStyle(root).getPropertyValue('--hue'));
    palette = root.classList.contains('dark')
      ? { primary: `oklch(.79 .12 ${hue})`, gold: '#efc588', rose: '#d25463' }
      : { primary: `oklch(.65 .16 ${hue})`, gold: 'hsl(38 86% 56%)', rose: 'hsl(342 74% 64%)' };
  }

  const SUITS = ["♥", "♦", "♠", "♣"];
  const makeParticle = (randomY = false) => {
    const roll = Math.random();
    const kind = roll < 0.56 ? "star" : roll < 0.82 ? "suit" : "dot";
    return {
      kind,
      suit: SUITS[Math.floor(Math.random() * SUITS.length)],
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + 18,
      r: kind === "star" ? 4.5 + Math.random() * 4.5 : kind === "suit" ? 9 + Math.random() * 5 : 2 + Math.random() * 2.5,
      vx: (Math.random() - 0.5) * 0.35,
      vy: -(0.28 + Math.random() * 0.45),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.015,
      phase: Math.random() * Math.PI * 2,
      twinkle: 0.02 + Math.random() * 0.025,
      isGold: Math.random() < 0.48,
    };
  };

  const drawFourStar = (r) => {
    const inner = r * 0.3;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const dist = i % 2 === 0 ? r : inner;
      const px = Math.cos(ang) * dist;
      const py = Math.sin(ang) * dist;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };  const drawParticle = (p, pal) => {
    const pulse = 0.3 + 0.42 * (0.5 + 0.5 * Math.sin(p.phase));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.kind === "suit" ? pulse * 0.52 : pulse * 0.78;
    if (p.kind === "star") {
      ctx.fillStyle = p.isGold ? pal.gold : pal.primary;
      drawFourStar(p.r);
    } else if (p.kind === "suit") {
      ctx.fillStyle = p.suit === "♥" || p.suit === "♦" ? pal.rose : pal.primary;
      ctx.font = `${Math.round(p.r)}px serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.suit, 0, 0);
    } else {
      ctx.fillStyle = p.isGold ? pal.gold : pal.primary;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    width = innerWidth;
    height = innerHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    particles = Array.from({length: width < 768 ? 14 : 24}, () => makeParticle(true));
  }
  function tick(time) {
    request = requestAnimationFrame(tick);
    if (time - last < 1000 / 30) return;
    const dt = Math.min(3, (time - last) * .044);
    last = time;
    ctx.clearRect(0, 0, width, height);
    for (const p of particles) {
      p.phase += p.twinkle * dt;
      p.x += (p.vx + Math.sin(p.phase * .7) * .25) * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.y < -24 || p.x < -30 || p.x > width + 30) Object.assign(p, makeParticle(false));
      drawParticle(p, palette);
    }
  }
  function sync() {
    const off = root.classList.contains('still') || document.hidden ||
      document.body.classList.contains('zen-mode') || document.querySelector('.through') != null;
    canvas.hidden = off;
    if (off && request) {
      cancelAnimationFrame(request);
      request = 0;
      ctx.clearRect(0, 0, width, height);
    }
    if (!off && !request) {
      last = performance.now();
      request = requestAnimationFrame(tick);
    }
  }
  updatePalette();
  resize();
  window.addEventListener('resize', resize, {passive:true});
  window.addEventListener('tea:palette', updatePalette);
  window.addEventListener('tea:motion', sync);
  window.addEventListener('tea:page', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
})();
