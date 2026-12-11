(async function startAutoReportCarousel() {
  const SLIDES = [
    {
      id: "batch",
      name: "Batch Live Report",
      url: "https://raw.githubusercontent.com/ext-ishvarikumar-collab/batchlivereport/refs/heads/main/btchlr.js",
      screenTimeSec: 120,    // 1 minute screen time
      apiCooldownMs: 28000  // Apne 30s loop se pehle extra call block karega
    },
    {
      id: "hourly",
      name: "Hourly Report",
      url: "https://raw.githubusercontent.com/ext-ishvarikumar-collab/batchlivereport/refs/heads/main/hourlylt.js",
      screenTimeSec: 120,   // 2 minutes screen time
      apiCooldownMs: 290000 // Apne 5m loop se pehle extra call block karega
    }
  ];

  if (window.__zpCarouselDestroy) {
    window.__zpCarouselDestroy();
  }

  // Inject 3D floating timer & button styles
  if (!document.getElementById("zp-carousel-3d-css")) {
    const style = document.createElement("style");
    style.id = "zp-carousel-3d-css";
    style.textContent = `
      #zp-carousel-hud {
        perspective: 900px;
      }
      .zp-3d-timer {
        transform: rotateX(8deg);
        box-shadow:
          0 4px 0 #0284c7,
          0 8px 16px rgba(0, 0, 0, 0.55),
          inset 0 1px 0 rgba(255, 255, 255, 0.35);
        text-shadow: 0 2px 4px rgba(0, 0, 0, 0.9);
      }
      .zp-3d-btn {
        transition: transform 0.08s ease, box-shadow 0.08s ease, filter 0.12s ease;
        user-select: none;
      }
      .zp-3d-btn:hover {
        filter: brightness(1.12);
      }
      .zp-3d-btn:active {
        transform: translateY(3px) !important;
        box-shadow: 0 1px 0 rgba(0, 0, 0, 0.6), 0 2px 5px rgba(0, 0, 0, 0.45) !important;
      }
    `;
    document.head.appendChild(style);
  }

  const origSetInterval = window.setInterval.bind(window);
  const origClearInterval = window.clearInterval.bind(window);
  const origSetTimeout = window.setTimeout.bind(window);
  const origClearTimeout = window.clearTimeout.bind(window);
  const origFetch = window.fetch.bind(window);

  const trackedIntervals = new Set();
  const trackedTimeouts = new Set();
  const apiLastSuccessMap = new Map();
  let activeBootSlide = null;

  window.setInterval = function (fn, delay, ...args) {
    const id = origSetInterval(fn, delay, ...args);
    trackedIntervals.add(id);
    return id;
  };
  window.clearInterval = function (id) {
    trackedIntervals.delete(id);
    return origClearInterval(id);
  };
  window.setTimeout = function (fn, delay, ...args) {
    const id = origSetTimeout(fn, delay, ...args);
    trackedTimeouts.add(id);
    return id;
  };
  window.clearTimeout = function (id) {
    trackedTimeouts.delete(id);
    return origClearTimeout(id);
  };

  // Strict API Cooldown Guard: Ek link ka API uske timeframe se pehle dobara hit nahi hoga
  window.fetch = async function (input, init) {
    const reqUrl = typeof input === "string" ? input : (input && input.url) || "";
    const method = ((init && init.method) || (typeof input === "object" && input.method) || "GET").toUpperCase();

    if (method === "POST" || reqUrl.includes("/api/")) {
      const now = Date.now();
      const cooldown = activeBootSlide ? activeBootSlide.apiCooldownMs : 28000;
      const lastHit = apiLastSuccessMap.get(reqUrl) || 0;

      if (now - lastHit < cooldown) {
        return new Response(JSON.stringify({ skipped: true }), {
          status: 304,
          statusText: "Not Modified (Cooldown Active)"
        });
      }
      apiLastSuccessMap.set(reqUrl, now);
    }

    return origFetch(input, init);
  };

  // Real-Physics Gravitational Shatter Explosion Overlay
  function triggerGravitationalShatterExplosion(themeType) {
    return new Promise((resolve) => {
      document.getElementById("zp-shatter-canvas")?.remove();

      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const canvas = document.createElement("canvas");
      canvas.id = "zp-shatter-canvas";
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.cssText = [
        "position: fixed",
        "inset: 0",
        "width: 100vw",
        "height: 100vh",
        "z-index: 2147483646",
        "pointer-events: none"
      ].join("; ");
      document.body.appendChild(canvas);

      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);

      const cx = W * (0.45 + Math.random() * 0.1);
      const cy = H * (0.42 + Math.random() * 0.12);

      const palettes =
        themeType === "batch"
          ? ["#0f172a", "#1e293b", "#1e3a8a", "#312e81", "#4c1d95", "#0284c7", "#f8fafc"]
          : ["#e0f2fe", "#bae6fd", "#ffffff", "#dbeafe", "#1d4ed8", "#7c3aed", "#be123c"];

      const cols = 10;
      const rows = 6;
      const cellW = W / cols;
      const cellH = H / rows;
      const grid = [];

      for (let r = 0; r <= rows; r++) {
        const rowPts = [];
        for (let c = 0; c <= cols; c++) {
          const isEdgeX = c === 0 || c === cols;
          const isEdgeY = r === 0 || r === rows;
          const jitterX = isEdgeX ? 0 : (Math.random() - 0.5) * cellW * 0.65;
          const jitterY = isEdgeY ? 0 : (Math.random() - 0.5) * cellH * 0.65;
          rowPts.push({
            x: c * cellW + jitterX,
            y: r * cellH + jitterY
          });
        }
        grid.push(rowPts);
      }

      const shards = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const p00 = grid[r][c];
          const p10 = grid[r][c + 1];
          const p01 = grid[r + 1][c];
          const p11 = grid[r + 1][c + 1];

          const tris =
            Math.random() > 0.5
              ? [
                  [p00, p10, p11],
                  [p00, p11, p01]
                ]
              : [
                  [p00, p10, p01],
                  [p10, p11, p01]
                ];

          tris.forEach((pts) => {
            const mx = (pts[0].x + pts[1].x + pts[2].x) / 3;
            const my = (pts[0].y + pts[1].y + pts[2].y) / 3;
            const dx = mx - cx;
            const dy = my - cy;
            const dist = Math.max(Math.hypot(dx, dy), 25);
            const angle = Math.atan2(dy, dx);
            const blastForce = Math.min(26, 2600 / dist + 4 + Math.random() * 6);

            shards.push({
              localPts: pts.map((p) => ({ x: p.x - mx, y: p.y - my })),
              x: mx,
              y: my,
              vx: Math.cos(angle) * blastForce + (Math.random() - 0.5) * 4,
              vy: Math.sin(angle) * blastForce - (3.5 + Math.random() * 5.5),
              rot: 0,
              vRot: (Math.random() - 0.5) * 0.24,
              scale: 1,
              vScale: (Math.random() - 0.5) * 0.008,
              color: palettes[Math.floor(Math.random() * palettes.length)],
              alpha: 1,
              delayFrames: Math.floor((dist / Math.max(W, H)) * 7)
            });
          });
        }
      }

      const sparks = Array.from({ length: 65 }, () => {
        const a = Math.random() * Math.PI * 2;
        const spd = 6 + Math.random() * 22;
        return {
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 3,
          size: 2 + Math.random() * 4,
          color: Math.random() > 0.4 ? "#facc15" : "#38bdf8",
          alpha: 1
        };
      });

      let frame = 0;
      const totalFrames = 64;
      const gravity = 0.72;
      const airDrag = 0.985;
      let screenSwapped = false;

      function animate() {
        frame += 1;
        ctx.clearRect(0, 0, W, H);

        if (frame <= 8) {
          const flashAlpha = Math.max(0, (8 - frame) / 8) * 0.65;
          const grad = ctx.createRadialGradient(cx, cy, 5, cx, cy, Math.max(W, H) * 0.65);
          grad.addColorStop(0, "rgba(255, 255, 255, " + flashAlpha + ")");
          grad.addColorStop(0.35, "rgba(56, 189, 248, " + flashAlpha * 0.75 + ")");
          grad.addColorStop(0.7, "rgba(239, 68, 68, " + flashAlpha * 0.45 + ")");
          grad.addColorStop(1, "rgba(15, 23, 42, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, W, H);

          ctx.beginPath();
          ctx.arc(cx, cy, frame * 65, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255, 255, 255, " + flashAlpha + ")";
          ctx.lineWidth = 4;
          ctx.stroke();
        }

        if (frame === 5 && !screenSwapped) {
          screenSwapped = true;
          resolve();
        }

        for (let i = 0; i < shards.length; i++) {
          const s = shards[i];
          if (frame >= s.delayFrames) {
            s.vx *= airDrag;
            s.vy = s.vy * airDrag + gravity;
            s.x += s.vx;
            s.y += s.vy;
            s.rot += s.vRot;
            s.scale = Math.max(0.4, s.scale + s.vScale);
            if (frame > totalFrames - 22) {
              s.alpha = Math.max(0, s.alpha - 0.048);
            }
          }

          if (s.alpha <= 0) continue;

          ctx.save();
          ctx.globalAlpha = s.alpha;
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rot);
          ctx.scale(s.scale, s.scale);

          ctx.beginPath();
          ctx.moveTo(s.localPts[0].x, s.localPts[0].y);
          ctx.lineTo(s.localPts[1].x, s.localPts[1].y);
          ctx.lineTo(s.localPts[2].x, s.localPts[2].y);
          ctx.closePath();

          ctx.fillStyle = s.color;
          ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = 6;
          ctx.fill();

          ctx.lineWidth = 1.2;
          ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
          ctx.stroke();
          ctx.restore();
        }

        for (let i = 0; i < sparks.length; i++) {
          const p = sparks[i];
          p.vx *= 0.96;
          p.vy = p.vy * 0.96 + gravity * 0.65;
          p.x += p.vx;
          p.y += p.vy;
          p.alpha = Math.max(0, p.alpha - 0.022);
          if (p.alpha <= 0) continue;

          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (frame < totalFrames) {
          requestAnimationFrame(animate);
        } else {
          canvas.remove();
        }
      }

      requestAnimationFrame(animate);
    });
  }

  const slideStates = SLIDES.map((s) => ({
    ...s,
    initialized: false,
    elements: []
  }));

  function setSlideVisibility(targetIdx) {
    slideStates.forEach((st, idx) => {
      const shouldShow = idx === targetIdx;
      st.elements.forEach((el) => {
        if (!el || !el.style) return;
        if (shouldShow) {
          el.style.display = el.dataset.zpOrigDisplay || "flex";
          el.style.visibility = "visible";
          el.style.pointerEvents = "auto";
        } else {
          if (el.style.display && el.style.display !== "none") {
            el.dataset.zpOrigDisplay = el.style.display;
          }
          el.style.display = "none";
          el.style.visibility = "hidden";
          el.style.pointerEvents = "none";
        }
      });
    });
  }

  async function ensureSlideInitialized(idx) {
    const st = slideStates[idx];
    if (st.initialized) return;

    const beforeChildren = new Set(Array.from(document.body.children));
    activeBootSlide = st;

    try {
      const res = await origFetch(st.url + "?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load " + st.url);
      const code = await res.text();

      const runner = new Function(code);
      await runner();

      Array.from(document.body.children).forEach((el) => {
        if (!beforeChildren.has(el) && el.id !== "zp-carousel-hud" && el.id !== "zp-shatter-canvas") {
          if (!el.dataset.zpOrigDisplay) {
            el.dataset.zpOrigDisplay = window.getComputedStyle(el).display || "flex";
          }
          st.elements.push(el);
        }
      });

      st.initialized = true;
    } catch (err) {
      console.error("[AutoCarousel] Init error for " + st.name + ":", err);
    } finally {
      activeBootSlide = null;
    }
  }

  // Container-less Top-Center Floating 3D Controls (No Outer Box/Background)
  document.getElementById("zp-carousel-hud")?.remove();
  const hud = document.createElement("div");
  hud.id = "zp-carousel-hud";
  hud.style.cssText = [
    "position: fixed",
    "top: 12px",
    "left: 50%",
    "transform: translateX(-50%)",
    "z-index: 2147483647",
    "display: flex",
    "align-items: center",
    "gap: 10px",
    "background: transparent",
    "border: none",
    "box-shadow: none",
    "padding: 0",
    "pointer-events: none",
    'font-family: "Inter", "Segoe UI", system-ui, sans-serif',
    "font-size: 13px",
    "font-weight: 800"
  ].join("; ");

  hud.innerHTML =
    '<span id="zp-hud-label" style="color:#ffffff; letter-spacing:0.3px; text-shadow:0 1px 4px rgba(0,0,0,0.95), 0 0 8px rgba(15,23,42,0.9);">Loading...</span>' +
    // 3D Floating Timer Pill
    '<div class="zp-3d-timer" style="pointer-events:auto; display:inline-flex; align-items:center; gap:6px; padding:4px 12px; border-radius:10px; background:linear-gradient(180deg, #0f172a 0%, #020617 100%); border:1.5px solid #38bdf8;">' +
    '<span style="font-size:13px;">⏱</span>' +
    '<span id="zp-hud-timer" style="color:#4ade80; font-size:15px; font-weight:900; font-variant-numeric:tabular-nums; letter-spacing:0.6px;">01:00</span>' +
    "</div>" +
    // 3D Pause / Play Symbol Button (⏸ / ▶)
    '<button id="zp-hud-pause" class="zp-3d-btn" title="Pause / Resume" style="pointer-events:auto; width:34px; height:32px; border-radius:9px; border:1.5px solid #fde047; background:linear-gradient(180deg, #eab308 0%, #a16207 100%); color:#090d16; font-size:15px; font-weight:900; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 4px 0 #713f12, 0 6px 12px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.5);">⏸</button>' +
    // 3D Next Symbol Button (⏭)
    '<button id="zp-hud-next" class="zp-3d-btn" title="Next Report" style="pointer-events:auto; width:34px; height:32px; border-radius:9px; border:1.5px solid #93c5fd; background:linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%); color:#ffffff; font-size:15px; font-weight:900; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 4px 0 #1e3a8a, 0 6px 12px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.45);">⏭</button>' +
    // 3D Close Button (✕)
    '<button id="zp-hud-stop" class="zp-3d-btn" title="Close All" style="pointer-events:auto; width:32px; height:32px; border-radius:9px; border:1.5px solid #fda4af; background:linear-gradient(180deg, #ef4444 0%, #991b1b 100%); color:#ffffff; font-size:13px; font-weight:900; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 4px 0 #7f1d1d, 0 6px 12px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.4);">✕</button>';

  document.body.appendChild(hud);

  let currentIdx = 0;
  let secondsLeft = SLIDES[0].screenTimeSec;
  let isPaused = false;
  let isSwitching = false;

  function updateHud() {
    const labelEl = document.getElementById("zp-hud-label");
    const timerEl = document.getElementById("zp-hud-timer");
    const pauseBtn = document.getElementById("zp-hud-pause");
    if (!labelEl || !timerEl) return;

    const s = slideStates[currentIdx];
    labelEl.textContent = "[" + (currentIdx + 1) + "/" + slideStates.length + "] " + s.name;

    const m = Math.floor(secondsLeft / 60);
    const rem = secondsLeft % 60;
    timerEl.textContent = String(m).padStart(2, "0") + ":" + String(rem).padStart(2, "0");

    if (isPaused) {
      timerEl.style.color = "#facc15";
      if (pauseBtn) {
        pauseBtn.textContent = "▶";
        pauseBtn.style.background = "linear-gradient(180deg, #22c55e 0%, #15803d 100%)";
        pauseBtn.style.borderColor = "#86efac";
        pauseBtn.style.color = "#ffffff";
        pauseBtn.style.boxShadow = "0 4px 0 #14532d, 0 6px 12px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.45)";
      }
    } else {
      timerEl.style.color = secondsLeft <= 10 ? "#fb7185" : "#4ade80";
      if (pauseBtn) {
        pauseBtn.textContent = "⏸";
        pauseBtn.style.background = "linear-gradient(180deg, #eab308 0%, #a16207 100%)";
        pauseBtn.style.borderColor = "#fde047";
        pauseBtn.style.color = "#090d16";
        pauseBtn.style.boxShadow = "0 4px 0 #713f12, 0 6px 12px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.5)";
      }
    }
  }

  async function showSlide(idx, withExplosion) {
    if (isSwitching) return;
    isSwitching = true;
    try {
      const prevTheme = slideStates[currentIdx].id;

      if (!slideStates[idx].initialized) {
        await ensureSlideInitialized(idx);
        setSlideVisibility(currentIdx);
      }

      if (withExplosion) {
        await triggerGravitationalShatterExplosion(prevTheme);
      }

      currentIdx = idx;
      secondsLeft = slideStates[idx].screenTimeSec;
      setSlideVisibility(idx);
      updateHud();
    } finally {
      isSwitching = false;
      updateHud();
    }
  }

  const masterTicker = origSetInterval(async function () {
    if (isPaused || isSwitching) return;
    secondsLeft -= 1;
    if (secondsLeft <= 0) {
      const nextIdx = (currentIdx + 1) % slideStates.length;
      await showSlide(nextIdx, true);
    } else {
      updateHud();
    }
  }, 1000);

  document.getElementById("zp-hud-next").onclick = async function () {
    const nextIdx = (currentIdx + 1) % slideStates.length;
    await showSlide(nextIdx, true);
  };

  document.getElementById("zp-hud-pause").onclick = function () {
    isPaused = !isPaused;
    updateHud();
  };

  window.__zpCarouselDestroy = function () {
    origClearInterval(masterTicker);
    trackedIntervals.forEach((id) => origClearInterval(id));
    trackedIntervals.clear();
    trackedTimeouts.forEach((id) => origClearTimeout(id));
    trackedTimeouts.clear();

    if (window.__zpOpsTimer) {
      origClearInterval(window.__zpOpsTimer);
      window.__zpOpsTimer = null;
    }
    if (window.__zpBatchTimer) {
      origClearInterval(window.__zpBatchTimer);
      window.__zpBatchTimer = null;
    }

    slideStates.forEach((st) => {
      st.elements.forEach((el) => el && el.remove());
      st.elements = [];
    });

    document.getElementById("zp-shatter-canvas")?.remove();
    document.getElementById("zp-carousel-3d-css")?.remove();
    window.setInterval = origSetInterval;
    window.clearInterval = origClearInterval;
    window.setTimeout = origSetTimeout;
    window.clearTimeout = origClearTimeout;
    window.fetch = origFetch;

    hud.remove();
    delete window.__zpCarouselDestroy;
  };

  document.getElementById("zp-hud-stop").onclick = function () {
    window.__zpCarouselDestroy();
  };

  // Start immediately with Slide 1 (btchlr.js for 1 min)
  await showSlide(0, false);
})();
