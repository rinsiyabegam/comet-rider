(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const levelEl = document.getElementById("levelValue");
  const samplesEl = document.getElementById("samplesValue");
  const timeEl = document.getElementById("timeValue");
  const bestEl = document.getElementById("bestValue");
  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlayTitle");
  const overlaySubtitleEl = document.getElementById("overlaySubtitle");
  const overlayInstructionsEl = document.getElementById("overlayInstructions");
  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");

  const LOGICAL_WIDTH = 800;
  const LOGICAL_HEIGHT = 600;
  const BEST_SCORE_KEY = "comet_rider_best_score";

  const state = {
    mode: "menu", // "menu" | "playing" | "paused" | "gameover"
    score: 0,
    level: 1,
    samplesCollected: 0,
    best: Number(localStorage.getItem(BEST_SCORE_KEY) || 0),
    elapsed: 0,
    timeRemaining: null,
    lastTime: 0,
    rafId: null,
  };

  function formatTime(seconds) {
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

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
    slowTimer: 0,
  };

  const stars = createStars(120);
  const trail = [];
  const samples = [];
  const blockers = [];
  const SLOW_DURATION = 2.0;
  const SLOW_MULTIPLIER = 0.42;
  const LEVEL_1_TOTAL_SAMPLES = 10;
  const LEVEL_1_TARGET = 8;
  const SAMPLE_RADIUS = 11;
  const SAMPLE_MARGIN = 48;

  function getLevelConfig(level) {
    if (level === 1) {
      return { total: LEVEL_1_TOTAL_SAMPLES, target: LEVEL_1_TARGET, blockerCount: 0, timeLimit: null };
    }
    if (level === 2) {
      return { total: 15, target: 12, blockerCount: 3, timeLimit: 90 };
    }
    const total = Math.min(20, 15 + (level - 2) * 2);
    const target = Math.min(total, 12 + (level - 2) * 2);
    return { total, target, blockerCount: 3, timeLimit: 90 };
  }

  function spawnBlockers(count) {
    blockers.length = 0;
    for (let i = 0; i < count; i += 1) {
      let x = LOGICAL_WIDTH * 0.65;
      let y = LOGICAL_HEIGHT * (0.25 + i * 0.25);

      for (let attempt = 0; attempt < 20; attempt += 1) {
        const cx = 140 + Math.random() * (LOGICAL_WIDTH - 220);
        const cy = 70 + Math.random() * (LOGICAL_HEIGHT - 140);
        if (Math.hypot(cx - player.x, cy - player.y) >= 150) {
          x = cx;
          y = cy;
          break;
        }
      }

      const angle = Math.random() * Math.PI * 2;
      const speed = 75 + Math.random() * 55;
      blockers.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 20,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 1.1),
      });
    }
  }

  function updateBlockers(dt) {
    for (const b of blockers) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rotation += b.rotSpeed * dt;

      const pad = b.radius + 8;
      if (b.x < pad) {
        b.x = pad;
        b.vx = Math.abs(b.vx);
      } else if (b.x > LOGICAL_WIDTH - pad) {
        b.x = LOGICAL_WIDTH - pad;
        b.vx = -Math.abs(b.vx);
      }

      if (b.y < pad) {
        b.y = pad;
        b.vy = Math.abs(b.vy);
      } else if (b.y > LOGICAL_HEIGHT - pad) {
        b.y = LOGICAL_HEIGHT - pad;
        b.vy = -Math.abs(b.vy);
      }

      const dist = Math.hypot(player.x - b.x, player.y - b.y);
      if (dist <= player.radius + b.radius) {
        player.slowTimer = SLOW_DURATION;
      }
    }
  }

  function renderBlockers() {
    for (const b of blockers) {
      // Crimson warning aura
      const aura = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.radius * 1.9);
      aura.addColorStop(0, "rgba(248, 113, 113, 0.55)");
      aura.addColorStop(0.55, "rgba(239, 68, 68, 0.2)");
      aura.addColorStop(1, "rgba(239, 68, 68, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rotation);

      // Rotating spiked ring body
      ctx.fillStyle = "#7f1d1d";
      ctx.strokeStyle = "#f87171";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i += 1) {
        const r = i % 2 === 0 ? b.radius : b.radius * 0.68;
        const a = (i / (spikes * 2)) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing core
      ctx.fillStyle = "#fca5a5";
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 0.32, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function spawnSample() {
    const colors = [
      { glow: "56, 189, 248", core: "#e0f2fe" }, // cyan crystal
      { glow: "192, 132, 252", core: "#f3e8ff" }, // violet shard
      { glow: "52, 211, 153", core: "#d1fae5" }, // emerald core
      { glow: "251, 191, 36", core: "#fef3c7" }, // solar amber
    ];

    let x = LOGICAL_WIDTH / 2;
    let y = LOGICAL_HEIGHT / 2;

    for (let attempt = 0; attempt < 20; attempt += 1) {
      const candidateX =
        SAMPLE_MARGIN + Math.random() * (LOGICAL_WIDTH - SAMPLE_MARGIN * 2);
      const candidateY =
        SAMPLE_MARGIN + Math.random() * (LOGICAL_HEIGHT - SAMPLE_MARGIN * 2);

      const farFromPlayer =
        Math.hypot(candidateX - player.x, candidateY - player.y) >= 85;
      const farFromOthers = samples.every(
        (s) => Math.hypot(candidateX - s.x, candidateY - s.y) >= 70
      );

      x = candidateX;
      y = candidateY;
      if (farFromPlayer && farFromOthers) break;
    }

    const palette = colors[Math.floor(Math.random() * colors.length)];
    samples.push({
      x,
      y,
      radius: SAMPLE_RADIUS,
      phase: Math.random() * Math.PI * 2,
      palette,
    });
  }

  function updateSamples(dt) {
    for (let i = samples.length - 1; i >= 0; i -= 1) {
      const s = samples[i];
      s.phase += dt * 3;

      const dist = Math.hypot(player.x - s.x, player.y - s.y);
      if (dist <= player.radius + s.radius + 4) {
        const config = getLevelConfig(state.level);
        samples.splice(i, 1);
        state.samplesCollected += 1;
        state.score += 10;
        if (state.score > state.best) {
          state.best = state.score;
          localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(state.best)));
          bestEl.textContent = Math.floor(state.best);
        }
        scoreEl.textContent = Math.floor(state.score);
        levelEl.textContent = state.level;
        samplesEl.textContent = `${state.samplesCollected}/${config.target}`;

        // Sparkle burst on collection
        for (let j = 0; j < 8; j += 1) {
          trail.push({
            x: s.x + (Math.random() - 0.5) * 14,
            y: s.y + (Math.random() - 0.5) * 14,
            size: 7 + Math.random() * 6,
            life: 0.4 + Math.random() * 0.25,
            maxLife: 0.65,
          });
        }

        if (state.samplesCollected >= config.target) {
          state.mode = "victory";
          setOverlay(
            true,
            `LEVEL ${state.level} COMPLETE!`,
            `Collected ${state.samplesCollected}/${config.target} samples in ${formatTime(state.elapsed)} • Score: ${Math.floor(state.score)}`,
            "Next Level"
          );
          return;
        }
      }
    }
  }

  function renderSamples() {
    for (const s of samples) {
      const pulse = 1 + 0.16 * Math.sin(s.phase);
      const bobY = Math.sin(s.phase * 0.9) * 3;
      const y = s.y + bobY;

      // Outer pulsing glow
      const aura = ctx.createRadialGradient(s.x, y, 2, s.x, y, s.radius * 2.8 * pulse);
      aura.addColorStop(0, `rgba(${s.palette.glow}, 0.85)`);
      aura.addColorStop(0.45, `rgba(${s.palette.glow}, 0.3)`);
      aura.addColorStop(1, `rgba(${s.palette.glow}, 0)`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(s.x, y, s.radius * 2.8 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Orbiting halo ring
      ctx.save();
      ctx.translate(s.x, y);
      ctx.rotate(s.phase * 0.7);
      ctx.strokeStyle = `rgba(${s.palette.glow}, 0.75)`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.radius * 1.45, s.radius * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Diamond crystal core
      ctx.save();
      ctx.translate(s.x, y);
      ctx.rotate(s.phase * 0.35);
      ctx.fillStyle = s.palette.core;
      ctx.beginPath();
      ctx.moveTo(0, -s.radius * 0.85);
      ctx.lineTo(s.radius * 0.7, 0);
      ctx.lineTo(0, s.radius * 0.85);
      ctx.lineTo(-s.radius * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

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

  function setOverlay(
    visible,
    title = "COMET RIDER",
    subtitle = "",
    buttonText = "Play",
    showInstructions = false
  ) {
    overlayTitleEl.textContent = title;
    overlaySubtitleEl.textContent = subtitle;
    startBtn.textContent = buttonText;
    overlayInstructionsEl.classList.toggle("hidden", !showInstructions);
    overlayEl.classList.toggle("hidden", !visible);
  }

  function setupLevel(level, resetScore = false) {
    const config = getLevelConfig(level);
    state.level = level;
    if (resetScore) state.score = 0;
    state.samplesCollected = 0;
    state.elapsed = 0;
    state.timeRemaining = config.timeLimit;
    player.x = 180;
    player.y = LOGICAL_HEIGHT / 2;
    player.vx = 0;
    player.vy = 0;
    player.slowTimer = 0;
    trail.length = 0;
    samples.length = 0;
    for (let i = 0; i < config.total; i += 1) {
      spawnSample();
    }
    spawnBlockers(config.blockerCount);
    scoreEl.textContent = Math.floor(state.score);
    levelEl.textContent = String(state.level);
    samplesEl.textContent = `0/${config.target}`;
    timeEl.textContent =
      config.timeLimit !== null ? formatTime(config.timeLimit) : "00:00";
  }

  function resetGame() {
    setupLevel(1, true);
  }

  function startNextLevel() {
    setupLevel(state.level + 1, false);
    state.mode = "playing";
    state.lastTime = performance.now();
    setOverlay(false);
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
      setOverlay(true, "PAUSED", "Press Space, P, or click Resume to continue riding.", "Resume");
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

    if (player.slowTimer > 0) {
      player.slowTimer = Math.max(0, player.slowTimer - dt);
    }
    const speedLimit = player.slowTimer > 0 ? player.maxSpeed * SLOW_MULTIPLIER : player.maxSpeed;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > speedLimit) {
      player.vx = (player.vx / speed) * speedLimit;
      player.vy = (player.vy / speed) * speedLimit;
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
    if (state.timeRemaining !== null) {
      state.timeRemaining -= dt;
      if (state.timeRemaining <= 0) {
        state.timeRemaining = 0;
        timeEl.textContent = "00:00";
        state.mode = "gameover";
        const config = getLevelConfig(state.level);
        setOverlay(
          true,
          "TIME'S UP!",
          `Collected ${state.samplesCollected}/${config.target} samples • Score: ${Math.floor(state.score)}`,
          "Retry"
        );
        return;
      }
      timeEl.textContent = formatTime(state.timeRemaining);
    } else {
      timeEl.textContent = formatTime(state.elapsed);
    }
    state.score += dt * 10;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(state.best)));
      bestEl.textContent = Math.floor(state.best);
    }
    scoreEl.textContent = Math.floor(state.score);

    updatePlayer(dt);
    updateTrail(dt);
    updateSamples(dt);
    updateBlockers(dt);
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
    const t = state.lastTime / 1000;
    const tilt = Math.max(-0.35, Math.min(0.35, player.vy / 650));

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(tilt);

    // Wide outer glowing comet tail
    const outerTail = ctx.createLinearGradient(0, 0, -165, 0);
    outerTail.addColorStop(0, "rgba(94, 234, 212, 0.55)");
    outerTail.addColorStop(0.4, "rgba(56, 189, 248, 0.28)");
    outerTail.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = outerTail;
    ctx.beginPath();
    ctx.moveTo(-4, -14);
    ctx.quadraticCurveTo(-80, -18 + Math.sin(t * 7) * 4, -165, Math.sin(t * 5) * 6);
    ctx.quadraticCurveTo(-80, 18 + Math.cos(t * 6) * 4, -4, 14);
    ctx.closePath();
    ctx.fill();

    // Bright inner plasma tail
    const innerTail = ctx.createLinearGradient(0, 0, -110, 0);
    innerTail.addColorStop(0, "rgba(255, 251, 235, 0.9)");
    innerTail.addColorStop(0.35, "rgba(251, 191, 36, 0.65)");
    innerTail.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = innerTail;
    ctx.beginPath();
    ctx.moveTo(-2, -7);
    ctx.quadraticCurveTo(-55, -7 + Math.cos(t * 9) * 3, -110, Math.sin(t * 8) * 4);
    ctx.quadraticCurveTo(-55, 7 + Math.sin(t * 8) * 3, -2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Sparkling ember particles behind the comet
    for (const p of trail) {
      const alpha = Math.max(0, p.life / p.maxLife);
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 1.4);
      grad.addColorStop(0, `rgba(251, 191, 36, ${alpha * 0.85})`);
      grad.addColorStop(0.45, `rgba(94, 234, 212, ${alpha * 0.5})`);
      grad.addColorStop(1, "rgba(94, 234, 212, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderPlayer() {
    const t = state.lastTime / 1000;
    const tilt = Math.max(-0.35, Math.min(0.35, player.vy / 650));

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(tilt);

    // Outer comet aura
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, player.radius * 2.8);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    glow.addColorStop(0.35, "rgba(94, 234, 212, 0.65)");
    glow.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius * 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Comet icy-rock core
    const coreGrad = ctx.createRadialGradient(5, -4, 2, 0, 0, player.radius);
    coreGrad.addColorStop(0, "#ffffff");
    coreGrad.addColorStop(0.55, "#cbd5e1");
    coreGrad.addColorStop(1, "#64748b");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle surface craters
    ctx.fillStyle = "rgba(71, 85, 105, 0.45)";
    ctx.beginPath();
    ctx.arc(-5, 4, 3.2, 0, Math.PI * 2);
    ctx.arc(2, 6, 2, 0, Math.PI * 2);
    ctx.arc(-2, -4, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Flowing scarf behind the rider
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-2, -16);
    ctx.quadraticCurveTo(
      -16,
      -18 + Math.sin(t * 14) * 5,
      -28,
      -13 + Math.cos(t * 12) * 5
    );
    ctx.stroke();

    // Rider body (leaning forward)
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Legs gripping the comet
    ctx.beginPath();
    ctx.moveTo(-4, -10);
    ctx.lineTo(-9, -4);
    ctx.moveTo(2, -10);
    ctx.lineTo(6, -6);
    ctx.stroke();

    // Torso
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(-5, -10);
    ctx.lineTo(2, -10);
    ctx.lineTo(5, -19);
    ctx.lineTo(-2, -19);
    ctx.closePath();
    ctx.fill();

    // Arm holding forward
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(3, -16);
    ctx.lineTo(10, -13);
    ctx.stroke();

    // Helmet
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(2, -23, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Reflective visor
    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath();
    ctx.ellipse(4.5, -23, 3.2, 2.2, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function render() {
    renderBackground();
    renderSamples();
    renderBlockers();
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

    if (isDown && (key === "p" || key === " ")) {
      togglePause();
    } else if (
      isDown &&
      key === "r" &&
      (state.mode === "playing" ||
        state.mode === "paused" ||
        state.mode === "gameover" ||
        state.mode === "victory")
    ) {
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
    } else if (state.mode === "victory") {
      startNextLevel();
    } else {
      startGame();
    }
  });

  restartBtn.addEventListener("click", () => {
    startGame();
    restartBtn.blur();
  });

  resizeCanvas();
  setOverlay(
    true,
    "COMET RIDER",
    "Ride your comet through deep space and collect glowing samples!",
    "Play",
    true
  );
  startLoop();
})();
