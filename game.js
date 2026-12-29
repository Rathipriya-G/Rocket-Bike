(() => {
  'use strict';

  // Canvas setup
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // Horizon & perspective road geometry
  const HORIZON_Y = Math.round(H * 0.34);
  const ROAD_TOP_HALF = 56;
  const ROAD_BOTTOM_HALF = 370;
  const PLAYER_Z = 0.86; // normalized depth (0 = horizon, 1 = bottom)

  // HUD elements
  const hudLevel = document.getElementById('hudLevel');
  const hudScore = document.getElementById('hudScore');
  const hudBest = document.getElementById('hudBest');
  const hudDistance = document.getElementById('hudDistance');
  const hudTime = document.getElementById('hudTime');
  const hudProgress = document.getElementById('hudProgress');
  const hudSpeed = document.getElementById('hudSpeed');
  const hudCombo = document.getElementById('hudCombo');
  const nitroFill = document.getElementById('nitroFill');
  const nitroProgress = document.getElementById('nitroProgress');
  const heatFill = document.getElementById('heatFill');
  const heatProgress = document.getElementById('heatProgress');
  const hudHeatText = document.getElementById('hudHeatText');
  const hudLives = document.getElementById('hudLives');
  const btnHelp = document.getElementById('btnHelp');
  const btnMute = document.getElementById('btnMute');
  const btnPause = document.getElementById('btnPause');

  // Overlays
  const startOverlay = document.getElementById('startOverlay');
  const instructionsOverlay = document.getElementById('instructionsOverlay');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const levelCompleteOverlay = document.getElementById('levelCompleteOverlay');
  const victoryOverlay = document.getElementById('victoryOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');

  const btnStart = document.getElementById('btnStart');
  const btnInstructions = document.getElementById('btnInstructions');
  const btnCloseInstructions = document.getElementById('btnCloseInstructions');
  const btnResume = document.getElementById('btnResume');
  const btnRestartPause = document.getElementById('btnRestartPause');
  const btnMenuPause = document.getElementById('btnMenuPause');
  const btnNextLevel = document.getElementById('btnNextLevel');
  const btnReplayLevel = document.getElementById('btnReplayLevel');
  const btnMenuLevelComplete = document.getElementById('btnMenuLevelComplete');
  const btnPlayAgainVictory = document.getElementById('btnPlayAgainVictory');
  const btnMenuVictory = document.getElementById('btnMenuVictory');
  const btnRestart = document.getElementById('btnRestart');
  const btnMenuGameOver = document.getElementById('btnMenuGameOver');
  const levelCards = Array.from(document.querySelectorAll('.level-card'));

  const lcScore = document.getElementById('lcScore');
  const lcDistance = document.getElementById('lcDistance');
  const levelCompleteSubtitle = document.getElementById('levelCompleteSubtitle');
  const vicScore = document.getElementById('vicScore');
  const vicBest = document.getElementById('vicBest');
  const vicDistance = document.getElementById('vicDistance');
  const vicMaxSpeed = document.getElementById('vicMaxSpeed');
  const vicNewBestBanner = document.getElementById('vicNewBestBanner');

  // Centralized game states
  const GameState = Object.freeze({
    MENU: 'menu',
    INSTRUCTIONS: 'instructions',
    PLAYING: 'playing',
    PAUSED: 'paused',
    LEVEL_COMPLETE: 'level_complete',
    VICTORY: 'victory',
    GAME_OVER: 'gameover',
  });

  // Track level definitions (with distinct start lane, layout, colors, goals, and optional time limits)
  const LEVELS = [
    { name: 'Neon Coast', goal: 400, startLane: 0, baseSpeed: 140, spawnBase: 1.75, curveMax: 0.45, timeLimit: null, skyTop: '#06071a', skyMid: '#1a0c38', skyBot: '#4f1252', curbA: '#00f0ff', curbB: '#ff2a85' },
    { name: 'Cyber Canyon', goal: 750, startLane: -0.22, baseSpeed: 185, spawnBase: 1.08, curveMax: 1.35, timeLimit: 35, skyTop: '#09061a', skyMid: '#2b0f3a', skyBot: '#7c1f4e', curbA: '#ffb800', curbB: '#ff2a85' },
    { name: 'Solar Overdrive', goal: 1000, startLane: 0.22, baseSpeed: 215, spawnBase: 0.82, curveMax: 1.85, timeLimit: 38, skyTop: '#120515', skyMid: '#3d102b', skyBot: '#a33327', curbA: '#38f9a1', curbB: '#ffb800' },
  ];
  let selectedLevel = 0;
  let prevStateBeforeHelp = GameState.MENU;
  let rafId = null;

  // Crisp DPR scaling without distorting fixed 960x540 logical gameplay coords
  function configureCanvasScale() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  configureCanvasScale();
  window.addEventListener('resize', configureCanvasScale);

  const finalScore = document.getElementById('finalScore');
  const finalBest = document.getElementById('finalBest');
  const finalDistance = document.getElementById('finalDistance');
  const finalMaxSpeed = document.getElementById('finalMaxSpeed');
  const newBestBanner = document.getElementById('newBestBanner');
  const gameOverReason = document.getElementById('gameOverReason');

  // Touch buttons
  const touchLeft = document.getElementById('touchLeft');
  const touchRight = document.getElementById('touchRight');
  const touchBoost = document.getElementById('touchBoost');

  // Persistence
  const STORAGE_BEST = 'rocket_bike_best_v1';
  let bestScore = Number(localStorage.getItem(STORAGE_BEST) || 0);
  hudBest.textContent = bestScore.toLocaleString();

  // Audio synthesizer (Web Audio API, no external files)
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (muted) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.08, endFreq = null) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function sfxPickup() {
    playTone(540, 0.12, 'triangle', 0.09, 980);
  }

  function sfxNitroPickup() {
    playTone(320, 0.18, 'sawtooth', 0.06, 860);
  }

  function sfxBoostPad() {
    playTone(220, 0.28, 'sawtooth', 0.07, 680);
  }

  function sfxShield() {
    playTone(440, 0.16, 'sine', 0.09, 660);
    setTimeout(() => playTone(660, 0.18, 'sine', 0.08, 880), 80);
  }

  function sfxHit() {
    playTone(150, 0.32, 'sawtooth', 0.12, 38);
    playTone(90, 0.28, 'square', 0.08, 28);
  }

  function sfxClick() {
    playTone(520, 0.06, 'triangle', 0.05, 360);
  }

  function sfxOverheat() {
    playTone(620, 0.14, 'square', 0.06, 420);
    setTimeout(() => playTone(480, 0.18, 'square', 0.06, 260), 120);
  }

  function sfxCountdownTick() {
    playTone(880, 0.07, 'sine', 0.05, 760);
  }

  function sfxVictory() {
    playTone(523, 0.14, 'triangle', 0.08, 659);
    setTimeout(() => playTone(659, 0.16, 'triangle', 0.08, 784), 110);
    setTimeout(() => playTone(784, 0.28, 'triangle', 0.09, 1046), 230);
  }

  // Input state
  const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    boost: false,
  };

  function handleKey(e, isDown) {
    const code = e.code;
    if (state === GameState.PLAYING && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (!isDown) {
      if (code === 'ArrowLeft' || code === 'KeyA') keys.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') keys.right = false;
      if (code === 'ArrowUp' || code === 'KeyW') keys.up = false;
      if (code === 'ArrowDown' || code === 'KeyS') keys.down = false;
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') keys.boost = false;
      return;
    }

    if (state === GameState.PLAYING) {
      if (code === 'ArrowLeft' || code === 'KeyA') keys.left = true;
      if (code === 'ArrowRight' || code === 'KeyD') keys.right = true;
      if (code === 'ArrowUp' || code === 'KeyW') keys.up = true;
      if (code === 'ArrowDown' || code === 'KeyS') keys.down = true;
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') keys.boost = true;
    }

    if (!e.repeat) {
      if (code === 'KeyP' || code === 'Escape') {
        if (state === GameState.INSTRUCTIONS) closeInstructions();
        else if (state === GameState.PLAYING) pauseGame();
        else if (state === GameState.PAUSED) resumeGame();
      } else if (code === 'KeyH') {
        if (state === GameState.INSTRUCTIONS) closeInstructions();
        else openInstructions();
      } else if (code === 'KeyM') {
        toggleMute();
      } else if (code === 'KeyR' && (state === GameState.PLAYING || state === GameState.PAUSED || state === GameState.GAME_OVER)) {
        initLevel(selectedLevel, { carryScore: false });
      } else if (code === 'Enter' && (state === GameState.MENU || state === GameState.GAME_OVER) && document.activeElement.tagName !== 'BUTTON') {
        initLevel(selectedLevel, { carryScore: false });
      }
    }
  }

  window.addEventListener('keydown', (e) => handleKey(e, true));
  window.addEventListener('keyup', (e) => handleKey(e, false));
  window.addEventListener('blur', clearKeys);

  function bindTouch(el, keyName) {
    const on = (e) => { e.preventDefault(); keys[keyName] = true; };
    const off = (e) => { e.preventDefault(); keys[keyName] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  }
  bindTouch(touchLeft, 'left');
  bindTouch(touchRight, 'right');
  bindTouch(touchBoost, 'boost');

  // Level selection
  function selectLevel(index) {
    selectedLevel = Math.max(0, Math.min(LEVELS.length - 1, index));
    levelCards.forEach((card, i) => {
      const isSelected = i === selectedLevel;
      card.classList.toggle('active', isSelected);
      card.setAttribute('aria-checked', String(isSelected));
    });
    hudLevel.textContent = String(selectedLevel + 1);
  }
  levelCards.forEach((card) => {
    card.addEventListener('click', () => {
      sfxClick();
      selectLevel(Number(card.dataset.level));
    });
  });

  function clearKeys() {
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
    keys.boost = false;
  }

  function openInstructions() {
    if (state === GameState.INSTRUCTIONS) return;
    prevStateBeforeHelp = state;
    setState(GameState.INSTRUCTIONS);
  }

  function closeInstructions() {
    setState(prevStateBeforeHelp);
  }

  function goToMenu() {
    sfxClick();
    setState(GameState.MENU);
  }

  // UI button listeners
  btnStart.addEventListener('click', () => { sfxClick(); initLevel(selectedLevel, { carryScore: false }); });
  btnInstructions.addEventListener('click', () => { sfxClick(); openInstructions(); });
  btnHelp.addEventListener('click', () => {
    sfxClick();
    if (state === GameState.INSTRUCTIONS) closeInstructions();
    else openInstructions();
  });
  btnCloseInstructions.addEventListener('click', () => { sfxClick(); closeInstructions(); });
  btnResume.addEventListener('click', () => { sfxClick(); resumeGame(); });
  btnRestartPause.addEventListener('click', () => { sfxClick(); initLevel(selectedLevel, { carryScore: false }); });
  btnMenuPause.addEventListener('click', goToMenu);
  btnNextLevel.addEventListener('click', () => {
    sfxClick();
    initLevel(selectedLevel + 1, { carryScore: true });
  });
  btnReplayLevel.addEventListener('click', () => {
    sfxClick();
    initLevel(selectedLevel, { carryScore: false });
  });
  btnMenuLevelComplete.addEventListener('click', goToMenu);
  btnPlayAgainVictory.addEventListener('click', () => {
    sfxClick();
    initLevel(0, { carryScore: false });
  });
  btnMenuVictory.addEventListener('click', goToMenu);
  btnRestart.addEventListener('click', () => { sfxClick(); initLevel(selectedLevel, { carryScore: false }); });
  btnMenuGameOver.addEventListener('click', goToMenu);
  btnMute.addEventListener('click', toggleMute);
  btnPause.addEventListener('click', () => {
    if (state === GameState.PLAYING) pauseGame();
    else if (state === GameState.PAUSED) resumeGame();
  });

  function toggleMute() {
    muted = !muted;
    btnMute.textContent = muted ? '🔇' : '🔊';
    btnMute.setAttribute('aria-pressed', String(muted));
  }

  // Game state
  let state = 'menu'; // menu | playing | paused | gameover
  let lastTime = 0;
  let score = 0;
  let distance = 0;
  let speed = 0; // logical km/h
  let maxSpeed = 0;
  let roadScroll = 0;
  let curve = 0;
  let targetCurve = 0;
  let curveTimer = 0;
  let shake = 0;
  let combo = 1;
  let comboTimer = 0;
  let elapsed = 0;
  let timeLeft = null;

  // Controlled rocket burst & heat settings
  const BURST_DURATION = 0.75; // seconds
  const BURST_COOLDOWN = 1.6;  // seconds
  const HEAT_RISE_RATE = 52;   // per second while bursting
  const HEAT_COOL_RATE = 24;   // per second when cooling
  const OVERHEAT_RECOVERY = 35; // safe threshold to re-enable boosting

  // Player
  const player = {
    laneX: 0, // -1 .. 1 (road normalized)
    vx: 0,
    lean: 0,
    nitro: 100,
    heat: 0,
    overheated: false,
    boosting: false,
    burstTimer: 0,
    burstCooldown: 0,
    padBoostTimer: 0,
    lives: 3,
    invulnTimer: 0,
  };

  // World collections
  let entities = [];
  let particles = [];
  let stars = [];
  let speedLines = [];
  let spawnTimer = 0;
  let pickupTimer = 0;

  // Init background stars
  for (let i = 0; i < 65; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * (HORIZON_Y - 8),
      r: Math.random() * 1.6 + 0.5,
      a: Math.random() * 0.7 + 0.3,
      t: Math.random() * Math.PI * 2,
    });
  }

  // Init speed lines
  for (let i = 0; i < 28; i++) {
    speedLines.push({
      x: Math.random() * W,
      y: Math.random() * H,
      len: 40 + Math.random() * 90,
      speed: 700 + Math.random() * 900,
    });
  }

  function setOverlay(activeEl) {
    [
      startOverlay,
      instructionsOverlay,
      pauseOverlay,
      levelCompleteOverlay,
      victoryOverlay,
      gameOverOverlay,
    ].forEach((el) => {
      el.classList.toggle('active', el === activeEl);
    });
  }

  // Centralized state transition manager
  function setState(nextState) {
    state = nextState;
    if (nextState !== GameState.PLAYING) {
      clearKeys();
    }
    btnPause.setAttribute('aria-pressed', String(nextState === GameState.PAUSED));

    switch (nextState) {
      case GameState.MENU:
        setOverlay(startOverlay);
        break;
      case GameState.INSTRUCTIONS:
        setOverlay(instructionsOverlay);
        break;
      case GameState.PLAYING:
        setOverlay(null);
        lastTime = 0;
        canvas.focus({ preventScroll: true });
        break;
      case GameState.PAUSED:
        setOverlay(pauseOverlay);
        break;
      case GameState.LEVEL_COMPLETE:
        setOverlay(levelCompleteOverlay);
        break;
      case GameState.VICTORY:
        setOverlay(victoryOverlay);
        break;
      case GameState.GAME_OVER:
        setOverlay(gameOverOverlay);
        break;
      default:
        setOverlay(startOverlay);
    }
  }

  function renderLives() {
    hudLives.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const pip = document.createElement('span');
      pip.className = i < player.lives ? 'life-pip' : 'life-pip empty';
      hudLives.appendChild(pip);
    }
  }

  function resetGame() {
    score = 0;
    distance = 0;
    speed = 140;
    maxSpeed = 140;
    roadScroll = 0;
    curve = 0;
    targetCurve = 0;
    curveTimer = 4;
    shake = 0;
    combo = 1;
    comboTimer = 0;
    elapsed = 0;
    timeLeft = LEVELS[selectedLevel].timeLimit;

    player.laneX = 0;
    player.vx = 0;
    player.lean = 0;
    player.nitro = 100;
    player.heat = 0;
    player.overheated = false;
    player.boosting = false;
    player.burstTimer = 0;
    player.burstCooldown = 0;
    player.padBoostTimer = 0;
    player.lives = 3;
    player.invulnTimer = 0;

    entities = [];
    particles = [];
    spawnTimer = 0.7;
    pickupTimer = 1.4;

    renderLives();
    updateHUD();
  }

  function saveBestScore() {
    const final = Math.floor(score);
    const isNewBest = final > bestScore;
    if (isNewBest) {
      bestScore = final;
      localStorage.setItem(STORAGE_BEST, String(bestScore));
    }
    hudBest.textContent = bestScore.toLocaleString();
    return { final, isNewBest };
  }

  // Centralized level initialization
  function initLevel(levelIndex, { carryScore = false } = {}) {
    ensureAudio();
    const prevScore = carryScore ? score : 0;
    const prevMaxSpeed = carryScore ? maxSpeed : 0;
    selectLevel(levelIndex);
    resetGame();
    score = prevScore;
    player.laneX = LEVELS[selectedLevel].startLane || 0;
    speed = LEVELS[selectedLevel].baseSpeed;
    maxSpeed = Math.max(prevMaxSpeed, speed);
    updateHUD();
    setState(GameState.PLAYING);
  }

  function startGame() {
    initLevel(selectedLevel, { carryScore: false });
  }

  function pauseGame() {
    setState(GameState.PAUSED);
  }

  function resumeGame() {
    setState(GameState.PLAYING);
  }

  function completeLevel() {
    if (state !== GameState.PLAYING) return; // prevent simultaneous win/loss triggers
    saveBestScore();
    const nextIdx = selectedLevel + 1;
    if (nextIdx >= LEVELS.length) {
      const { final, isNewBest } = saveBestScore();
      vicScore.textContent = final.toLocaleString();
      vicBest.textContent = bestScore.toLocaleString();
      vicDistance.textContent = `${Math.floor(distance).toLocaleString()} m`;
      vicMaxSpeed.textContent = `${Math.floor(maxSpeed)} km/h`;
      vicNewBestBanner.hidden = !isNewBest;
      setState(GameState.VICTORY);
    } else {
      lcScore.textContent = Math.floor(score).toLocaleString();
      lcDistance.textContent = `${Math.floor(distance).toLocaleString()} m`;
      levelCompleteSubtitle.textContent = `Sector cleared! Next up: ${LEVELS[nextIdx].name}.`;
      setState(GameState.LEVEL_COMPLETE);
    }
  }

  function endGame(reason = 'Out of shields!') {
    if (state !== GameState.PLAYING) return; // prevent simultaneous win/loss triggers
    const { final, isNewBest } = saveBestScore();
    if (gameOverReason) gameOverReason.textContent = reason;
    finalScore.textContent = final.toLocaleString();
    finalBest.textContent = bestScore.toLocaleString();
    finalDistance.textContent = `${Math.floor(distance).toLocaleString()} m`;
    finalMaxSpeed.textContent = `${Math.floor(maxSpeed)} km/h`;
    newBestBanner.hidden = !isNewBest;
    setState(GameState.GAME_OVER);
  }

  function formatTime(sec) {
    const total = Math.max(0, Math.floor(sec));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateHUD() {
    const pct = Math.max(0, Math.min(100, player.nitro));
    const heatPct = Math.max(0, Math.min(100, player.heat));
    const goal = LEVELS[selectedLevel].goal || 500;
    const progPct = Math.max(0, Math.min(100, (distance / goal) * 100));
    hudLevel.textContent = String(selectedLevel + 1);
    hudScore.textContent = Math.floor(score).toLocaleString();
    if (hudDistance) hudDistance.textContent = `${Math.floor(distance).toLocaleString()} m`;
    if (hudTime) {
      if (timeLeft !== null) {
        hudTime.textContent = formatTime(Math.ceil(timeLeft));
        hudTime.classList.toggle('overheat', timeLeft <= 8);
      } else {
        hudTime.textContent = formatTime(elapsed);
        hudTime.classList.remove('overheat');
      }
    }
    if (hudProgress) hudProgress.textContent = `${Math.floor(progPct)}%`;
    hudSpeed.innerHTML = `${Math.floor(speed)} <small>km/h</small>`;
    hudCombo.textContent = `x${combo}`;
    nitroFill.style.width = `${pct}%`;
    nitroProgress.setAttribute('aria-valuenow', String(Math.round(pct)));
    heatFill.style.width = `${heatPct}%`;
    heatProgress.setAttribute('aria-valuenow', String(Math.round(heatPct)));
    heatFill.classList.toggle('overheat', player.overheated || heatPct >= 80);
    hudHeatText.classList.toggle('overheat', player.overheated || heatPct >= 80);
    hudHeatText.textContent = player.overheated ? 'OVERHEAT!' : `${Math.round(heatPct)}%`;
  }

  // Projection helper: maps (laneX in -1..1, z in 0..1) to screen coords
  function project(laneX, z) {
    const p = Math.pow(z, 1.85);
    const y = HORIZON_Y + p * (H - HORIZON_Y);
    const halfW = ROAD_TOP_HALF + p * (ROAD_BOTTOM_HALF - ROAD_TOP_HALF);
    // Gentle road curve offset strongest near horizon
    const centerOffset = curve * Math.pow(1 - z, 1.6) * 145;
    const x = W / 2 + centerOffset + laneX * halfW;
    const scale = 0.22 + p * 0.92;
    return { x, y, halfW, scale };
  }

  function spawnParticle(x, y, vx, vy, color, size, life) {
    particles.push({ x, y, vx, vy, color, size, life, maxLife: life });
  }

  function burstParticles(x, y, color, count = 16, speedScale = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (60 + Math.random() * 190) * speedScale;
      spawnParticle(
        x,
        y,
        Math.cos(a) * sp,
        Math.sin(a) * sp - 40,
        color,
        2.5 + Math.random() * 4,
        0.35 + Math.random() * 0.35
      );
    }
  }

  function spawnHazard() {
    const lanes = [-0.66, -0.22, 0.22, 0.66];
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    const r = Math.random();
    let type = 'bike';
    if (r < 0.26) type = 'barrier';
    else if (r < 0.42) type = 'pad';

    const isMoving = type === 'barrier' && selectedLevel >= 1 && Math.random() < (selectedLevel === 1 ? 0.65 : 0.8);

    entities.push({
      type,
      laneX: lane,
      baseLane: lane,
      moving: isMoving,
      amp: isMoving ? (selectedLevel === 1 ? 0.24 : 0.28) : 0,
      freq: isMoving ? (selectedLevel === 1 ? 1.35 : 2.0) : 0,
      phase: Math.random() * Math.PI * 2,
      z: 0.02,
      relSpeed: type === 'bike' ? 0.32 + Math.random() * 0.22 : 0,
      color: type === 'bike' ? (Math.random() < 0.5 ? '#ff2a85' : '#ffb800') : '#00f0ff',
      hit: false,
    });
  }

  function spawnPickup() {
    const lanes = [-0.66, -0.22, 0.22, 0.66];
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    const r = Math.random();
    let type = 'orb';
    if (r < 0.28) type = 'nitro';
    else if (r < 0.36 && player.lives < 3) type = 'shield';

    entities.push({
      type,
      laneX: lane,
      z: 0.02,
      relSpeed: 0,
      bob: Math.random() * Math.PI * 2,
      hit: false,
    });
  }

  function update(dt) {
    elapsed += dt;

    // Gentle road curves (scaled by selected level)
    const lvl = LEVELS[selectedLevel];
    curveTimer -= dt;
    if (curveTimer <= 0) {
      targetCurve = (Math.random() - 0.5) * lvl.curveMax;
      curveTimer = 3.5 + Math.random() * 3.5;
    }
    curve += (targetCurve - curve) * dt * 1.2;

    // Controlled short rocket burst with duration & cooldown
    if (player.burstTimer > 0) {
      player.burstTimer = Math.max(0, player.burstTimer - dt);
      if (player.burstTimer === 0) {
        player.burstCooldown = BURST_COOLDOWN;
      }
    } else if (player.burstCooldown > 0) {
      player.burstCooldown = Math.max(0, player.burstCooldown - dt);
    }

    // Trigger a short burst on Space/Shift when ready and not overheated
    if (keys.boost && !player.overheated && player.burstTimer === 0 && player.burstCooldown === 0) {
      player.burstTimer = BURST_DURATION;
      player.nitro = 0;
      sfxBoostPad();
      const pIgnite = project(player.laneX, PLAYER_Z);
      burstParticles(pIgnite.x, pIgnite.y + 18, '#00f0ff', 14, 1.1);
      burstParticles(pIgnite.x, pIgnite.y + 18, '#ffb800', 8, 0.9);
    }

    if (player.padBoostTimer > 0) {
      player.padBoostTimer = Math.max(0, player.padBoostTimer - dt);
    }

    // Heat meter: rises during bursts, cools when not bursting
    if (player.burstTimer > 0) {
      player.heat = Math.min(100, player.heat + HEAT_RISE_RATE * dt);
      if (player.heat >= 100) {
        player.overheated = true;
        player.burstTimer = 0;
        player.burstCooldown = BURST_COOLDOWN;
        sfxOverheat();
      }
    } else {
      player.heat = Math.max(0, player.heat - HEAT_COOL_RATE * dt);
      if (player.overheated && player.heat <= OVERHEAT_RECOVERY) {
        player.overheated = false;
      }
    }

    player.boosting = player.burstTimer > 0 || player.padBoostTimer > 0;

    // Update nitro gauge to reflect burst duration or cooldown recovery
    if (player.burstTimer > 0) {
      player.nitro = (player.burstTimer / BURST_DURATION) * 100;
    } else if (player.burstCooldown > 0) {
      player.nitro = (1 - player.burstCooldown / BURST_COOLDOWN) * 100;
    } else {
      player.nitro = 100;
    }

  // Target speed with explicit acceleration, braking, friction & max speed clamps
  const MIN_SPEED = 95;
  const MAX_SPEED = 460;
  const SPEED_ACCEL = 3.6;
  const FRICTION_DECEL = 2.4;
  const MAX_STEER_VX = 2.25;
  const STEER_ACCEL = 7.2;
  const STEER_FRICTION = 9.0;
  const TRACK_HALF_LIMIT = 0.88;

    const difficulty = Math.min(130, elapsed * 2.1);
    let targetSpeed = lvl.baseSpeed + difficulty;
    if (keys.up) targetSpeed += 55;
    if (keys.down) targetSpeed -= 65;
    if (player.boosting) targetSpeed += 125;
    targetSpeed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, targetSpeed));
    const speedRate = targetSpeed >= speed ? SPEED_ACCEL : FRICTION_DECEL;
    speed += (targetSpeed - speed) * Math.min(1, dt * speedRate);
    speed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, speed));
    if (speed > maxSpeed) maxSpeed = speed;

    // Frame-rate-independent steering with friction & velocity clamp
    const steerInput = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (steerInput !== 0) {
      player.vx += (steerInput * MAX_STEER_VX - player.vx) * Math.min(1, dt * STEER_ACCEL);
    } else {
      player.vx += (0 - player.vx) * Math.min(1, dt * STEER_FRICTION);
    }
    player.vx = Math.max(-MAX_STEER_VX, Math.min(MAX_STEER_VX, player.vx));
    player.laneX += player.vx * dt;

    // Gentle centrifugal pull on curves (clamped to keep bike controllable)
    player.laneX -= curve * Math.min(1, speed / 420) * dt * 0.22;

    // Clamp safely inside track boundaries
    if (player.laneX < -TRACK_HALF_LIMIT) {
      player.laneX = -TRACK_HALF_LIMIT;
      player.vx = 0;
    } else if (player.laneX > TRACK_HALF_LIMIT) {
      player.laneX = TRACK_HALF_LIMIT;
      player.vx = 0;
    }
    player.lean += (steerInput * 0.34 - player.lean) * Math.min(1, dt * 11);

    // Distance, score & optional countdown timer
    const worldRate = speed / 150;
    roadScroll += worldRate * dt * 1.65;
    distance += (speed / 3.6) * dt;
    score += worldRate * dt * 18 * combo * (player.boosting ? 1.5 : 1);

    if (timeLeft !== null) {
      const prevSec = Math.ceil(timeLeft);
      timeLeft = Math.max(0, timeLeft - dt);
      const nextSec = Math.ceil(timeLeft);
      if (nextSec < prevSec && nextSec > 0 && nextSec <= 8) {
        sfxCountdownTick();
      }
      if (timeLeft <= 0 && distance < lvl.goal) {
        sfxHit();
        endGame('Time expired! Reach the finish before the countdown hits 0.');
        return;
      }
    }

    // Check level goal completion
    if (distance >= lvl.goal) {
      sfxVictory();
      completeLevel();
      return;
    }

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }

    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (shake > 0) shake = Math.max(0, shake - dt * 28);

    // Spawners
    spawnTimer -= dt * worldRate;
    if (spawnTimer <= 0) {
      spawnHazard();
      spawnTimer = Math.max(0.42, lvl.spawnBase - elapsed * 0.008);
    }

    pickupTimer -= dt * worldRate;
    if (pickupTimer <= 0) {
      spawnPickup();
      pickupTimer = 1.2 + Math.random() * 0.9;
    }

    // Update entities & collisions
    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      const travel = worldRate * 0.56 - e.relSpeed;
      e.z += Math.max(0.14, travel) * dt;
      if (e.bob !== undefined) e.bob += dt * 5;

      // Predictable elapsed-time movement for shifting barriers (Level 2+)
      if (e.moving) {
        const nextLane = e.baseLane + Math.sin(elapsed * e.freq + e.phase) * e.amp;
        e.laneX = Math.max(-0.78, Math.min(0.78, nextLane));
      }

      // Collision check near player depth
      if (!e.hit && e.z > PLAYER_Z - 0.065 && e.z < PLAYER_Z + 0.05) {
        const dx = Math.abs(e.laneX - player.laneX);
        const hitWidth = e.type === 'pad' ? 0.24 : e.type === 'barrier' ? 0.21 : 0.19;
        if (dx < hitWidth) {
          e.hit = true;
          const pos = project(e.laneX, e.z);
          if (e.type === 'orb') {
            combo = Math.min(5, combo + 1);
            comboTimer = 4.2;
            score += 120 * combo;
            sfxPickup();
            burstParticles(pos.x, pos.y, '#00f0ff', 12, 0.9);
          } else if (e.type === 'nitro') {
            player.nitro = Math.min(100, player.nitro + 36);
            score += 180;
            sfxNitroPickup();
            burstParticles(pos.x, pos.y, '#ffb800', 14, 1.0);
          } else if (e.type === 'shield') {
            player.lives = Math.min(3, player.lives + 1);
            renderLives();
            sfxShield();
            burstParticles(pos.x, pos.y, '#38f9a1', 16, 1.0);
          } else if (e.type === 'pad') {
            player.padBoostTimer = 1.05;
            player.nitro = Math.min(100, player.nitro + 12);
            score += 100;
            shake = 6;
            sfxBoostPad();
            burstParticles(pos.x, pos.y, '#00f0ff', 14, 1.2);
          } else {
            // Hazard hit: apply fair penalty & push bike clear of obstacle
            if (player.invulnTimer <= 0) {
              const pushDir = player.laneX >= e.laneX ? 1 : -1;
              player.laneX = Math.max(-TRACK_HALF_LIMIT, Math.min(TRACK_HALF_LIMIT, player.laneX + pushDir * 0.14));
              player.vx = pushDir * 1.1;
              player.lives -= 1;
              player.invulnTimer = 1.4;
              combo = 1;
              speed = Math.max(MIN_SPEED, speed * 0.55);
              shake = 14;
              sfxHit();
              renderLives();
              burstParticles(pos.x, pos.y, '#ff2a85', 26, 1.5);
              burstParticles(pos.x, pos.y, '#ffb800', 12, 1.1);
              if (player.lives <= 0) {
                endGame('Out of shields! Dodge barriers and rival bikes.');
                return;
              }
            }
          }
          entities.splice(i, 1);
          continue;
        }
      }

      // Award points for successfully avoiding an obstacle
      if (!e.hit && !e.avoided && (e.type === 'barrier' || e.type === 'bike') && e.z > PLAYER_Z + 0.06) {
        e.avoided = true;
        score += 50 * combo;
      }

      if (e.z > 1.08) entities.splice(i, 1);
    }

    // Exhaust particles behind bike
    const pScreen = project(player.laneX, PLAYER_Z);
    const flameColor = player.boosting ? (Math.random() < 0.5 ? '#00f0ff' : '#ffffff') : '#ff6b2b';
    for (let i = 0; i < (player.boosting ? 3 : 1); i++) {
      spawnParticle(
        pScreen.x + (Math.random() - 0.5) * 14,
        pScreen.y + 18,
        (Math.random() - 0.5) * 35,
        90 + Math.random() * 140 + (player.boosting ? 130 : 0),
        flameColor,
        player.boosting ? 4 + Math.random() * 3.5 : 2.5 + Math.random() * 2.5,
        0.18 + Math.random() * 0.14
      );
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Update speed lines
    for (const sl of speedLines) {
      sl.y += sl.speed * (worldRate * (player.boosting ? 1.55 : 0.7)) * dt;
      if (sl.y > H + sl.len) {
        sl.y = -sl.len;
        sl.x = Math.random() * W;
      }
    }

    updateHUD();
  }

  // Drawing functions
  function drawBackground() {
    const lvl = LEVELS[selectedLevel];
    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
    sky.addColorStop(0, lvl.skyTop);
    sky.addColorStop(0.58, lvl.skyMid);
    sky.addColorStop(1, lvl.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, HORIZON_Y + 4);

    // Stars
    for (const s of stars) {
      const alpha = s.a * (0.65 + 0.35 * Math.sin(elapsed * 2 + s.t));
      ctx.fillStyle = `rgba(210, 240, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Synthwave sun
    const sunX = W / 2 + curve * 48;
    const sunY = HORIZON_Y - 12;
    const sunR = 72;
    const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR * 0.4);
    sunGrad.addColorStop(0, '#ffe45e');
    sunGrad.addColorStop(0.55, '#ff7b3a');
    sunGrad.addColorStop(1, '#ff2a85');
    ctx.save();
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, Math.PI, Math.PI * 2);
    ctx.fill();
    // Sun horizon stripes
    ctx.fillStyle = '#2e0d42';
    for (let i = 1; i <= 4; i++) {
      ctx.fillRect(sunX - sunR, sunY - i * 14, sunR * 2, 2 + i * 0.8);
    }
    ctx.restore();

    // Distant mountain silhouettes
    ctx.fillStyle = '#110924';
    ctx.beginPath();
    ctx.moveTo(0, HORIZON_Y);
    const peaks = [0, 90, 170, 260, 350, 460, 560, 680, 790, 880, W];
    const heights = [24, 58, 30, 72, 22, 48, 28, 66, 32, 54, 24];
    for (let i = 0; i < peaks.length; i++) {
      ctx.lineTo(peaks[i] + curve * 18, HORIZON_Y - heights[i]);
    }
    ctx.lineTo(W, HORIZON_Y);
    ctx.closePath();
    ctx.fill();

    // Distant cyber skyline silhouettes (pure Canvas shapes)
    ctx.fillStyle = '#0c0720';
    const bldgs = [
      [30, 28, 42], [68, 20, 28], [120, 32, 52], [185, 24, 34],
      [740, 28, 46], [785, 22, 32], [830, 34, 58], [890, 26, 38],
    ];
    for (const [bx, bw, bh] of bldgs) {
      const x = bx + curve * 26;
      ctx.fillRect(x, HORIZON_Y - bh, bw, bh);
      // Tiny glowing window dots
      ctx.fillStyle = 'rgba(0, 240, 255, 0.35)';
      ctx.fillRect(x + 6, HORIZON_Y - bh + 8, 4, 4);
      ctx.fillRect(x + bw - 10, HORIZON_Y - bh + 18, 4, 4);
      ctx.fillStyle = '#0c0720';
    }

    // Ground plane
    const ground = ctx.createLinearGradient(0, HORIZON_Y, 0, H);
    ground.addColorStop(0, '#120726');
    ground.addColorStop(1, '#070b1a');
    ctx.fillStyle = ground;
    ctx.fillRect(0, HORIZON_Y, W, H - HORIZON_Y);

    // Subtle ground grid lines
    ctx.strokeStyle = 'rgba(255, 42, 133, 0.16)';
    ctx.lineWidth = 1;
    const gridRows = 12;
    for (let i = 0; i < gridRows; i++) {
      const z = ((i / gridRows) + (roadScroll % 1) / gridRows) % 1;
      const p = Math.pow(z, 1.85);
      const y = HORIZON_Y + p * (H - HORIZON_Y);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  function drawRoad() {
    const slices = 26;
    for (let i = 0; i < slices; i++) {
      const z0 = i / slices;
      const z1 = (i + 1) / slices;
      const p0 = project(0, z0);
      const p1 = project(0, z1);

      const band = Math.floor((z0 + roadScroll * 0.45) * 14) % 2 === 0;

      // Asphalt surface
      ctx.fillStyle = band ? '#11162a' : '#151b33';
      ctx.beginPath();
      ctx.moveTo(p0.x - p0.halfW, p0.y);
      ctx.lineTo(p0.x + p0.halfW, p0.y);
      ctx.lineTo(p1.x + p1.halfW, p1.y + 1);
      ctx.lineTo(p1.x - p1.halfW, p1.y + 1);
      ctx.closePath();
      ctx.fill();

      // Glowing neon curbs
      const curb0 = p0.halfW * 0.055;
      const curb1 = p1.halfW * 0.055;
      const lvl = LEVELS[selectedLevel];
      ctx.fillStyle = band ? lvl.curbA : lvl.curbB;
      // Left curb
      ctx.beginPath();
      ctx.moveTo(p0.x - p0.halfW - curb0, p0.y);
      ctx.lineTo(p0.x - p0.halfW, p0.y);
      ctx.lineTo(p1.x - p1.halfW, p1.y + 1);
      ctx.lineTo(p1.x - p1.halfW - curb1, p1.y + 1);
      ctx.closePath();
      ctx.fill();
      // Right curb
      ctx.beginPath();
      ctx.moveTo(p0.x + p0.halfW, p0.y);
      ctx.lineTo(p0.x + p0.halfW + curb0, p0.y);
      ctx.lineTo(p1.x + p1.halfW + curb1, p1.y + 1);
      ctx.lineTo(p1.x + p1.halfW, p1.y + 1);
      ctx.closePath();
      ctx.fill();

      // Dashed lane dividers (4 lanes)
      if (band) {
        ctx.fillStyle = 'rgba(200, 235, 255, 0.52)';
        for (const lane of [-0.5, 0, 0.5]) {
          const lx0 = p0.x + lane * p0.halfW;
          const lx1 = p1.x + lane * p1.halfW;
          const lw0 = 1.5 + z0 * 2.4;
          const lw1 = 1.5 + z1 * 2.4;
          ctx.beginPath();
          ctx.moveTo(lx0 - lw0, p0.y);
          ctx.lineTo(lx0 + lw0, p0.y);
          ctx.lineTo(lx1 + lw1, p1.y + 1);
          ctx.lineTo(lx1 - lw1, p1.y + 1);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Roadside neon light poles zooming past in perspective
    const poleCount = 6;
    const lvl = LEVELS[selectedLevel];
    for (let i = 0; i < poleCount; i++) {
      const z = ((i / poleCount) + (roadScroll * 0.45) % (1 / poleCount)) % 1;
      if (z < 0.08) continue;
      const p = project(0, z);
      const poleH = 95 * p.scale;
      const poleW = Math.max(2, 5 * p.scale);
      const offset = p.halfW + p.halfW * 0.14;

      for (const side of [-1, 1]) {
        const px = p.x + side * offset;
        ctx.fillStyle = '#1e2540';
        ctx.fillRect(px - poleW / 2, p.y - poleH, poleW, poleH);
        // Light arm pointing over track edge
        ctx.fillRect(px - (side > 0 ? 18 * p.scale : 0), p.y - poleH, 18 * p.scale, Math.max(2, 4 * p.scale));
        // Glowing lamp head
        ctx.fillStyle = side < 0 ? lvl.curbA : lvl.curbB;
        ctx.beginPath();
        ctx.arc(px - side * 14 * p.scale, p.y - poleH + 3 * p.scale, Math.max(2, 4.5 * p.scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Checkered START zone banner (visible near start of level)
    if (distance < 70 && state === GameState.PLAYING) {
      const zStart = Math.max(0.08, Math.min(0.95, 0.86 - (distance / 70) * 0.78));
      drawTrackGate(zStart, 'START', '#38f9a1');
    }

    // Checkered FINISH zone banner (visible when approaching goal)
    const distLeft = lvl.goal - distance;
    if (distLeft <= 120 && distLeft >= -5 && state === GameState.PLAYING) {
      const zFinish = Math.max(0.08, Math.min(0.95, 0.08 + (1 - distLeft / 120) * 0.78));
      drawTrackGate(zFinish, 'FINISH', '#ffb800');
    }

    // Horizon glow seam
    const glow = ctx.createLinearGradient(0, HORIZON_Y - 6, 0, HORIZON_Y + 18);
    glow.addColorStop(0, 'rgba(0, 240, 255, 0.45)');
    glow.addColorStop(1, 'rgba(0, 240, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, HORIZON_Y - 2, W, 20);
  }

  function drawTrackGate(z, label, color) {
    const p = project(0, z);
    const s = p.scale;
    const stripH = Math.max(6, 18 * s);
    const cells = 12;
    const cellW = (p.halfW * 2) / cells;

    ctx.save();
    // Checkered strip across the road
    for (let i = 0; i < cells; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f3f7ff' : '#0b0e1a';
      ctx.fillRect(p.x - p.halfW + i * cellW, p.y - stripH / 2, cellW + 0.5, stripH);
    }
    // Glowing overhead arch label
    const fontSize = Math.max(11, Math.round(22 * s));
    ctx.font = `900 ${fontSize}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 * s;
    ctx.fillText(label, p.x, p.y - 26 * s);
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawLevel1Hints() {
    if (state !== GameState.PLAYING || selectedLevel !== 0 || distance > 160) return;
    const msg = distance < 80
      ? 'Use ← → or A / D to steer around barriers'
      : 'Press SPACE for a short Rocket Burst · Reach the FINISH!';
    ctx.save();
    ctx.font = '700 15px "Segoe UI", sans-serif';
    const textW = ctx.measureText(msg).width;
    const padX = 18;
    const boxW = textW + padX * 2;
    const boxH = 34;
    const bx = (W - boxW) / 2;
    const by = 22;

    ctx.fillStyle = 'rgba(8, 12, 28, 0.78)';
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f3f7ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, W / 2, by + boxH / 2);
    ctx.restore();
  }

  function drawEntity(e) {
    const p = project(e.laneX, e.z);
    const s = p.scale;

    ctx.save();
    ctx.translate(p.x, p.y);

    if (e.type === 'pad') {
      // Boost pad strip on road
      const w = 68 * s;
      const h = 24 * s;
      ctx.fillStyle = 'rgba(0, 240, 255, 0.22)';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = Math.max(1.5, 3 * s);
      ctx.beginPath();
      ctx.moveTo(-w * 0.34, h * 0.25);
      ctx.lineTo(0, -h * 0.32);
      ctx.lineTo(w * 0.34, h * 0.25);
      ctx.stroke();
    } else if (e.type === 'barrier') {
      // Neon road barrier
      const w = 78 * s;
      const h = 32 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 4 * s, w * 0.52, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#232946';
      ctx.strokeStyle = '#ff2a85';
      ctx.lineWidth = Math.max(1.5, 2.5 * s);
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.strokeRect(-w / 2, -h, w, h);

      // Diagonal hazard stripes
      ctx.fillStyle = '#ffb800';
      for (let i = -1; i <= 1; i++) {
        ctx.fillRect(i * w * 0.28 - w * 0.08, -h + 4 * s, w * 0.16, h - 8 * s);
      }

      // Glowing indicator dot for moving barriers (Level 2+)
      if (e.moving) {
        ctx.fillStyle = '#00f0ff';
        ctx.beginPath();
        ctx.arc(0, -h - 6 * s, Math.max(2, 4.5 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (e.type === 'bike') {
      // Rival cyber bike
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 4 * s, 26 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rear wheel
      ctx.fillStyle = '#0b0e1a';
      ctx.fillRect(-7 * s, -22 * s, 14 * s, 24 * s);
      // Chassis
      ctx.fillStyle = '#1b223d';
      ctx.strokeStyle = e.color;
      ctx.lineWidth = Math.max(1.5, 2.2 * s);
      ctx.beginPath();
      ctx.moveTo(0, -48 * s);
      ctx.lineTo(18 * s, -18 * s);
      ctx.lineTo(12 * s, -4 * s);
      ctx.lineTo(-12 * s, -4 * s);
      ctx.lineTo(-18 * s, -18 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Taillight glow
      ctx.fillStyle = e.color;
      ctx.fillRect(-10 * s, -14 * s, 20 * s, 5 * s);
    } else {
      // Pickups (orb, nitro, shield)
      const bob = Math.sin(e.bob || 0) * 6 * s;
      const r = 16 * s;
      ctx.translate(0, -24 * s + bob);
      const col = e.type === 'nitro' ? '#ffb800' : e.type === 'shield' ? '#38f9a1' : '#00f0ff';

      ctx.shadowColor = col;
      ctx.shadowBlur = 18 * s;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.85, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  function drawPlayer() {
    const p = project(player.laneX, PLAYER_Z);
    const s = p.scale * 1.08;

    // Blink during invulnerability
    if (player.invulnTimer > 0 && Math.floor(elapsed * 16) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.45;
    } else {
      ctx.save();
    }

    ctx.translate(p.x, p.y);
    ctx.rotate(player.lean);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 12 * s, 30 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twin rocket flames
    const flicker = 0.85 + Math.random() * 0.35;
    const flameLen = (player.boosting ? 56 : 26) * s * flicker;
    for (const ox of [-14 * s, 14 * s]) {
      const fGrad = ctx.createLinearGradient(ox, 6 * s, ox, 6 * s + flameLen);
      if (player.boosting) {
        fGrad.addColorStop(0, '#ffffff');
        fGrad.addColorStop(0.35, '#00f0ff');
        fGrad.addColorStop(1, 'rgba(0, 110, 255, 0)');
      } else {
        fGrad.addColorStop(0, '#fff3a1');
        fGrad.addColorStop(0.45, '#ff7b2b');
        fGrad.addColorStop(1, 'rgba(255, 42, 133, 0)');
      }
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(ox - 5 * s, 6 * s);
      ctx.lineTo(ox + 5 * s, 6 * s);
      ctx.lineTo(ox, 6 * s + flameLen);
      ctx.closePath();
      ctx.fill();
    }

    // Rear tire
    ctx.fillStyle = '#090d1a';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2 * s;
    ctx.fillRect(-8 * s, -16 * s, 16 * s, 24 * s);
    ctx.strokeRect(-8 * s, -16 * s, 16 * s, 24 * s);

    // Side thruster pods
    ctx.fillStyle = '#1d2747';
    ctx.strokeStyle = '#00f0ff';
    ctx.fillRect(-21 * s, -14 * s, 11 * s, 22 * s);
    ctx.strokeRect(-21 * s, -14 * s, 11 * s, 22 * s);
    ctx.fillRect(10 * s, -14 * s, 11 * s, 22 * s);
    ctx.strokeRect(10 * s, -14 * s, 11 * s, 22 * s);

    // Main bike fairing
    ctx.fillStyle = '#121933';
    ctx.strokeStyle = player.boosting ? '#00f0ff' : '#ff2a85';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.moveTo(0, -56 * s);
    ctx.lineTo(18 * s, -18 * s);
    ctx.lineTo(12 * s, 4 * s);
    ctx.lineTo(-12 * s, 4 * s);
    ctx.lineTo(-18 * s, -18 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rider torso & racing jacket shoulders
    ctx.fillStyle = '#0e1326';
    ctx.beginPath();
    ctx.ellipse(0, -30 * s, 12 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Jacket accent stripes
    ctx.fillStyle = player.boosting ? '#00f0ff' : '#ff2a85';
    ctx.fillRect(-10 * s, -36 * s, 4 * s, 12 * s);
    ctx.fillRect(6 * s, -36 * s, 4 * s, 12 * s);

    // Helmet & reflective visor
    ctx.fillStyle = '#f3f7ff';
    ctx.beginPath();
    ctx.arc(0, -49 * s, 10.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = player.boosting ? '#00f0ff' : '#ff2a85';
    ctx.beginPath();
    ctx.ellipse(0, -50 * s, 7.8 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Visor glint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.ellipse(-2.5 * s, -51.5 * s, 2.8 * s, 1.2 * s, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Shield aura when invulnerable
    if (player.invulnTimer > 0) {
      ctx.strokeStyle = 'rgba(56, 249, 161, 0.75)';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.arc(0, -24 * s, 42 * s, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Overheat warning label above bike on canvas
    if (player.overheated) {
      ctx.fillStyle = '#ff4d6d';
      ctx.font = `800 ${Math.round(13 * s)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('OVERHEAT', 0, -72 * s);
    }

    ctx.restore();
  }

  function drawParticles() {
    for (const pt of particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSpeedLines() {
    if (state !== 'playing' && !player.boosting) return;
    const alpha = player.boosting ? 0.34 : Math.max(0, (speed - 200) / 700);
    if (alpha <= 0.02) return;
    ctx.strokeStyle = player.boosting
      ? `rgba(0, 240, 255, ${alpha.toFixed(2)})`
      : `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    ctx.lineWidth = player.boosting ? 2 : 1.2;
    for (const sl of speedLines) {
      ctx.beginPath();
      ctx.moveTo(sl.x, sl.y);
      ctx.lineTo(sl.x, sl.y + sl.len);
      ctx.stroke();
    }
  }

  function render() {
    ctx.save();
    if (shake > 0.2) {
      const sx = (Math.random() - 0.5) * shake;
      const sy = (Math.random() - 0.5) * shake;
      ctx.translate(sx, sy);
    }

    drawBackground();
    drawRoad();

    // Painter's algorithm: sort far to near
    const sorted = entities.slice().sort((a, b) => a.z - b.z);
    for (const e of sorted) drawEntity(e);

    drawPlayer();
    drawParticles();
    drawSpeedLines();
    // Urgent countdown banner on canvas when <= 8 seconds remain
    if (state === GameState.PLAYING && timeLeft !== null && timeLeft <= 8) {
      const msg = `HURRY! ${Math.ceil(timeLeft)}s LEFT`;
      ctx.save();
      ctx.font = '900 16px "Segoe UI", sans-serif';
      const w = ctx.measureText(msg).width + 36;
      const bx = (W - w) / 2;
      const by = 22;
      ctx.fillStyle = 'rgba(255, 42, 85, 0.24)';
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx, by, w, 34, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, W / 2, by + 17);
      ctx.restore();
    }

    drawLevel1Hints();

    ctx.restore();
  }

  function loop(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (state === GameState.PLAYING) {
      update(dt);
    } else if (state === GameState.MENU) {
      // Gentle attract-mode animation on start screen
      elapsed += dt;
      roadScroll += dt * 0.85;
      curve = Math.sin(elapsed * 0.5) * 0.35;
    }

    render();
    rafId = requestAnimationFrame(loop);
  }

  // Prevent duplicate animation loops
  function startLoop() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(loop);
  }

  renderLives();
  updateHUD();
  setState(GameState.MENU);
  startLoop();
})();
