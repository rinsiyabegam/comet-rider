(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const bestEl = document.getElementById("bestValue");
  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlayTitle");
  const overlaySubtitleEl = document.getElementById("overlaySubtitle");
  const startBtn = document.getElementById("startBtn");

  const LOGICAL_WIDTH = 800;
  const LOGICAL_HEIGHT = 600;
  const BEST_SCORE_KEY = "comet_rider_best_score";

  const state = {
    mode: "menu", // "menu" | "playing" | "paused" | "gameover"
    score: 0,
    best: Number(localStorage.getItem(BEST_SCORE_KEY) || 0),
    elapsed: 0,
    lastTime: 0,
    rafId: null,
  };

  bestEl.textContent = Math.floor(state.best);

  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    pointerActive: false,
    pointerX: 180,
    pointerY: LOGICAL_HEIGHT / 2,
  };

  const player = {
    x: 180,
    y: LOGICAL_HEIGHT / 2,
    vx: 0,
    vy: 0,
    radius: 14,
    accel: 1800,
    maxSpeed: 380,
    drag: 0.88,
  };

  const stars = createStars(120);
  const trail = [];

  function createStars(count) {
    const tints = [
      "226, 232, 240", // cool white
      "186, 230, 253", // pale blue
      "254, 240, 138", // warm gold
      "167, 243, 208", // soft mint
    ];
    return Array.from({ length: count }, () => ({
      x: Math.random() * LOGICAL_WIDTH,
      y: Math.random() * LOGICAL_HEIGHT,
      size: 0.7 + Math.random() * 2.1,
      speed: 35 + Math.random() * 145,
      baseAlpha: 0.28 + Math.random() * 0.65,
      twinkleSpeed: 1.5 + Math.random() * 3.5,
      twinklePhase: Math.random() * Math.PI * 2,
      color: tints[Math.floor(Math.random() * tints.length)],
    }));
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setOverlay(visible, title = "COMET RIDER", subtitle = "", buttonText = "Launch") {
    overlayTitleEl.textContent = title;
    overlaySubtitleEl.textContent = subtitle;
    startBtn.textContent = buttonText;
    overlayEl.classList.toggle("hidden", !visible);
  }

  function resetGame() {
    state.score = 0;
    state.elapsed = 0;
    player.x = 180;
    player.y = LOGICAL_HEIGHT / 2;
    player.vx = 0;
    player.vy = 0;
    trail.length = 0;
    scoreEl.textContent = "0";
  }

  function startGame() {
    resetGame();
    state.mode = "playing";
    state.lastTime = performance.now();
    setOverlay(false);
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      setOverlay(true, "PAUSED", "Press P or click Resume to continue riding.", "Resume");
    } else if (state.mode === "paused") {
      state.mode = "playing";
      state.lastTime = performance.now();
      setOverlay(false);
    }
  }

  function updateStars(dt, speedMultiplier = 1) {
    for (const star of stars) {
      star.x -= star.speed * speedMultiplier * dt;
      if (star.x < -4) {
        star.x = LOGICAL_WIDTH + Math.random() * 20;
        star.y = Math.random() * LOGICAL_HEIGHT;
      }
    }
  }

  function updatePlayer(dt) {
    let ax = 0;
    let ay = 0;

    if (input.up) ay -= 1;
    if (input.down) ay += 1;
    if (input.left) ax -= 1;
    if (input.right) ax += 1;

    if (ax !== 0 || ay !== 0) {
      const len = Math.hypot(ax, ay);
      player.vx += (ax / len) * player.accel * dt;
      player.vy += (ay / len) * player.accel * dt;
    } else if (input.pointerActive) {
      const dx = input.pointerX - player.x;
      const dy = input.pointerY - player.y;
      player.vx += dx * 8 * dt;
      player.vy += dy * 8 * dt;
    }

    const damping = Math.pow(player.drag, dt * 60);
    player.vx *= damping;
    player.vy *= damping;

    const speed = Math.hypot(player.vx, player.vy);
    if (speed > player.maxSpeed) {
      player.vx = (player.vx / speed) * player.maxSpeed;
      player.vy = (player.vy / speed) * player.maxSpeed;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    const pad = player.radius + 8;
    if (player.x < pad) {
      player.x = pad;
      player.vx = Math.max(0, player.vx);
    } else if (player.x > LOGICAL_WIDTH - pad) {
      player.x = LOGICAL_WIDTH - pad;
      player.vx = Math.min(0, player.vx);
    }

    if (player.y < pad) {
      player.y = pad;
      player.vy = Math.max(0, player.vy);
    } else if (player.y > LOGICAL_HEIGHT - pad) {
      player.y = LOGICAL_HEIGHT - pad;
      player.vy = Math.min(0, player.vy);
    }
  }

  function updateTrail(dt) {
    trail.push({
      x: player.x - 10,
      y: player.y + (Math.random() - 0.5) * 6,
      size: 6 + Math.random() * 6,
      life: 0.45,
      maxLife: 0.45,
    });

    for (let i = trail.length - 1; i >= 0; i -= 1) {
      const p = trail[i];
      p.life -= dt;
      p.x -= 220 * dt;
      p.size *= Math.pow(0.94, dt * 60);
      if (p.life <= 0) {
        trail.splice(i, 1);
      }
    }
  }

  function update(dt) {
    const active = state.mode === "playing";
    updateStars(dt, active ? 1.35 : 0.45);

    if (!active) return;

    state.elapsed += dt;
    state.score += dt * 10;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(state.best)));
      bestEl.textContent = Math.floor(state.best);
    }
    scoreEl.textContent = Math.floor(state.score);

    updatePlayer(dt);
    updateTrail(dt);
  }

  function renderBackground() {
    const grad = ctx.createLinearGradient(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    grad.addColorStop(0, "#020513");
    grad.addColorStop(0.5, "#071029");
    grad.addColorStop(1, "#0d1638");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle nebula clouds
    const nebula1 = ctx.createRadialGradient(210, 160, 10, 210, 160, 260);
    nebula1.addColorStop(0, "rgba(56, 189, 248, 0.08)");
    nebula1.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = nebula1;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const nebula2 = ctx.createRadialGradient(610, 420, 10, 610, 420, 280);
    nebula2.addColorStop(0, "rgba(139, 92, 246, 0.09)");
    nebula2.addColorStop(1, "rgba(139, 92, 246, 0)");
    ctx.fillStyle = nebula2;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Twinkling stars
    const nowSec = state.lastTime / 1000;
    for (const star of stars) {
      const twinkle = 0.5 + 0.5 * Math.sin(nowSec * star.twinkleSpeed + star.twinklePhase);
      const alpha = star.baseAlpha * (0.4 + 0.6 * twinkle);
      ctx.fillStyle = `rgba(${star.color}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderTrail() {
    for (const p of trail) {
      const alpha = Math.max(0, p.life / p.maxLife);
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 1.4);
      grad.addColorStop(0, `rgba(251, 191, 36, ${alpha * 0.9})`);
      grad.addColorStop(0.45, `rgba(94, 234, 212, ${alpha * 0.6})`);
      grad.addColorStop(1, "rgba(94, 234, 212, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderPlayer() {
    const glow = ctx.createRadialGradient(
      player.x,
      player.y,
      2,
      player.x,
      player.y,
      player.radius * 2.4
    );
    glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    glow.addColorStop(0.35, "rgba(94, 234, 212, 0.7)");
    glow.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius * 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  function render() {
    renderBackground();
    renderTrail();
    renderPlayer();
  }

  const MAX_DT = 0.05;

  function loop(now) {
    const rawDt = (now - state.lastTime) / 1000;
    const dt = Math.min(Math.max(rawDt, 0), MAX_DT);
    state.lastTime = now;

    update(dt);
    render();
    state.rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (state.rafId !== null) return;
    state.lastTime = performance.now();
    state.rafId = requestAnimationFrame(loop);
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      state.lastTime = performance.now();
    }
  });

  function handleKey(event, isDown) {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
    }

    if (key === "arrowup" || key === "w") input.up = isDown;
    if (key === "arrowdown" || key === "s") input.down = isDown;
    if (key === "arrowleft" || key === "a") input.left = isDown;
    if (key === "arrowright" || key === "d") input.right = isDown;

    if (isDown && key === "p") {
      togglePause();
    } else if (isDown && key === "r" && (state.mode === "playing" || state.mode === "paused" || state.mode === "gameover")) {
      startGame();
    }
  }

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    input.pointerX = ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
    input.pointerY = ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT;
  }

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("keydown", (e) => handleKey(e, true));
  window.addEventListener("keyup", (e) => handleKey(e, false));

  canvas.addEventListener("pointerdown", (e) => {
    input.pointerActive = true;
    updatePointer(e);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (input.pointerActive) updatePointer(e);
  });
  window.addEventListener("pointerup", () => {
    input.pointerActive = false;
  });

  startBtn.addEventListener("click", () => {
    if (state.mode === "paused") {
      togglePause();
    } else {
      startGame();
    }
  });

  resizeCanvas();
  setOverlay(true, "COMET RIDER", "Steer through the cosmos with Arrow Keys, WASD, or Pointer.", "Launch");
  startLoop();
})();
