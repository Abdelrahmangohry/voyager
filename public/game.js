(() => {
  const STATES = {
    START: "START",
    PLAYING: "PLAYING",
    FAIL: "FAIL",
    WIN: "WIN",
    LEADERBOARD: "LEADERBOARD"
  };

  const CONSTELLATIONS = [
    { name: "Aries", timeLimit: 32, points: [[200, 220], [380, 240], [560, 290], [670, 360]] },
    { name: "Taurus", timeLimit: 30, points: [[170, 170], [320, 260], [450, 300], [560, 240], [720, 170]] },
    { name: "Gemini", timeLimit: 28, points: [[230, 140], [260, 300], [290, 460], [580, 450], [600, 280], [620, 140]] },
    { name: "Cancer", timeLimit: 27, points: [[240, 170], [420, 270], [440, 430], [640, 210]] },
    { name: "Leo", timeLimit: 25, points: [[200, 380], [340, 340], [480, 350], [520, 240], [620, 170], [700, 230]] },
    { name: "Virgo", timeLimit: 24, points: [[180, 220], [320, 280], [460, 250], [570, 350], [700, 290], [640, 440]] },
    { name: "Libra", timeLimit: 22, points: [[250, 220], [460, 160], [650, 240], [550, 420], [310, 410]] },
    { name: "Scorpio", timeLimit: 21, points: [[180, 190], [260, 280], [370, 310], [480, 350], [580, 430], [690, 420], [720, 340]] },
    { name: "Sagittarius", timeLimit: 19, points: [[220, 360], [340, 240], [490, 220], [540, 340], [680, 310], [620, 440]] },
    { name: "Capricorn", timeLimit: 18, points: [[190, 250], [430, 220], [690, 210], [580, 390], [370, 410]] },
    { name: "Aquarius", timeLimit: 16, points: [[200, 190], [330, 250], [450, 200], [560, 300], [670, 260], [730, 400]] },
    { name: "Pisces", timeLimit: 15, points: [[180, 200], [280, 330], [420, 430], [560, 340], [690, 220], [720, 350]] }
  ];

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hudConstellation = document.getElementById("hud-constellation");
  const hudTimer = document.getElementById("hud-timer");
  const hudScore = document.getElementById("hud-score");

  const screens = {
    START: document.getElementById("start-screen"),
    FAIL: document.getElementById("fail-screen"),
    WIN: document.getElementById("win-screen"),
    LEADERBOARD: document.getElementById("leaderboard-screen")
  };

  const bgStars = Array.from({ length: 110 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: Math.random() * 1.8 + 0.4,
    a: Math.random() * 0.7 + 0.2
  }));

  const keys = {};
  let state = STATES.START;
  let levelIndex = 0;
  let connectedCount = 1;
  let timeLeft = CONSTELLATIONS[0].timeLimit;
  let score = 0;
  let lastTs = 0;
  let rafId = null;

  const ship = {
    x: CONSTELLATIONS[0].points[0][0],
    y: CONSTELLATIONS[0].points[0][1],
    angle: 0,
    baseSpeed: 2.5
  };

  function setScreen(nextState) {
    state = nextState;
    Object.values(screens).forEach((el) => el.classList.remove("active"));
    if (screens[nextState]) {
      screens[nextState].classList.add("active");
    }
  }

  function loadLevel(idx) {
    levelIndex = idx;
    const level = CONSTELLATIONS[levelIndex];
    connectedCount = 1;
    timeLeft = level.timeLimit;
    ship.x = level.points[0][0];
    ship.y = level.points[0][1];
    ship.angle = 0;
    updateHud();
  }

  function updateHud() {
    const level = CONSTELLATIONS[levelIndex] || CONSTELLATIONS[CONSTELLATIONS.length - 1];
    hudConstellation.textContent = `${level.name.toUpperCase()} (${levelIndex + 1}/12)`;
    hudTimer.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
    hudScore.textContent = String(score);
  }

  function startGame() {
    score = 0;
    loadLevel(0);
    setScreen(STATES.PLAYING);
    lastTs = performance.now();
    if (!rafId) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function triggerWin(customScore = null) {
    if (customScore !== null) {
      score = customScore;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    document.getElementById("win-score-value").textContent = String(score);
    updateHud();
    setScreen(STATES.WIN);
  }

  function triggerFail() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    setScreen(STATES.FAIL);
  }

  function handoffToLeaderboard() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    state = STATES.LEADERBOARD;
    Object.values(screens).forEach((el) => el.classList.remove("active"));
    if (window.Voyager && typeof window.Voyager.showLeaderboard === "function") {
      window.Voyager.showLeaderboard(score);
    }
  }

  function update(dt) {
    if (state !== STATES.PLAYING) return;

    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      triggerFail();
      return;
    }

    let dx = 0;
    let dy = 0;
    if (keys["ArrowUp"]) dy -= 1;
    if (keys["ArrowDown"]) dy += 1;
    if (keys["ArrowLeft"]) dx -= 1;
    if (keys["ArrowRight"]) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const mag = Math.hypot(dx, dy);
      const nx = dx / mag;
      const ny = dy / mag;

      let speed = ship.baseSpeed;
      if (keys["ShiftLeft"] || keys["ShiftRight"] || keys["Shift"]) {
        speed *= 2;
      } else if (keys["KeyZ"] || keys["z"] || keys["Z"]) {
        speed *= 0.5;
      }

      const frameScale = dt * 60;
      ship.x = Math.max(20, Math.min(canvas.width - 20, ship.x + nx * speed * frameScale));
      ship.y = Math.max(20, Math.min(canvas.height - 20, ship.y + ny * speed * frameScale));
      ship.angle = Math.atan2(ny, nx);
    }

    const level = CONSTELLATIONS[levelIndex];
    const target = level.points[connectedCount];
    if (target) {
      const dist = Math.hypot(ship.x - target[0], ship.y - target[1]);
      if (dist <= 24) {
        connectedCount += 1;
        score += 100;
        if (connectedCount >= level.points.length) {
          score += Math.round(timeLeft * 25);
          if (levelIndex + 1 < CONSTELLATIONS.length) {
            loadLevel(levelIndex + 1);
          } else {
            triggerWin();
            return;
          }
        }
      }
    }

    updateHud();
  }

  function render(now) {
    ctx.fillStyle = "#030612";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Background stars
    for (const s of bgStars) {
      ctx.fillStyle = `rgba(255, 255, 255, ${s.a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const level = CONSTELLATIONS[levelIndex];
    const pts = level.points;

    // Dotted guide lines for all segments
    ctx.save();
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
    ctx.restore();

    // Solid neon lines for connected segments
    if (connectedCount > 1) {
      ctx.save();
      ctx.strokeStyle = "#00f3ff";
      ctx.shadowColor = "#00f3ff";
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < connectedCount; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Stars
    const pulse = (Math.sin(now / 180) + 1) * 0.5;
    for (let i = 0; i < pts.length; i++) {
      const [sx, sy] = pts[i];
      const isConnected = i < connectedCount;
      const isNext = i === connectedCount;

      ctx.save();
      if (isNext) {
        ctx.strokeStyle = `rgba(255, 0, 229, ${0.4 + pulse * 0.6})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sx, sy, 14 + pulse * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = isConnected ? "#39ff14" : isNext ? "#ff00e5" : "#e2e8f0";
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = isNext ? 16 : 8;
      ctx.beginPath();
      ctx.arc(sx, sy, isNext ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Constellation label on canvas
    ctx.fillStyle = "rgba(0, 243, 255, 0.85)";
    ctx.font = "14px 'Press Start 2P', monospace";
    ctx.fillText(level.name.toUpperCase(), 24, 38);

    // Spacecraft
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#00f3ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render(ts);
    if (state === STATES.PLAYING) {
      rafId = requestAnimationFrame(loop);
    }
  }

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    keys[e.key] = true;

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      if (state === STATES.PLAYING) e.preventDefault();
    }

    if (state === STATES.PLAYING && e.shiftKey && e.key.toUpperCase() === "D") {
      e.preventDefault();
      triggerWin(Math.max(score, 12500));
      return;
    }

    if (e.key === "Enter") {
      if (state === STATES.START || state === STATES.FAIL) {
        e.preventDefault();
        startGame();
      } else if (state === STATES.WIN) {
        e.preventDefault();
        handoffToLeaderboard();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
    keys[e.key] = false;
  });

  document.getElementById("start-btn").addEventListener("click", startGame);
  document.getElementById("retry-btn").addEventListener("click", startGame);
  document.getElementById("to-leaderboard-btn").addEventListener("click", handoffToLeaderboard);

  window.Voyager = Object.assign(window.Voyager || {}, {
    STATES,
    resetGame: startGame
  });

  render(0);
})();
