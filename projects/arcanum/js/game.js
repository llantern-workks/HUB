/* ============================================================
   GAME v9 — PIXEL ART + новые звуки
   ============================================================ */

var Game = {
  canvas: null, ctx: null, W: 0, H: 0, dpr: 1,
  state: 'menu', lastTime: 0, accumulator: 0,
  player: null, enemies: [], projectiles: [], enemyProjectiles: [],
  particles: [], pickups: [], damageTexts: [], meteors: [],
  camX: 0, camY: 0, shakeAmt: 0, shakeX: 0, shakeY: 0,
  wave: 0, waveActive: false, spawnQueue: [], spawnTimer: 0,
  kills: 0, score: 0, best: 0,
  upgradeChoices: [], boltCooldown: 0,
  bgRunes: [], nebulae: [], stars: [],
  touches: {}, moveTouchId: null, aimTouchId: null,
  moveVec: { x: 0, y: 0 }, aimVec: { x: 1, y: 0 },
  aimActive: false, mouseDown: false, keys: {},
  spellBtns: [], pauseBtn: null,
  lockTarget: null, lockTimer: 0,
  comboCount: 0, comboTimer: 0,
  screenFlash: 0, screenFlashColor: '#ffffff',
  _playerTrailTimer: 0,
  bossActive: null,
  mageClass: null,
  bloodMoonActive: false,
  bloodMoonScoreMul: 1,
  performanceMode: false,
  activeSpells: [],
  meta: { souls: 0, totalSouls: 0, stats: {}, spells: {}, spellsUnlocked: [], spellsLoadout: [], spellSlots: 4, achievements: {} },
  spatialGrid: null,
  frameTimes: [],
  lowQuality: false,
  _qualityCooldown: 0,
  maxParticles: 320,
  maxProjectiles: 150,
  maxEnemyProjectiles: 60,
  maxDamageTexts: 40,
  maxEnemies: 60,
  vignetteCanvas: null,
  _bloodMoonCanvas: null,
  _hurtFlashCanvas: null,
  _beamEffect: null,
  _poisonClouds: [],
  runKills: 0,
  flawlessWaves: 0,
  currentWaveTookDamage: false,
  maxCritStreak: 0,
  currentCritStreak: 0,
  bossesKilled: 0,
  bloodMoonsSurvived: 0,
  pendingRunes: 0,
  runeChoices: [],
  relicChoices: [],
  reactionCount: 0,
  _lastTapTime: 0,
  autoAim: true,
  /* Зоны опасности арены (лужи/стены/кольца боссов) */
  hazards: [],
  maxHazards: 14,
  /* Статусы игрока для HUD: яд, ожог, шок — короткие, не массив */
  playerStatuses: { poison: 0, burn: 0, shock: 0, exposed: 0 },
  /* Прогресс волны для HUD */
  waveTotal: 0,
  waveKills: 0,
  /* Причина смерти */
  deathCause: '',
  deathCauseIcon: '☠',
  deathCauseKind: 'unknown',
  /* Ключевые руны: счётчик стеков для индикации */
  keyRuneCount: 0,

  init: function () {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.spatialGrid = new SpatialGrid(120);

    this.loadMeta();
    this.resize();
    var self = this;
    window.addEventListener('resize', function () { self.resize(); });
    window.addEventListener('orientationchange', function () { setTimeout(function () { self.resize(); }, 200); });
    document.addEventListener('fullscreenchange', function () { self.resize(); });
    document.addEventListener('webkitfullscreenchange', function () { self.resize(); });

    this.best = parseInt(Storage.get('arcanum_best', '0'), 10) || 0;
    var bestEl = document.getElementById('best-score');
    if (bestEl) bestEl.textContent = Utils.formatNum(this.best);
    this.updateSoulsDisplay();

    var savedClass = Storage.get('arcanum_class', 'classic');
    this.mageClass = (savedClass && savedClass !== 'classic') ? savedClass : null;

    this.buildHUD();
    this.bindUI();
    this.bindInput();
    this.generateBgRunes();
    this.generateNebula();
    this.generateStars();
    Book.init();
    this.setState('menu');
    
    // Запуск музыки меню
    setTimeout(function() {
      if (Audio2.ctx && !Audio2.muted) Music.play('menu');
    }, 1000);

    this.lastTime = performance.now();
    requestAnimationFrame(function (t) { self.loop(t); });
  },

  loadMeta: function () {
    try {
      var raw = Storage.get('arcanum_meta', '');
      if (raw) {
        var parsed = JSON.parse(raw);
        this.meta = {
          souls: parsed.souls || 0,
          totalSouls: parsed.totalSouls || 0,
          stats: parsed.stats || {},
          spells: parsed.spells || {},
          spellsUnlocked: parsed.spellsUnlocked || [],
          spellsLoadout: parsed.spellsLoadout || [],
          spellSlots: parsed.spellSlots || 4,
          achievements: parsed.achievements || {},
          bestWave: parsed.bestWave || 0,
          totalKillsAllTime: parsed.totalKillsAllTime || 0
        };
      }
    } catch (e) {
      this.meta = {
        souls: 0, totalSouls: 0, stats: {}, spells: {},
        spellsUnlocked: [], spellsLoadout: [], spellSlots: 4,
        achievements: {}, bestWave: 0, totalKillsAllTime: 0
      };
    }

    if (!this.meta.spellsUnlocked || this.meta.spellsUnlocked.length === 0) {
      this.meta.spellsUnlocked = ['nova', 'fireball', 'chain', 'meteor'];
    }
    if (!this.meta.spellsLoadout || this.meta.spellsLoadout.length === 0) {
      this.meta.spellsLoadout = this.meta.spellsUnlocked.slice(0, 4);
    }
    if (!this.meta.spellSlots) this.meta.spellSlots = 4;
    if (!this.meta.achievements) this.meta.achievements = {};
    if (!this.meta.totalKillsAllTime) this.meta.totalKillsAllTime = 0;
    if (!this.meta.bestWave) this.meta.bestWave = 0;

    while (this.meta.spellsLoadout.length > this.meta.spellSlots) {
      this.meta.spellsLoadout.pop();
    }
  },

  saveMeta: function () {
    Storage.set('arcanum_meta', JSON.stringify(this.meta));
    this.updateSoulsDisplay();
  },

  updateSoulsDisplay: function () {
    var s = Utils.formatNum(this.meta.souls);
    var a = document.getElementById('menu-souls');
    if (a) a.textContent = s;
    var b = document.getElementById('cover-souls');
    if (b) b.textContent = s;
  },

  resize: function () {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.canvas.width = Math.floor(this.W * this.dpr);
    this.canvas.height = Math.floor(this.H * this.dpr);
    this.canvas.style.width = this.W + 'px';
    this.canvas.style.height = this.H + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.generateStars();
    this.buildUiCaches();
  },

  buildUiCaches: function () {
    var W = this.W, H = this.H;
    var vc = document.createElement('canvas');
    vc.width = W; vc.height = H;
    var vctx = vc.getContext('2d');
    var vg = vctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.55, 'rgba(10,5,25,0.18)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    vctx.fillStyle = vg;
    vctx.fillRect(0, 0, W, H);
    this.vignetteCanvas = vc;

    var bmc = document.createElement('canvas');
    bmc.width = W; bmc.height = H;
    var bctx = bmc.getContext('2d');
    var bg = bctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
    bg.addColorStop(0, 'rgba(180,20,20,0)');
    bg.addColorStop(0.6, 'rgba(180,20,20,0.08)');
    bg.addColorStop(1, 'rgba(120,10,10,0.36)');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, W, H);
    var mx = W - 70, my = 100;
    bctx.globalAlpha = 0.75;
    var moonG = bctx.createRadialGradient(mx, my, 0, mx, my, 40);
    moonG.addColorStop(0, '#ff3333'); moonG.addColorStop(0.6, '#8a1010'); moonG.addColorStop(1, 'rgba(120,10,10,0)');
    bctx.fillStyle = moonG;
    bctx.beginPath(); bctx.arc(mx, my, 40, 0, 6.2832); bctx.fill();
    bctx.globalAlpha = 0.6;
    bctx.fillStyle = '#a01c1c';
    bctx.beginPath(); bctx.arc(mx, my, 22, 0, 6.2832); bctx.fill();
    bctx.globalAlpha = 1;
    this._bloodMoonCanvas = bmc;

    var hc = document.createElement('canvas');
    hc.width = W; hc.height = H;
    var hctx = hc.getContext('2d');
    var hg = hctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.72);
    hg.addColorStop(0, 'rgba(255,60,80,0)');
    hg.addColorStop(1, 'rgba(255,60,80,0.4)');
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, W, H);
    this._hurtFlashCanvas = hc;
  },

  generateBgRunes: function () {
    this.bgRunes = [];
    for (var i = 0; i < 16; i++) {
      this.bgRunes.push({
        x: Math.random() * 2400 - 1200,
        y: Math.random() * 2400 - 1200,
        s: 0.4 + Math.random() * 0.8,
        a: 0.05 + Math.random() * 0.11,
        rot: Math.random() * 6.28,
        glyph: Utils.pick(['✦', '✧', '✶', '◆', '◇', '❖'])
      });
    }
  },

  generateNebula: function () {
    this.nebulae = [];
    var palette = ['#3a1d6b', '#5c2a94', '#1d3a6b', '#2a1d4a', '#4a1d5c'];
    for (var i = 0; i < 5; i++) {
      var size = 400;
      var c = document.createElement('canvas');
      c.width = size; c.height = size;
      var cx = c.getContext('2d');
      var g = cx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, palette[i % palette.length]);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      cx.fillStyle = g;
      cx.fillRect(0, 0, size, size);
      this.nebulae.push({
        canvas: c,
        x: (Math.random() - 0.5) * 2000,
        y: (Math.random() - 0.5) * 2000,
        r: 220 + Math.random() * 240,
        a: 0.10 + Math.random() * 0.10
      });
    }
  },

  generateStars: function () {
    this.stars = [];
    var count = Math.min(80, Math.floor((this.W * this.H) / 12000));
    for (var i = 0; i < count; i++) {
      this.stars.push({
        x: Math.random() * this.W,
        y: Math.random() * this.H,
        s: 0.6 + Math.random() * 1.3,
        phase: Math.random() * 6.28,
        speed: 0.4 + Math.random() * 0.8,
        color: Math.random() < 0.15 ? '#b56bff' : (Math.random() < 0.2 ? '#8ad4ff' : '#ffffff')
      });
    }
  },

  buildHUD: function () {
    this.spellBtns = [];
    for (var i = 0; i < 5; i++) {
      var btn = document.getElementById('btn-spell-' + i);
      if (btn) this.spellBtns.push(btn);
    }
    this.pauseBtn = document.getElementById('btn-pause');
    var self = this;
    if (this.pauseBtn) {
      this.pauseBtn.addEventListener('click', function () { self.togglePause(); });
    }
    var dashBtn = document.getElementById('btn-dash');
    this.dashBtn = dashBtn;
    if (dashBtn) {
      var dashPress = function (e) {
        e.preventDefault(); e.stopPropagation();
        Audio2.unlock();
        self.tryDash();
      };
      dashBtn.addEventListener('touchstart', dashPress, { passive: false });
      dashBtn.addEventListener('mousedown', dashPress);
    }
    var aimBtn = document.getElementById('btn-autoaim');
    if (aimBtn) {
      var syncAim = function () {
        self.autoAim = !self.autoAim;
        Storage.set('arcanum_autoaim', self.autoAim ? '1' : '0');
        aimBtn.textContent = self.autoAim ? '🎯 АВТО' : '🎯 ВРУЧНУЮ';
        aimBtn.classList.toggle('off', !self.autoAim);
        Audio2.uiClick();
        Utils.vibrate(15);
      };
      aimBtn.textContent = this.autoAim ? '🎯 АВТО' : '🎯 ВРУЧНУЮ';
      aimBtn.classList.toggle('off', !this.autoAim);
      aimBtn.addEventListener('click', syncAim);
    }
    for (var j = 0; j < this.spellBtns.length; j++) {
      (function (idx) {
        var btn = self.spellBtns[idx];
        var press = function (e) {
          e.preventDefault(); e.stopPropagation();
          Audio2.unlock();
          self.castSpell(idx);
        };
        var release = function (e) { if (e) { e.preventDefault(); e.stopPropagation(); } };
        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release, { passive: false });
        btn.addEventListener('touchcancel', release, { passive: false });
        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
      })(j);
    }
  },

  bindUI: function () {
    var $ = function (id) { return document.getElementById(id); };
    var self = this;
    var on = function (id, fn) { var el = $(id); if (el) el.addEventListener('click', fn); };
    on('btn-play',   function () { Audio2.unlock(); Audio2.uiClick(); self.showClassSelect(); });
    on('btn-retry',  function () { Audio2.uiClick(); self.startGame(); });
    on('btn-menu',   function () { Audio2.uiClick(); self.setState('menu'); });
    on('btn-quit',   function () { Audio2.uiClick(); self.setState('menu'); });
    on('btn-resume', function () { Audio2.uiClick(); self.resume(); });
    on('btn-book',      function () { Audio2.bookOpen(); self.openBook(); });
    on('btn-book-over', function () { Audio2.bookOpen(); self.openBook(); });
    on('btn-fullscreen',   function () { self.toggleFullscreen(); });
    on('btn-fullscreen-2', function () { self.toggleFullscreen(); });
    on('btn-class-back',   function () { Audio2.uiClick(); self.setState('menu'); });
    
    var btnMute = $('btn-mute');
    var btnMute2 = $('btn-mute-2');
    var toggleMute = function() {
      Audio2.setMuted(!Audio2.muted);
      var txt = Audio2.muted ? '🔇 ЗВУК' : '🔊 ЗВУК';
      if (btnMute) btnMute.textContent = txt;
      if (btnMute2) btnMute2.textContent = txt;
      if (Audio2.muted) Music.stop();
      else if (self.state === 'menu') Music.play('menu');
      else Music.play('combat');
    };
    if (btnMute) btnMute.addEventListener('click', toggleMute);
    if (btnMute2) btnMute2.addEventListener('click', toggleMute);
  },

  toggleFullscreen: function () {
    try {
      var el = document.documentElement;
      var isFs = document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement;
      if (!isFs) {
        if (el.requestFullscreen) el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        else if (el.msRequestFullscreen) el.msRequestFullscreen();
      } else {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        else if (document.msExitFullscreen) document.msExitFullscreen();
      }
    } catch (e) { }
  },

  showClassSelect: function () {
    var list = document.getElementById('class-list');
    if (!list) { this.startGame(); return; }
    list.innerHTML = '';
    var self = this;
    var allClasses = MAGE_CLASSES.concat([{
      id: 'classic', icon: '✦', name: 'Классик',
      desc: 'Сбалансированный маг без специализации. Все заклинания работают одинаково.',
      color: '#9d92c4'
    }]);
    for (var i = 0; i < allClasses.length; i++) {
      (function (cls) {
        var card = document.createElement('div');
        card.className = 'class-card ' + cls.id;
        card.innerHTML =
          '<div class="class-card-icon" style="color:' + cls.color + '">' + cls.icon + '</div>' +
          '<div class="class-card-body">' +
            '<div class="class-card-name">' + cls.name + '</div>' +
            '<div class="class-card-desc">' + cls.desc + '</div>' +
          '</div>';
        var handler = function (e) {
          if (e) { e.preventDefault(); e.stopPropagation(); }
          Audio2.uiClick();
          Utils.vibrate(20);
          self.mageClass = (cls.id === 'classic') ? null : cls.id;
          Storage.set('arcanum_class', self.mageClass || 'classic');
          self.startGame();
        };
        card.addEventListener('click', handler);
        card.addEventListener('touchstart', handler, { passive: false });
        list.appendChild(card);
      })(allClasses[i]);
    }
    this.setState('class');
  },

  openBook: function () {
    this.setState('book');
    Book.show();
  },

  showRelicChoice: function () {
    var taken = (this.player && this.player.relics) || [];
    var pool = [];
    for (var i = 0; i < RELICS.length; i++) {
      if (taken.indexOf(RELICS[i].id) === -1) pool.push(RELICS[i]);
    }
    if (pool.length === 0) return;
    this.relicChoices = Utils.shuffle(pool.slice()).slice(0, 2);

    var list = document.getElementById('relic-list');
    if (!list) return;
    list.innerHTML = '';
    var self = this;
    for (var c = 0; c < this.relicChoices.length; c++) {
      (function (idx) {
        var relic = self.relicChoices[idx];
        var card = document.createElement('button');
        card.className = 'relic-card';
        card.innerHTML =
          '<span class="relic-icon">' + relic.icon + '</span>' +
          '<span class="relic-body">' +
            '<span class="relic-name">' + relic.name + '</span>' +
            '<span class="relic-desc">' + relic.desc + '</span>' +
          '</span>';
        var pick = function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          self.applyRelic(idx);
        };
        card.addEventListener('click', pick);
        card.addEventListener('touchstart', pick, { passive: false });
        list.appendChild(card);
      })(c);
    }

    this.setState('relic');
    Audio2.achievement();
  },

  applyRelic: function (idx) {
    var relic = this.relicChoices[idx];
    if (!relic || !this.player) return;
    var p = this.player;
    relic.apply(p);
    if (!p.relics) p.relics = [];
    p.relics.push(relic.id);

    Audio2.buy();
    Utils.vibrate(50);
    this.spawnReactionLabel(p.x, p.y - p.radius - 12, relic.name.toUpperCase(), '#b56bff');
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(p.x, p.y, 140, 0.6, '#b56bff', 4));
    }
    this.refreshDashButton();
    this.setState('playing');
    /* После реликвии сразу выдаём карточки волны */
    this.showUpgrades();
  },

  setState: function (s) {
    this.state = s;
    var map = { menu: 'screen-menu', class: 'screen-class', upgrade: 'screen-upgrade', runes: 'screen-runes', relic: 'screen-relic', paused: 'screen-pause', over: 'screen-over', book: 'screen-book', playing: null };
    var ids = ['screen-menu', 'screen-class', 'screen-upgrade', 'screen-runes', 'screen-relic', 'screen-pause', 'screen-over', 'screen-book'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) el.classList.remove('active');
    }
    if (map[s]) {
      var target = document.getElementById(map[s]);
      if (target) target.classList.add('active');
    }
    var hud = document.getElementById('hud-buttons');
    if (hud) hud.style.display = (s === 'playing' || s === 'paused') ? 'block' : 'none';
    
    if (s === 'menu') { Music.play('menu'); }
    else if (s === 'playing') { 
      if (this.bloodMoonActive) Music.play('bloodmoon');
      else if (this.bossActive) Music.play('boss');
      else Music.play('combat'); 
    }
  },

  bindInput: function () {
    var canvas = this.canvas;
    var self = this;
    this.touches = {};

    var onStart = function (e) {
      e.preventDefault(); Audio2.unlock();
      if (self.state !== 'playing') return;
      var touches = e.changedTouches;
      for (var i = 0; i < touches.length; i++) {
        var t = touches[i];
        var x = t.clientX, y = t.clientY;
        var side = x < self.W * 0.5 ? 'left' : 'right';
        if (self._isOverUI(x, y)) continue;
        /* Двойной тап по левой половине — рывок в сторону движения */
        if (side === 'left') {
          var now = performance.now();
          if (now - self._lastTapTime < 300) {
            self.tryDash();
            self._lastTapTime = 0;
          } else {
            self._lastTapTime = now;
          }
        }
        if (side === 'left' && self.moveTouchId === null) {
          self.moveTouchId = t.identifier;
          self.touches[t.identifier] = { x: x, y: y, startX: x, startY: y };
        } else if (side === 'right' && self.aimTouchId === null) {
          self.aimTouchId = t.identifier;
          self.aimActive = true;
          self.touches[t.identifier] = { x: x, y: y, startX: x, startY: y };
          self.updateAim(x, y);
        }
      }
    };

    var onMove = function (e) {
      e.preventDefault();
      if (self.state !== 'playing') return;
      var touches = e.changedTouches;
      for (var i = 0; i < touches.length; i++) {
        var t = touches[i];
        if (t.identifier === self.moveTouchId) {
          var d = self.touches[t.identifier];
          if (d) { d.x = t.clientX; d.y = t.clientY; }
        } else if (t.identifier === self.aimTouchId) {
          var d2 = self.touches[t.identifier];
          if (d2) { d2.x = t.clientX; d2.y = t.clientY; }
          self.updateAim(t.clientX, t.clientY);
        }
      }
    };

    var onEnd = function (e) {
      e.preventDefault();
      var touches = e.changedTouches;
      for (var i = 0; i < touches.length; i++) {
        var t = touches[i];
        delete self.touches[t.identifier];
        if (t.identifier === self.moveTouchId) {
          self.moveTouchId = null;
          self.moveVec.x = 0; self.moveVec.y = 0;
        }
        if (t.identifier === self.aimTouchId) {
          self.aimTouchId = null;
          self.aimActive = false;
        }
      }
    };

    canvas.addEventListener('touchstart', onStart, { passive: false });
    canvas.addEventListener('touchmove', onMove, { passive: false });
    canvas.addEventListener('touchend', onEnd, { passive: false });
    canvas.addEventListener('touchcancel', onEnd, { passive: false });

    canvas.addEventListener('mousedown', function (e) {
      Audio2.unlock();
      if (self.state !== 'playing') return;
      self.mouseDown = true;
      if (e.clientX >= self.W * 0.5) {
        self.aimActive = true;
        self.updateAim(e.clientX, e.clientY);
      }
    });
    canvas.addEventListener('mousemove', function (e) {
      if (self.state !== 'playing') return;
      if (self.aimActive) self.updateAim(e.clientX, e.clientY);
      if (e.buttons === 1 && e.clientX < self.W * 0.5) {
        var dx = e.clientX - self.W * 0.25;
        var dy = e.clientY - self.H * 0.5;
        var l = Math.sqrt(dx * dx + dy * dy) || 1;
        self.moveVec.x = dx / l; self.moveVec.y = dy / l;
      }
    });
    canvas.addEventListener('mouseup', function () {
      self.mouseDown = false; self.aimActive = false;
      self.moveVec.x = 0; self.moveVec.y = 0;
    });
    canvas.addEventListener('mouseleave', function () {
      self.mouseDown = false; self.aimActive = false;
      self.moveVec.x = 0; self.moveVec.y = 0;
    });

    window.addEventListener('keydown', function (e) {
      self.keys[e.key.toLowerCase()] = true;
      if (e.key === 'Escape') {
        if (self.state === 'playing') self.pause();
        else if (self.state === 'book') Book.closeBook();
        return;
      }
      if (self.state !== 'playing') return;
      if (e.repeat) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        self.tryDash();
        return;
      }
      var num = parseInt(e.key, 10);
      if (num >= 1 && num <= 5) {
        e.preventDefault();
        self.castSpell(num - 1);
      }
    });
    window.addEventListener('keyup', function (e) { self.keys[e.key.toLowerCase()] = false; });
  },

  _isOverUI: function (x, y) {
    var el = document.elementFromPoint ? document.elementFromPoint(x, y) : null;
    if (!el) return false;
    while (el) {
      if (el.id === 'btn-pause') return true;
      if (el.id === 'btn-dash') return true;
      if (el.id === 'btn-autoaim') return true;
      if (el.className && typeof el.className === 'string' && el.className.indexOf('spell-btn') !== -1) return true;
      el = el.parentNode;
    }
    return false;
  },

  updateAim: function (sx, sy) {
    if (!this.player) return;
    var wx = sx + this.camX, wy = sy + this.camY;
    var dx = wx - this.player.x, dy = wy - this.player.y;
    var l = Math.sqrt(dx * dx + dy * dy) || 1;
    this.aimVec.x = dx / l; this.aimVec.y = dy / l;
  },

  getAimAngle: function () {
    if (this.aimActive || this.mouseDown) {
      return Math.atan2(this.aimVec.y, this.aimVec.x);
    }
    var p = this.player;
    if (p) {
      if (Math.abs(p.vx) > 10 || Math.abs(p.vy) > 10) {
        return Math.atan2(p.vy, p.vx);
      }
      return p.facing;
    }
    return 0;
  },

  hasSpell: function (id) {
    for (var i = 0; i < this.activeSpells.length; i++) {
      if (this.activeSpells[i] && this.activeSpells[i].id === id) return true;
    }
    return false;
  },

  readMovement: function () {
    if (this.moveTouchId !== null) {
      var d = this.touches[this.moveTouchId];
      if (d) {
        var dx = d.x - d.startX, dy = d.y - d.startY;
        var l = Math.sqrt(dx * dx + dy * dy);
        if (l < 6) return { x: 0, y: 0 };
        var mag = Math.min(l / 60, 1);
        return { x: (dx / l) * mag, y: (dy / l) * mag };
      }
    }
    var kx = 0, ky = 0;
    if (this.keys) {
      if (this.keys['a'] || this.keys['arrowleft'])  kx -= 1;
      if (this.keys['d'] || this.keys['arrowright']) kx += 1;
      if (this.keys['w'] || this.keys['arrowup'])    ky -= 1;
      if (this.keys['s'] || this.keys['arrowdown'])  ky += 1;
    }
    return { x: kx, y: ky };
  },

  findAutoAimTarget: function (x, y, maxRange, preferAngle, coneRad) {
    var best = null, bestScore = Infinity;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead) continue;
      var d = Utils.dist(x, y, e.x, e.y);
      if (d > maxRange) continue;
      var score = d;
      if (e.isBoss) score *= 0.5;
      if (e.isElite) score *= 0.75;
      if (preferAngle !== undefined && coneRad !== undefined) {
        var a = Math.atan2(e.y - y, e.x - x);
        var diff = Math.abs(Utils.angleDiff(a, preferAngle));
        if (diff > coneRad) continue;
        score += diff * 120;
      }
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best;
  },

  /* Ближайший враг без конуса — для наведения заклинаний и базовой атаки.
     Игроку не нужно целиться: мы всегда бьём туда, где есть живая цель. */
  nearestEnemy: function (x, y, maxRange) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead) continue;
      var d = Utils.dist(x, y, e.x, e.y);
      if (d > maxRange) continue;
      var score = e.isBoss ? d * 0.55 : d;
      if (score < bestD) { bestD = score; best = e; }
    }
    return best;
  },

  /* Угол каста: если включён автоприцел и есть цель — ведём на неё,
     иначе — по направлению взгляда/движения. Возвращает {angle, target}. */
  resolveCast: function (maxRange, manual) {
    var p = this.player;
    var aimAngle = this.getAimAngle();
    if (!p) return { angle: aimAngle, target: null };
    if (manual) {
      var t0 = this.findAutoAimTarget(p.x, p.y, maxRange, aimAngle, Math.PI * 0.85);
      return { angle: t0 ? Math.atan2(t0.y - p.y, t0.x - p.x) : aimAngle, target: t0 };
    }
    var t = this.nearestEnemy(p.x, p.y, maxRange);
    if (t) return { angle: Math.atan2(t.y - p.y, t.x - p.x), target: t };
    return { angle: aimAngle, target: null };
  },

  tryDash: function () {
    if (this.state !== 'playing' || !this.player || this.player.dead) return;
    var p = this.player;
    var mv = this.readMovement();
    var angle;
    if (Math.abs(mv.x) > 0.1 || Math.abs(mv.y) > 0.1) angle = Math.atan2(mv.y, mv.x);
    else angle = this.getAimAngle();
    if (!p.dash(angle)) { Utils.vibrate(15); return; }
    Audio2.teleport();
    Utils.vibrate(25);
    p.invulnTimer = Math.max(p.invulnTimer, 0.2);
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(p.x, p.y, 46, 0.3, '#8ad4ff', 3));
      for (var i = 0; i < 8; i++) {
        var a = angle + Math.PI + (Math.random() - 0.5) * 1.2;
        var s = 90 + Math.random() * 120;
        this.particles.push(new Particle(p.x, p.y, Math.cos(a) * s, Math.sin(a) * s,
          0.32, Math.random() < 0.5 ? '#8ad4ff' : '#ffffff', 2 + Math.random() * 2));
      }
    }
  },

  /* Реакция стихий: визуал + урон по площади. Вызывается из Enemy._resolve. */
  onReaction: function (enemy, kind, dmg, radius) {
    var def = REACTIONS[kind];
    if (!def) return;
    var p = this.player;
    this.reactionCount++;
    var col = def.color;

    if (dmg > 0) {
      var isCrit = p && Math.random() < p.critChance;
      if (isCrit) this.registerCrit(); else this.registerNonCrit();
      var finalDmg = enemy.hurt(isCrit ? dmg * p.critMul : dmg);
      this.spawnDamageText(enemy.x, enemy.y - enemy.radius, finalDmg, isCrit, col);
      this.spawnReactionLabel(enemy.x, enemy.y - enemy.radius - 16, def.label, col);
      if (p) this.applyLifesteal(finalDmg);
      if (enemy.dead) this.onEnemyDeath(enemy);
    } else {
      this.spawnReactionLabel(enemy.x, enemy.y - enemy.radius - 16, def.label, col);
    }

    if (radius > 0) {
      for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e === enemy || e.dead) continue;
        var d = Utils.dist(enemy.x, enemy.y, e.x, e.y);
        if (d < radius + e.radius) {
          var splash = e.hurt(dmg * 0.5);
          this.spawnDamageText(e.x, e.y - e.radius, splash, false, col);
          e.knockback(Math.atan2(e.y - enemy.y, e.x - enemy.x), 140);
          if (e.dead) this.onEnemyDeath(e);
        }
      }
    }

    if (!this.performanceMode) {
      this.particles.push(new RingParticle(enemy.x, enemy.y, Math.max(radius, 46), 0.35, col, 3));
      for (var k = 0; k < 10; k++) {
        var a2 = Math.random() * 6.2832;
        var s2 = 70 + Math.random() * 140;
        this.particles.push(new Particle(enemy.x, enemy.y,
          Math.cos(a2) * s2, Math.sin(a2) * s2, 0.4, col, 2 + Math.random() * 2));
      }
    }
    this.shake(3);
    Audio2.enemyHit();
  },

  spawnReactionLabel: function (x, y, text, color) {
    if (this.damageTexts.length >= (this.performanceMode ? 20 : 40)) return;
    this.damageTexts.push({
      x: x, y: y, vx: 0, vy: -60, gravity: 40,
      life: 0.7, maxLife: 0.7,
      text: text, color: color, crit: false, label: true, rot: 0
    });
  },

  applyClassModifiers: function (p) {
    var cls = this.mageClass;
    if (!cls) return;
    if (cls === 'pyromancer') {
      p.damageMul *= 1.15;
      p.metaFireBurn += 4;
      /* Пиромант: огонь распространяется — гибель горящего поджигает соседей */
      p.classBurnSpread = 78;
    } else if (cls === 'cryomancer') {
      p.metaNovaDmg += 0.5;
      p.slowVuln = Math.max(p.slowVuln, 1.5);
      /* Криомант: заморозка добивает — замедлённый враг ниже 22% HP разбивается */
      p.frozenExecute = 0.22;
    } else if (cls === 'electromancer') {
      p.critChance += 0.20;
      p.manaRegen *= 0.8;
      p.metaChainRange += 60;
      p.chainMaxJumps = 6;
      /* Электромант: цепь растёт с каждым убийством */
      p.chainKillBonus = 0;
      p.chainScaling = true;
    }
  },

  buildActiveSpells: function () {
    var out = [];
    for (var i = 0; i < this.meta.spellsLoadout.length; i++) {
      var def = findSpellDef(this.meta.spellsLoadout[i]);
      if (def) out.push(def);
    }
    return out;
  },

  startGame: function () {
    this.player = new Player(0, 0);

    for (var i = 0; i < META_STATS.length; i++) {
      var up = META_STATS[i];
      var lvl = this.meta.stats[up.id] || 0;
      if (lvl > 0) up.apply(this.player, lvl);
    }
    for (var j = 0; j < META_SPELLS.length; j++) {
      var up2 = META_SPELLS[j];
      var lvl2 = this.meta.spells[up2.id] || 0;
      if (lvl2 > 0) up2.apply(this.player, lvl2);
    }
    this.applyClassModifiers(this.player);

    this.activeSpells = this.buildActiveSpells();

    this.enemies = []; this.projectiles = []; this.enemyProjectiles = [];
    this.particles = []; this.pickups = []; this.damageTexts = []; this.meteors = [];
    this._beamEffect = null;
    this._poisonClouds = [];
    this.camX = -this.W / 2; this.camY = -this.H / 2;
    this.shakeAmt = 0;
    this.wave = 0; this.waveActive = false;
    this.spawnQueue = []; this.spawnTimer = 0;
    this.kills = 0; this.score = 0; this.boltCooldown = 0;
    this.moveVec = { x: 0, y: 0 }; this.aimVec = { x: 1, y: 0 };
    this.aimActive = false; this.moveTouchId = null; this.aimTouchId = null;
    this.touches = {};
    this.lockTarget = null; this.lockTimer = 0;
    this.comboCount = 0; this.comboTimer = 0;
    this.screenFlash = 0;
    this._playerTrailTimer = 0;
    this.bossActive = null;
    this.bloodMoonActive = false;
    this.bloodMoonScoreMul = 1;
    this.performanceMode = false;
    this.lowQuality = false;
    this._qualityCooldown = 0;
    this.frameTimes = [];
    this.runKills = 0;
    this.flawlessWaves = 0;
    this.currentWaveTookDamage = false;
    this.maxCritStreak = 0;
    this.currentCritStreak = 0;
    this.bossesKilled = 0;
    this.bloodMoonsSurvived = 0;
    this.pendingRunes = 0;
    this.runeChoices = [];
    this.reactionCount = 0;
    this._lastTapTime = 0;
    this._playerPoison = 0;
    this._playerPoisonDps = 0;
    this.hazards = [];
    this.playerStatuses = { poison: 0, burn: 0, shock: 0, exposed: 0 };
    this.waveTotal = 0;
    this.waveKills = 0;
    this.deathCause = '';
    this.deathCauseIcon = '☠';
    this.deathCauseKind = 'unknown';
    this.keyRuneCount = 0;
    this.relicChoices = [];
    this.autoAim = Storage.get('arcanum_autoaim', '1') !== '0';

    this.setState('playing');
    this.updateSpellButtons();
    this.refreshDashButton();
    this.startWave();
  },

  pause: function () { if (this.state === 'playing') { this.renderPauseBuild(); this.setState('paused'); } },
  resume: function () { if (this.state === 'paused') this.setState('playing'); },

  /* Пауза — это витрина билда: без неё к 20-й волне игрок не помнит,
     что собрал, и не может осознанно строить архетип. */
  renderPauseBuild: function () {
    var el = document.getElementById('pause-build');
    if (!el) return;
    var p = this.player;
    if (!p) { el.innerHTML = ''; return; }
    var html = '';

    var relicHtml = '';
    var relics = p.relics || [];
    for (var i = 0; i < relics.length; i++) {
      var rd = null;
      for (var j = 0; j < RELICS.length; j++) if (RELICS[j].id === relics[i]) { rd = RELICS[j]; break; }
      if (rd) relicHtml += '<span class="build-chip relic" title="' + rd.desc + '">' + rd.icon + ' ' + rd.name + '</span>';
    }
    html += '<div class="build-row"><span class="build-label">Реликвии</span><span class="build-chips">' +
      (relicHtml || '<span class="build-empty">нет</span>') + '</span></div>';

    var evoHtml = '';
    for (var k = 0; k < EVOLUTIONS.length; k++) {
      var ev = EVOLUTIONS[k];
      if (p.evolutions && p.evolutions[ev.id]) {
        evoHtml += '<span class="build-chip evo">' + ev.icon + ' ' + ev.name + '</span>';
      }
    }
    html += '<div class="build-row"><span class="build-label">Эволюции</span><span class="build-chips">' +
      (evoHtml || '<span class="build-empty">нет</span>') + '</span></div>';

    var keyHtml = '', runeHtml = '';
    var ids = p.keyRuneIds || [];
    for (var ki = 0; ki < ids.length; ki++) {
      for (var kj = 0; kj < KEY_RUNES.length; kj++) {
        if (KEY_RUNES[kj].id === ids[ki]) {
          keyHtml += '<span class="build-chip key">' + KEY_RUNES[kj].icon + ' ' + KEY_RUNES[kj].name + '</span>';
        }
      }
    }
    var counts = p.runeCounts || {};
    for (var rid in counts) {
      for (var rj = 0; rj < RUNES.length; rj++) {
        if (RUNES[rj].id === rid) {
          var n = counts[rid];
          runeHtml += '<span class="build-chip rune">' + RUNES[rj].icon + ' ' + RUNES[rj].name + (n > 1 ? ' ×' + n : '') + '</span>';
          break;
        }
      }
    }
    html += '<div class="build-row"><span class="build-label">Руны</span><span class="build-chips">' +
      (keyHtml + runeHtml || '<span class="build-empty">нет</span>') + '</span></div>';

    var stats = [];
    stats.push('Урон ×' + p.damageMul.toFixed(2));
    stats.push('Крит ' + Math.round(p.critChance * 100) + '%');
    stats.push('Кд ×' + p.cooldownMul.toFixed(2));
    stats.push('HP ' + Math.round(p.maxHp));
    stats.push('Снаряды ' + p.projectiles);
    html += '<div class="build-row"><span class="build-label">Статы</span><span class="build-chips">' +
      stats.map(function (s) { return '<span class="build-chip stat">' + s + '</span>'; }).join('') + '</span></div>';

    var cls = null;
    for (var ci = 0; ci < MAGE_CLASSES.length; ci++) {
      if (MAGE_CLASSES[ci].id === this.mageClass) { cls = MAGE_CLASSES[ci]; break; }
    }
    html += '<div class="build-row"><span class="build-label">Волна</span><span class="build-chips">' +
      '<span class="build-chip stat">' + this.wave + '</span>' +
      '<span class="build-chip stat">убито ' + this.runKills + '</span>' +
      (cls ? '<span class="build-chip stat" style="color:' + cls.color + '">' + cls.icon + ' ' + cls.name + '</span>' : '') +
      '</span></div>';

    el.innerHTML = html;
  },
  togglePause: function () {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
  },

  gameOver: function () {
    Audio2.gameOver(); Utils.vibrate(200);
    if (this.score > this.best) {
      this.best = this.score;
      Storage.set('arcanum_best', this.best);
    }
    var earned = Math.floor(this.score / 60) + this.wave * 3;
    /* Реликвия «Сосуд душ» умножает добычу забега */
    if (this.player && this.player.relicSoulMul) {
      earned = Math.round(earned * this.player.relicSoulMul);
    }
    this.meta.souls += earned;
    this.meta.totalSouls += earned;
    this.meta.totalKillsAllTime = (this.meta.totalKillsAllTime || 0) + this.runKills;
    if (this.wave > (this.meta.bestWave || 0)) this.meta.bestWave = this.wave;
    this.saveMeta();
    this.checkAchievements();

    var ids = {
      'over-wave': this.wave, 'over-kills': this.kills,
      'over-score': Utils.formatNum(this.score),
      'over-best': Utils.formatNum(this.best),
      'best-score': Utils.formatNum(this.best)
    };
    for (var k in ids) {
      var el = document.getElementById(k);
      if (el) el.textContent = ids[k];
    }
    var soulsEl = document.getElementById('over-souls');
    if (soulsEl) soulsEl.textContent = '+' + earned;

    /* Причина смерти: одна строка, из последнего полученного урона.
       Без этого «ТЫ ПАЛ» не отвечает на главный вопрос — почему. */
    var causeEl = document.getElementById('over-cause');
    if (causeEl) {
      var lh = this.player && this.player.lastHurt;
      var causeName = this.deathCause;
      var causeIcon = this.deathCauseIcon || '☠';
      var causeKind = this.deathCauseKind || 'unknown';
      var danger = '#ff5b6e';
      if (!causeName && lh) {
        causeName = (lh.src && (lh.src.bossName || (lh.src.base && lh.src.base.name) || lh.src.name)) || 'Неизвестно';
        causeIcon = lh.icon || '☠';
      }
      if (this.deathCauseKind === 'poison' || (lh && lh.src && lh.src.name === 'Яд')) {
        causeKind = 'poison';
        causeIcon = '☠';
      }
      if (!causeName) { causeName = 'Неизвестно'; }
      var extra = '';
      if (this.bloodMoonActive) extra = 'Кровавая луна ×4 · ';
      else if (this.bossActive) extra = 'Босс на арене · ';
      causeEl.innerHTML =
        '<span class="cause-icon">' + causeIcon + '</span>' +
        '<span class="cause-body">' +
          '<span class="cause-label">ПРИЧИНА СМЕРТИ</span>' +
          '<span class="cause-name">' + extra + this.causeText(causeKind, causeName) + '</span>' +
        '</span>';
      causeEl.className = 'death-cause kind-' + causeKind;
    }

    this.setState('over');
    Music.play('menu');
  },

  /* Пояснение к причине: игрок должен понять, что именно его убило */
  causeText: function (kind, name) {
    if (kind === 'poison') return 'Яд · ' + name;
    if (kind === 'boss') return 'добил ' + name;
    if (kind === 'bloodmoon') return 'Кровавая луна · ' + name;
    if (kind === 'hazard') return 'зона · ' + name;
    return name;
  },

  /* Нормализованный источник урона — единый формат для HUD и экрана смерти.
     name/icon/kind, чтобы строка «причина смерти» не собиралась из угадываний. */
  srcFromEnemy: function (e) {
    if (!e) return { name: 'Враг', icon: '💥', kind: 'enemy' };
    if (e.isBoss) return { name: e.bossName || 'Босс', icon: '👹', kind: 'boss' };
    var base = e.base || ENEMY_TYPES[e.type] || {};
    var nm = base.name || 'Враг';
    if (e.isElite) nm = 'Элита · ' + nm + (e.affix ? ' (' + (ELITE_AFFIXES[e.affix] ? ELITE_AFFIXES[e.affix].name : '') + ')' : '');
    return { name: nm, icon: e.isElite ? '☠' : '👺', kind: 'enemy' };
  },

  srcFromHazard: function (hz) {
    return { name: hz && hz.name ? hz.name : 'Опасная зона', icon: (hz && hz.icon) || '☠', kind: 'hazard' };
  },

  onPlayerDamaged: function (src) {
    this.currentWaveTookDamage = true;
    this.currentCritStreak = 0;
    /* Запоминаем причину: экран смерти объясняет, а не просто считает */
    if (src && src.name) {
      this.deathCause = src.name;
      this.deathCauseIcon = src.icon || '☠';
      this.deathCauseKind = src.kind || 'enemy';
      return;
    }
    if (this.bloodMoonActive && !this.deathCause) {
      this.deathCause = 'Кровавая луна';
      this.deathCauseIcon = '🌑';
      this.deathCauseKind = 'bloodmoon';
    }
  },

  registerCrit: function () {
    this.currentCritStreak++;
    if (this.currentCritStreak > this.maxCritStreak) this.maxCritStreak = this.currentCritStreak;
  },

  registerNonCrit: function () {
    this.currentCritStreak = 0;
  },

  checkAchievements: function () {
    var stats = {
      totalKillsAllTime: this.meta.totalKillsAllTime || 0,
      runKills: this.runKills,
      flawlessWaves: this.flawlessWaves,
      maxCritStreak: this.maxCritStreak,
      bossesKilled: this.bossesKilled,
      bloodMoonsSurvived: this.bloodMoonsSurvived,
      spellsUnlocked: this.meta.spellsUnlocked.length,
      maxWave: Math.max(this.meta.bestWave || 0, this.wave || 0)
    };
    var unlocked = this.meta.achievements || {};
    var newlyUnlocked = [];
    for (var i = 0; i < ACHIEVEMENTS.length; i++) {
      var a = ACHIEVEMENTS[i];
      if (unlocked[a.id]) continue;
      var ok = false;
      try { ok = a.check(stats); } catch (e) { ok = false; }
      if (ok) {
        unlocked[a.id] = true;
        this.meta.achievements = unlocked;
        this.meta.souls += a.souls;
        newlyUnlocked.push(a);
      }
    }
    if (newlyUnlocked.length > 0) {
      this.saveMeta();
      for (var j = 0; j < newlyUnlocked.length; j++) {
        this.showAchievementPopup(newlyUnlocked[j]);
      }
    }
  },

  showAchievementPopup: function (a) {
    var container = document.getElementById('ach-popups');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'ach-popup';
    el.innerHTML =
      '<span class="ach-icon">' + a.icon + '</span>' +
      '<span>' + a.name + '</span>' +
      '<span class="ach-souls">+' + a.souls + ' ✦</span>';
    container.appendChild(el);
    Audio2.achievement();
    Utils.vibrate(60);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3200);
  },

  startWave: function () {
    this.wave++;
    this.waveActive = true;
    this.currentWaveTookDamage = false;
    this.waveKills = 0;

    if (this.wave >= 4 && this.wave % 5 !== 0) {
      if (Math.random() < 0.25) {
        this.bloodMoonActive = true;
        this.bloodMoonScoreMul = 4;
        this.screenFlash = 0.4;
        this.screenFlashColor = 'rgba(200,20,20,0.5)';
        Utils.vibrate(200);
        Audio2.bossAppear();
        this.shake(12);
        Music.play('bloodmoon');
      } else {
        this.bloodMoonActive = false;
        this.bloodMoonScoreMul = 1;
        if (!this.bossActive) Music.play('combat');
      }
    } else {
      this.bloodMoonActive = false;
      this.bloodMoonScoreMul = 1;
    }

    this.performanceMode = this.lowQuality || this.bloodMoonActive;

    if (this.wave % 5 === 0) {
      this.spawnQueue = ['imp', 'imp'];
      this.spawnBoss();
    } else {
      this.spawnQueue = this.buildWave(this.wave);
    }
    /* Всего врагов волны — знаменатель для полосы прогресса */
    this.waveTotal = this.spawnQueue.length + (this.wave % 5 === 0 ? 1 : 0);
    this.spawnTimer = 0.15;
  },

  spawnBoss: function () {
    var p = this.player;
    var minR = Math.max(this.W, this.H) * 0.7;
    var a = Math.random() * 6.2832;
    var x = p.x + Math.cos(a) * minR;
    var y = p.y + Math.sin(a) * minR;
    var bossType = pickBossType(this.wave);
    var boss = new Boss(x, y, this.wave, bossType);
    this.enemies.push(boss);
    this.bossActive = boss;
    this.shake(18);
    this.screenFlash = 0.45;
    this.screenFlashColor = boss.hexToRgba(boss.bossColor, 0.45);
    Audio2.bossAppear();
    Utils.vibrate(150);
    for (var i = 0; i < 4; i++) {
      this.particles.push(new RingParticle(x, y, 90 + i * 55, 0.9 + i * 0.1, boss.bossColor, 5 - i));
    }
    /* Столб энергии на месте появления — босса видно издалека */
    for (var k = 0; k < 22; k++) {
      var ka = (k / 22) * 6.2832;
      var ks = 90 + Math.random() * 150;
      this.particles.push(new Particle(x, y, Math.cos(ka) * ks, Math.sin(ka) * ks,
        0.7 + Math.random() * 0.4, k % 2 ? boss.bossColor : '#ffffff', 3 + Math.random() * 2));
    }
    Music.play('boss');
  },

  getMaxEnemiesForCurrentWave: function () {
    /* Потолок одновременно живущих врагов: 34 на старте, до 70 к 25-й волне.
       Спавн идёт порциями (3 за тик), поэтому это реально достижимо. */
    var base = 40 + Math.min(46, this.wave * 2.4);
    if (this.bloodMoonActive) base = Math.round(base * 0.85);
    return Math.round(base);
  },

  buildWave: function (wave) {
    var list = [];
    /* Бюджет волны: заметно жирнее прежнего, плюс мягкий рост после 20-й */
    var budget = 8 + wave * 5.5;
    if (wave > 20) budget *= Math.pow(1.12, wave - 20);
    budget = Math.min(budget, 220);

    var pool = ['imp', 'imp'];
    if (wave >= 2) pool.push('wraith');
    if (wave >= 3) pool.push('shade');
    if (wave >= 4) pool.push('brute');
    if (wave >= 6) pool.push('acolyte');

    var spent = 0, guard = 0;
    var avgCost = 1;
    while (spent < budget && guard++ < 900) {
      var type = Utils.pick(pool);
      var cost = ENEMY_TYPES[type].hp / 22;
      /* Раньше жадный break останавливал набор на первом «дорогом» ролле
         и волна недобирала врагов — берём до упора, пока хватает бюджета */
      if (spent + cost > budget + 2) {
        /* Пробуем дешёвый тип, чтобы не терять оставшийся бюджет впустую */
        var cheapOk = false;
        for (var pi = 0; pi < pool.length; pi++) {
          var c2 = ENEMY_TYPES[pool[pi]].hp / 22;
          if (spent + c2 <= budget + 2) {
            list.push(pool[pi]); spent += c2; cheapOk = true; break;
          }
        }
        if (!cheapOk) break;
        continue;
      }
      list.push(type); spent += cost;
    }
    var minCount = Math.min(12 + Math.floor(wave * 1.6), 64);
    while (list.length < minCount) list.push('imp');
    var cap = this.getMaxEnemiesForCurrentWave();
    while (list.length > cap) list.pop();
    Utils.shuffle(list);
    return list;
  },

  spawnEnemy: function (type) {
    var p = this.player;
    /* Спавн ближе к игроку: с 0.62 экрана до 0.46 — враги вступают в бой
       почти сразу, а не идут через полэкрана. Разброс тоже меньше. */
    var minR = Math.max(this.W, this.H) * 0.46;
    var maxR = minR + 110;
    var a = Math.random() * 6.2832;
    var r = minR + Math.random() * (maxR - minR);
    var x = p.x + Math.cos(a) * r;
    var y = p.y + Math.sin(a) * r;
    var eliteChance = Math.min(0.26, 0.08 + this.wave * 0.004);
    var isElite = Math.random() < eliteChance;
    var enemy = new Enemy(x, y, type, this.wave, isElite);
    if (this.bloodMoonActive) {
      enemy.maxHp = Math.round(enemy.maxHp * 1.3);
      enemy.hp = enemy.maxHp;
      enemy.damage *= 1.15;
    }
    this.enemies.push(enemy);
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(x, y, isElite ? 60 : 40, 0.4, isElite ? '#ffc857' : ENEMY_TYPES[type].color, isElite ? 3 : 2));
      var spCount = isElite ? 10 : 6;
      for (var i = 0; i < spCount; i++) {
        if (this.particles.length >= this.maxParticles) break;
        var pa = Math.random() * 6.2832;
        var ps = 40 + Math.random() * 80;
        this.particles.push(new Particle(x, y, Math.cos(pa) * ps, Math.sin(pa) * ps,
          0.3 + Math.random() * 0.25, isElite ? '#ffc857' : ENEMY_TYPES[type].color, 2 + Math.random() * 2));
      }
    }
  },

  updateWaves: function (dt) {
    if (!this.waveActive) return;
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        var count = Math.min(this.spawnQueue.length, 5);
        var cap = this.getMaxEnemiesForCurrentWave() + 8;
        for (var i = 0; i < count; i++) {
          if (this.enemies.length >= cap) break;
          this.spawnEnemy(this.spawnQueue.shift());
        }
        /* Раньше волна растекалась по 0.7с на порцию из 2-3 врагов — отсюда
           ощущение «долгих» первых волн. Теперь пачка из 5 каждые 0.16с. */
        this.spawnTimer = Math.max(0.12, 0.34 - this.wave * 0.008);
      }
    } else if (this.enemies.length === 0) {
      this.waveActive = false;
      this.score += 25 * this.wave * this.bloodMoonScoreMul;

      if (!this.currentWaveTookDamage) {
        this.flawlessWaves++;
      } else {
        this.flawlessWaves = 0;
      }
      if (this.bloodMoonActive) {
        this.bloodMoonsSurvived++;
      }

      if (this.wave > (this.meta.bestWave || 0)) this.meta.bestWave = this.wave;
      this.checkAchievements();

      Audio2.levelUp(); Utils.vibrate(40);
      /* Сначала раздаём накопленные руны уровня, потом карточки волны */
      if (this.pendingRunes > 0) this.showRunes();
      else this.showUpgrades();
    }
  },

  showRunes: function () {
    var lvlEl = document.getElementById('rune-level');
    if (lvlEl && this.player) lvlEl.textContent = this.player.level;
    var takenKeys = (this.player.keyRunes || 0);
    var available = [];
    for (var i = 0; i < RUNES.length; i++) {
      var r = RUNES[i];
      if (r.maxStacks) {
        var cur = (this.player.runeCounts && this.player.runeCounts[r.id]) || 0;
        if (cur >= r.maxStacks) continue;
      }
      available.push(r);
    }
    /* Ключевые руны не выпадают повторно и даются как отдельный слот:
       гарантируем одну ключевую карточку в раскладе, а не «может повезёт» */
    var keyPool = [];
    if (takenKeys < 3) {
      for (var ki = 0; ki < KEY_RUNES.length; ki++) {
        var kr = KEY_RUNES[ki];
        if ((this.player.runeCounts && this.player.runeCounts[kr.id]) ||
            (this.player.keyRuneIds && this.player.keyRuneIds.indexOf(kr.id) !== -1)) continue;
        keyPool.push(kr);
      }
    }
    var picked = Utils.shuffle(available.slice()).slice(0, 3);
    if (keyPool.length > 0) {
      var keyPick = Utils.pick(keyPool);
      /* Ключевая руна занимает один из трёх слотов, обычные — остальные два */
      picked = [keyPick].concat(Utils.shuffle(available.slice()).filter(function (r) { return r !== keyPick; }).slice(0, 2));
    }
    if (picked.length < 3) {
      /* Все обычные руны выбраны до максимума — добираем любые, чтобы был выбор */
      var extraPool = RUNES.slice();
      while (picked.length < 3 && extraPool.length > 0) {
        var cand = extraPool.splice(Math.floor(Math.random() * extraPool.length), 1)[0];
        if (picked.indexOf(cand) === -1) picked.push(cand);
      }
    }
    this.runeChoices = Utils.shuffle(picked);

    var list = document.getElementById('rune-list');
    if (!list) { this.pendingRunes = 0; return; }
    list.innerHTML = '';
    var self = this;
    var cards = [];
    for (var c = 0; c < this.runeChoices.length; c++) {
      (function (idx) {
        var rune = self.runeChoices[idx];
        var card = document.createElement('button');
        card.className = 'rune-card' + (rune.key ? ' is-key' : '');
        card.innerHTML =
          '<span class="rune-icon">' + rune.icon + '</span>' +
          '<span class="rune-body">' +
            '<span class="rune-name">' + rune.name +
              (rune.key ? ' <span class="rune-key-tag">КЛЮЧЕВАЯ</span>' : '') + '</span>' +
            '<span class="rune-desc">' + rune.desc + '</span>' +
          '</span>';
        card.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          self.applyRune(idx);
        });
        card.addEventListener('touchstart', function (e) {
          e.preventDefault(); e.stopPropagation();
          self.applyRune(idx);
        }, { passive: false });
        list.appendChild(card);
        cards.push(card);
      })(c);
    }

    this.setState('runes');
    for (var ci = 0; ci < cards.length; ci++) {
      (function (card) {
        setTimeout(function () { card.classList.add('revealed'); }, 60);
      })(cards[ci]);
    }
  },

  applyRune: function (idx) {
    var rune = this.runeChoices[idx];
    if (!rune || !this.player) return;
    var p = this.player;
    rune.apply(p);
    if (!p.runeCounts) p.runeCounts = {};
    p.runeCounts[rune.id] = (p.runeCounts[rune.id] || 0) + 1;
    if (rune.key) {
      if (!p.keyRuneIds) p.keyRuneIds = [];
      if (p.keyRuneIds.indexOf(rune.id) === -1) p.keyRuneIds.push(rune.id);
      p.keyRunes = p.keyRuneIds.length;
      this.keyRuneCount = p.keyRunes;
    }

    Audio2.cardFlip();
    Audio2.levelUp();
    Utils.vibrate(30);
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(p.x, p.y, 90, 0.45, '#ffc857', 3));
    }
    this.spawnReactionLabel(p.x, p.y - p.radius - 10, rune.name.toUpperCase(), '#ffc857');

    this.pendingRunes = Math.max(0, this.pendingRunes - 1);
    if (this.pendingRunes > 0) {
      this.showRunes();
    } else {
      this.refreshDashButton();
      this.setState('playing');
      if (!this.waveActive && this.enemies.length === 0) this.showUpgrades();
    }
  },

  showUpgrades: function () {
    var waveEl = document.getElementById('up-wave');
    if (waveEl) waveEl.textContent = this.wave;

    var available = [];
    for (var i = 0; i < UPGRADES.length; i++) {
      var up = UPGRADES[i];
      if (up.maxLevel) {
        var cur = (this.player.upgradeCounts && this.player.upgradeCounts[up.id]) || 0;
        if (cur >= up.maxLevel) continue;
      }
      available.push(up);
    }
    /* Трейдофф в пул: гарантированно один на волну, чтобы цена выбора
       присутствовала в каждом раскладе, а не через раз */
    var tradeoff = null;
    var tpool = [];
    for (var ti = 0; ti < TRADEOFF_UPGRADES.length; ti++) {
      var tu = TRADEOFF_UPGRADES[ti];
      if (tu.maxLevel) {
        var tcur = (this.player.upgradeCounts && this.player.upgradeCounts[tu.id]) || 0;
        if (tcur >= tu.maxLevel) continue;
      }
      tpool.push(tu);
    }
    if (tpool.length > 0) {
      tradeoff = Utils.pick(tpool);
    }

    /* Эволюции: доступны, если условие выполнено и ещё не взята */
    var evolutions = [];
    for (var ei = 0; ei < EVOLUTIONS.length; ei++) {
      var ev = EVOLUTIONS[ei];
      if (this.player.evolutions && this.player.evolutions[ev.id]) continue;
      var ok = false;
      try { ok = ev.need(this.player); } catch (e) { ok = false; }
      if (ok) evolutions.push(ev);
    }

    /* Если уникальных апгрейдов меньше 3 — добираем уже взятыми,
       но лимит maxLevel не нарушаем (иначе «Расщепление» падало сверх 2 уровней) */
    if (available.length < 3) {
      for (var f = 0; f < UPGRADES.length && available.length < 3; f++) {
        if (available.indexOf(UPGRADES[f]) === -1) available.push(UPGRADES[f]);
      }
    }

    var pool = Utils.shuffle(available.slice());
    var choices = pool.slice(0, 3);

    /* Одна карточка может стать эволюцией — приоритет над обычным апгрейдом */
    if (evolutions.length > 0) {
      choices[0] = Utils.pick(evolutions);
    }
    /* Одна карточка может стать трейдоффом */
    if (tradeoff) {
      choices[choices.length - 1] = tradeoff;
    }

    var hasMulti = false, hasPierce = false;
    for (var j = 0; j < choices.length; j++) {
      if (choices[j].id === 'multi') hasMulti = true;
      if (choices[j].id === 'pierce') hasPierce = true;
    }
    if (hasMulti && hasPierce) {
      for (var k = 3; k < pool.length; k++) {
        if (pool[k].id !== 'multi' && pool[k].id !== 'pierce') {
          for (var m = 0; m < choices.length; m++) {
            if (choices[m].id === 'pierce') {
              choices[m] = pool[k];
              break;
            }
          }
          break;
        }
      }
    }

    this.upgradeChoices = [];
    for (var n = 0; n < 3; n++) {
      var cdef = choices[n] || UPGRADES[n % UPGRADES.length];
      var isEvolution = false;
      for (var q = 0; q < EVOLUTIONS.length; q++) if (EVOLUTIONS[q].id === cdef.id) isEvolution = true;
      this.upgradeChoices.push({ def: cdef, rarity: isEvolution ? 'legendary' : rollRarity(), evolution: isEvolution });
    }

    var list = document.getElementById('upgrade-list');
    if (!list) { this.setState('playing'); return; }
    list.innerHTML = '';
    var self = this;
    var cards = [];

    for (var c = 0; c < this.upgradeChoices.length; c++) {
      (function (idx) {
        var choice = self.upgradeChoices[idx];
        var rarity = RARITIES[choice.rarity];
        var actualValue = (choice.def.base || 0) * rarity.mult;
        /* У эволюций desc — строка, у обычных апгрейдов — функция от значения */
        var actualDesc = (typeof choice.def.desc === 'function')
          ? choice.def.desc(actualValue)
          : String(choice.def.desc || '');
        var priceHtml = choice.def.offset
          ? '<div class="card-price">Цена: ' + choice.def.offset + '</div>'
          : '';

        /* Текущий стек: игрок должен видеть, что апгрейд на максимуме */
        var curLvl = (self.player.upgradeCounts && self.player.upgradeCounts[choice.def.id]) || 0;
        var maxLvl = choice.def.maxLevel || 0;
        var lvlHtml = '';
        if (!choice.evolution && choice.def.maxLevel) {
          var isMax = curLvl >= maxLvl;
          lvlHtml = '<div class="card-level' + (isMax ? ' is-max' : '') + '">' +
            (isMax ? 'МАКС ' + maxLvl + '/' + maxLvl : 'Ур. ' + (curLvl + 1) + ' / ' + maxLvl) +
            '</div>';
        } else if (!choice.evolution && curLvl > 0) {
          lvlHtml = '<div class="card-level">Взято ×' + curLvl + '</div>';
        }

        var container = document.createElement('div');
        container.className = 'card-flip-container' + (choice.evolution ? ' is-evolution' : '');
        container.innerHTML =
          '<div class="card-flip-inner">' +
            '<div class="card-face card-back"></div>' +
            '<div class="card-face card-front rarity-' + choice.rarity + '">' +
              '<span class="rarity-badge ' + choice.rarity + '">' + (choice.evolution ? 'ЭВОЛЮЦИЯ' : rarity.label) + '</span>' +
              '<div class="card-icon">' + choice.def.icon + '</div>' +
              '<div class="card-body">' +
                '<div class="card-name">' + choice.def.name + '</div>' +
                '<div class="card-desc">' + actualDesc + '</div>' +
                lvlHtml +
                priceHtml +
              '</div>' +
            '</div>' +
          '</div>';

        var handler = function (e) {
          e.preventDefault(); e.stopPropagation();
          if (!container.classList.contains('clickable')) return;
          Audio2.uiClick(); Utils.vibrate(30);
          self.applyUpgrade(idx);
        };
        container.addEventListener('click', handler);
        container.addEventListener('touchstart', handler, { passive: false });

        list.appendChild(container);
        cards.push(container);
      })(c);
    }

    this.setState('upgrade');

    for (var ci = 0; ci < cards.length; ci++) {
      (function (idx, card) {
        setTimeout(function () { card.classList.add('revealed'); }, 100 + idx * 120);
        setTimeout(function () { card.classList.add('flipped'); Audio2.cardFlip(); }, 650 + idx * 350);
        setTimeout(function () { card.classList.add('clickable'); }, 1150 + idx * 350);
      })(ci, cards[ci]);
    }
  },

  applyUpgrade: function (idx) {
    var choice = this.upgradeChoices[idx];
    if (!choice || !this.player) return;
    var rarity = RARITIES[choice.rarity];
    var p = this.player;

    if (choice.evolution) {
      /* Эволюция: фиксированный эффект, без множителя редкости */
      choice.def.apply(p);
      this.spawnReactionLabel(p.x, p.y - p.radius - 14, 'ЭВОЛЮЦИЯ: ' + choice.def.name.toUpperCase(), '#ffc857');
    } else {
      var actualValue = choice.def.base * rarity.mult;
      choice.def.apply(p, actualValue);
    }

    if (!p.upgradeCounts) p.upgradeCounts = {};
    p.upgradeCounts[choice.def.id] = (p.upgradeCounts[choice.def.id] || 0) + 1;

    var particleCount = this.performanceMode ? 8 : 20;
    for (var i = 0; i < particleCount; i++) {
      var a = Math.random() * 6.2832;
      var s = 80 + Math.random() * 140;
      var pt = new Particle(p.x, p.y, Math.cos(a) * s, Math.sin(a) * s,
        0.5 + Math.random() * 0.5, i % 3 === 0 ? '#ffffff' : rarity.color, 2 + Math.random() * 3);
      pt.drag = 0.9;
      this.particles.push(pt);
    }
    this.particles.push(new RingParticle(p.x, p.y, 130, 0.6, rarity.color, 4));
    this.particles.push(new RingParticle(p.x, p.y, 90, 0.45, '#ffffff', 2));

    if (choice.rarity === 'legendary') {
      this.screenFlash = 0.15;
      this.screenFlashColor = 'rgba(255,200,87,0.4)';
      Utils.vibrate(60);
    } else if (choice.rarity === 'epic') {
      this.screenFlash = 0.08;
      this.screenFlashColor = 'rgba(181,107,255,0.3)';
    }

    this.startWave();
    this.setState('playing');
  },

  castSpell: function (index) {
    if (this.state !== 'playing') return;
    var p = this.player;
    if (!p || p.dead) return;
    if (index >= this.activeSpells.length) return;
    var spell = this.activeSpells[index];
    if (!spell) return;
    if (p.spellDisabled && p.spellDisabled[index]) return;
    if (p.cd[index] > 0) return;
    var cost = Math.round(spell.cost * (p.spellCostMod ? p.spellCostMod[index] : 1) * (p.spellCostMul || 1));
    if (p.mana < cost) { Utils.vibrate(15); return; }
    p.mana -= cost;
    var cdMul = p.spellCdMod ? p.spellCdMod[index] : 1;
    p.cd[index] = spell.cooldown * p.cooldownMul * cdMul;
    p.castFlash = 0.15;
    Utils.vibrate(20);

    switch (spell.id) {
      case 'nova': this.castNova(p); break;
      case 'fireball': this.castFireball(p); break;
      case 'chain': this.castChain(p); break;
      case 'meteor': this.castMeteor(p); break;
      case 'shield': this.castShield(p); break;
      case 'teleport': this.castTeleport(p); break;
      case 'frostbolt': this.castFrostbolt(p); break;
      case 'poison': this.castPoison(p); break;
      case 'heal': this.castHeal(p); break;
      case 'beam': this.castBeam(p); break;
    }
  },

  castNova: function (p) {
    Audio2.ice();
    /* Радиус уважает aoeMul: ключевая руна «Единый фокус» платит за скорость */
    var radius = 175 * (p.aoeMul || 1);
    var dmg = 34 * p.damageMul * (1 + (p.metaNovaDmg || 0));
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(p.x, p.y, radius, 0.7, '#7fdcff', 5));
      this.particles.push(new RingParticle(p.x, p.y, radius * 0.75, 0.5, '#b7ecff', 3));
    }
    var count = this.performanceMode ? 10 : 30;
    for (var i = 0; i < count; i++) {
      var a = (i / count) * 6.2832;
      var s = 160 + Math.random() * 140;
      if (this.particles.length >= this.maxParticles) break;
      var pt = new Particle(p.x, p.y, Math.cos(a) * s, Math.sin(a) * s,
        0.4 + Math.random() * 0.35, i % 3 === 0 ? '#ffffff' : '#7fdcff', 2 + Math.random() * 3);
      pt.drag = 0.9;
      this.particles.push(pt);
    }
    this.shake(7);
    this.screenFlash = 0.12;
    this.screenFlashColor = 'rgba(127,220,255,0.35)';
    for (var j = 0; j < this.enemies.length; j++) {
      var e = this.enemies[j];
      if (e.dead) continue;
      var d = Utils.dist(p.x, p.y, e.x, e.y);
      if (d < radius + e.radius) {
        var isCrit = Math.random() < p.critChance;
        var final = isCrit ? dmg * p.critMul : dmg;
        if (isCrit) this.registerCrit(); else this.registerNonCrit();
        e.hurt(final);
        e.applySlow(0.45, 2.6);
        var ang = Math.atan2(e.y - p.y, e.x - p.x);
        e.knockback(ang, 190);
        this.spawnDamageText(e.x, e.y - e.radius, final, isCrit, '#7fdcff');
        this.applyLifesteal(final);
        if (e.dead) this.onEnemyDeath(e);
      }
    }
  },

  castFireball: function (p) {
    Audio2.fireball();
    var dmg = 46 * p.damageMul;
    var cast = this.resolveCast(700);
    var fireAngle = cast.angle;
    var target = cast.target;
    if (target) {
      this.lockTarget = target;
      this.lockTimer = 0.55;
      Audio2.uiClick();
      if (!this.performanceMode) {
        this.particles.push(new RingParticle(target.x, target.y, target.radius + 22, 0.35, '#ff9a3c', 2));
      }
    }
    if (this.projectiles.length >= this.maxProjectiles) return;
    var burnAmount = 6 + (p.metaFireBurn || 0);
    var pr = new Projectile(p.x, p.y, fireAngle, 520, dmg,
      { radius: 9, color: '#ff7a3c', life: 1.8, burn: burnAmount, knockback: 90 });
    pr.isFireball = true;
    pr.target = target;
    pr.homing = target ? (7 + (p.metaFireHoming || 0)) : 0;
    this.projectiles.push(pr);
    this.screenFlash = 0.06;
    this.screenFlashColor = 'rgba(255,140,50,0.25)';
  },

  castChain: function (p) {
    Audio2.lightning();
    /* Электромант: каждое убийство в цепи добавляет прыжок и дальность */
    var maxJumps = (p.chainMaxJumps || 4) + (p.chainKillBonus || 0);
    var range = 220 + (p.metaChainRange || 0) + (p.chainKillBonus || 0) * 40;
    var dmgBase = 26 * p.damageMul;
    var current = { x: p.x, y: p.y };
    var hit = [];
    var points = [{ x: p.x, y: p.y }];

    for (var j = 0; j < maxJumps; j++) {
      var best = null, bestD = Infinity;
      for (var k = 0; k < this.enemies.length; k++) {
        var e = this.enemies[k];
        if (e.dead) continue;
        var already = false;
        for (var h = 0; h < hit.length; h++) if (hit[h] === e) { already = true; break; }
        if (already) continue;
        var d = Utils.dist(current.x, current.y, e.x, e.y);
        if (d < range && d < bestD) { bestD = d; best = e; }
      }
      if (!best) break;
      hit.push(best);
      points.push({ x: best.x, y: best.y });
      var isCrit = Math.random() < p.critChance;
      if (isCrit) this.registerCrit(); else this.registerNonCrit();
      var dmg = isCrit ? dmgBase * p.critMul : dmgBase;
      var real = best.hurt(dmg);
      /* Молния накладывает разряд: с холодом даёт «Хрупкость», с огнём — «Плазму».
         Порядок важен: сначала разряд, потом замедление, иначе цепь сама себе реакцию. */
      best.applyShock(dmgBase * 0.25, 2.2);
      best.applySlow(0.75, 0.8);
      /* Эволюция «Гроза»: цепь оглушает — враг стоит 0.4с */
      if (p.chainStun) {
        best.stunTimer = Math.max(best.stunTimer || 0, 0.4);
      }
      this.spawnDamageText(best.x, best.y - best.radius, real, isCrit, '#9ee8ff');
      this.applyLifesteal(real);
      if (best.dead) {
        /* Цепь электроманта: убийство удлиняет следующую цепь */
        if (p.chainScaling) {
          p.chainKillBonus = Math.min(8, (p.chainKillBonus || 0) + 1);
          this.spawnReactionLabel(best.x, best.y - best.radius - 14, 'ЦЕПЬ +1', '#9ee8ff');
        }
        this.onEnemyDeath(best);
      }
      current = { x: best.x, y: best.y };
    }

    if (!this.performanceMode) {
      for (var ii = 0; ii < points.length - 1; ii++) {
        var a = points[ii], b = points[ii + 1];
        for (var seg = 0; seg < 8; seg++) {
          var t = seg / 8;
          if (this.particles.length >= this.maxParticles) break;
          this.particles.push(new Particle(
            Utils.lerp(a.x, b.x, t) + (Math.random() - 0.5) * 20,
            Utils.lerp(a.y, b.y, t) + (Math.random() - 0.5) * 20,
            (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80,
            0.28, seg % 2 ? '#9ee8ff' : '#ffffff', 2 + Math.random() * 2
          ));
        }
      }
    }
    if (points.length > 1) { this.shake(5); this.screenFlash = 0.08; this.screenFlashColor = 'rgba(158,232,255,0.25)'; }
  },

  castMeteor: function (p) {
    Audio2.fireball();
    var cast = this.resolveCast(700);
    var tx, ty;
    if (cast.target) {
      tx = cast.target.x;
      ty = cast.target.y;
      this.lockTarget = cast.target;
      this.lockTimer = 1.0;
    } else {
      tx = p.x + Math.cos(cast.angle) * 250;
      ty = p.y + Math.sin(cast.angle) * 250;
    }
    var meteor = {
      x: tx, y: ty, delay: 1.0, maxDelay: 1.0,
      radius: 200 * (p.aoeMul || 1), damage: 120 * p.damageMul,
      impacted: false, dead: false
    };
    this.meteors.push(meteor);
    Utils.vibrate(30);
    Audio2.uiClick();
  },

  castShield: function (p) {
    Audio2.shield();
    p.invulnTimer = 5;
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(p.x, p.y, 80, 0.5, '#88ddff', 4));
      this.particles.push(new RingParticle(p.x, p.y, 55, 0.35, '#ffffff', 2));
      for (var i = 0; i < 20; i++) {
        var a = (i / 20) * 6.2832;
        var s = 80 + Math.random() * 100;
        if (this.particles.length >= this.maxParticles) break;
        this.particles.push(new Particle(p.x, p.y, Math.cos(a) * s, Math.sin(a) * s,
          0.5, i % 2 ? '#88ddff' : '#ffffff', 3));
      }
    }
    this.screenFlash = 0.1;
    this.screenFlashColor = 'rgba(136,221,255,0.3)';
    Utils.vibrate(30);
  },

  castTeleport: function (p) {
    Audio2.teleport();
    /* Телепорт в сторону движения, иначе — в сторону взгляда/цели */
    var mv = this.readMovement();
    var angle = (Math.abs(mv.x) > 0.1 || Math.abs(mv.y) > 0.1)
      ? Math.atan2(mv.y, mv.x)
      : this.getAimAngle();
    var dist = 250;

    if (!this.performanceMode) {
      for (var i = 0; i < 15; i++) {
        this.particles.push(new Particle(
          p.x + (Math.random() - 0.5) * 30,
          p.y + (Math.random() - 0.5) * 30,
          (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60,
          0.4, '#b56bff', 2.5));
      }
    }
    p.x += Math.cos(angle) * dist;
    p.y += Math.sin(angle) * dist;
    p.invulnTimer = 0.3;
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(p.x, p.y, 60, 0.4, '#b56bff', 3));
      for (var j = 0; j < 15; j++) {
        this.particles.push(new Particle(
          p.x + (Math.random() - 0.5) * 30,
          p.y + (Math.random() - 0.5) * 30,
          (Math.random() - 0.5) * 100, (Math.random() - 0.5) * 100,
          0.5, '#b56bff', 3));
      }
    }
    this.screenFlash = 0.08;
    this.screenFlashColor = 'rgba(181,107,255,0.3)';
    Utils.vibrate(25);
  },

  castFrostbolt: function (p) {
    Audio2.ice();
    var dmg = 30 * p.damageMul;
    var cast = this.resolveCast(760);
    var angle = cast.angle;
    if (this.projectiles.length >= this.maxProjectiles) return;
    var pr = new Projectile(p.x, p.y, angle, 700, dmg, {
      radius: 8, color: '#a0e0ff', life: 1.4,
      pierce: 3, slowFactor: 0.35, slowDuration: 2.5, knockback: 40
    });
    pr.isFrost = true;
    pr.target = cast.target;
    pr.homing = cast.target ? 3.5 : 0;
    this.projectiles.push(pr);
    this.screenFlash = 0.05;
    this.screenFlashColor = 'rgba(160,224,255,0.25)';
  },

  castPoison: function (p) {
    Audio2.poison();
    var cast = this.resolveCast(520);
    var tx = p.x + Math.cos(cast.angle) * 200;
    var ty = p.y + Math.sin(cast.angle) * 200;
    if (cast.target) { tx = cast.target.x; ty = cast.target.y; }
    var radius = 150 * (p.aoeMul || 1);
    var poisonDps = 10 * p.damageMul;
    var poisonDur = 5;

    this._poisonClouds.push({
      x: tx, y: ty, radius: radius,
      life: poisonDur, maxLife: poisonDur
    });

    if (!this.performanceMode) {
      for (var i = 0; i < 40; i++) {
        var a = (i / 40) * 6.2832;
        var rr = Math.random() * radius;
        var px = tx + Math.cos(a) * rr;
        var py = ty + Math.sin(a) * rr;
        if (this.particles.length >= this.maxParticles) break;
        this.particles.push(new Particle(px, py,
          (Math.random() - 0.5) * 30, -20 - Math.random() * 20,
          0.8 + Math.random() * 0.4,
          Math.random() < 0.5 ? '#8aff4d' : '#4dcc30', 2 + Math.random() * 3));
      }
    }
    this.particles.push(new RingParticle(tx, ty, radius, 0.7, 'rgba(140,255,80,0.6)', 3));

    for (var j = 0; j < this.enemies.length; j++) {
      var e = this.enemies[j];
      if (e.dead) continue;
      if (Utils.dist(tx, ty, e.x, e.y) < radius + e.radius) {
        e.applyPoison(poisonDps, poisonDur);
      }
    }
    this.screenFlash = 0.08;
    this.screenFlashColor = 'rgba(140,255,80,0.25)';
    Utils.vibrate(30);
  },

  castHeal: function (p) {
    Audio2.heal();
    var healAmt = p.maxHp * 0.4;
    p.heal(healAmt);
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(p.x, p.y, 90, 0.6, '#4ce39a', 4));
      this.particles.push(new RingParticle(p.x, p.y, 50, 0.4, '#ffffff', 2));
      for (var i = 0; i < 25; i++) {
        var a = Math.random() * 6.2832;
        var s = 40 + Math.random() * 100;
        if (this.particles.length >= this.maxParticles) break;
        this.particles.push(new Particle(p.x, p.y,
          Math.cos(a) * s, Math.sin(a) * s - 30,
          0.6 + Math.random() * 0.3,
          Math.random() < 0.5 ? '#4ce39a' : '#8aff80', 2 + Math.random() * 3));
      }
    }
    this.spawnDamageText(p.x, p.y - p.radius - 6, healAmt, false, '#4ce39a');
    this.screenFlash = 0.1;
    this.screenFlashColor = 'rgba(100,255,150,0.25)';
    Utils.vibrate(25);
  },

  castBeam: function (p) {
    Audio2.beam();
    var cast = this.resolveCast(760);
    var angle = cast.angle;
    var len = 500;
    var dmgBase = 80 * p.damageMul;
    var hitCount = 0;

    var cosA = Math.cos(angle);
    var sinA = Math.sin(angle);

    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead) continue;
      var dx = e.x - p.x;
      var dy = e.y - p.y;
      var proj = dx * cosA + dy * sinA;
      if (proj < -e.radius || proj > len + e.radius) continue;
      var perpX = dx - proj * cosA;
      var perpY = dy - proj * sinA;
      var perpDist = Math.sqrt(perpX * perpX + perpY * perpY);
      if (perpDist < 25 + e.radius) {
        var isCrit = Math.random() < p.critChance;
        if (isCrit) this.registerCrit(); else this.registerNonCrit();
        var dmg = isCrit ? dmgBase * p.critMul : dmgBase;
        e.hurt(dmg);
        this.spawnDamageText(e.x, e.y - e.radius, dmg, isCrit, '#ffff80');
        this.applyLifesteal(dmg);
        if (e.dead) this.onEnemyDeath(e);
        hitCount++;
      }
    }

    this._beamEffect = {
      x1: p.x, y1: p.y,
      x2: p.x + cosA * len,
      y2: p.y + sinA * len,
      life: 0.35,
      maxLife: 0.35
    };

    if (!this.performanceMode) {
      for (var j = 0; j < 25; j++) {
        var t = j / 25;
        var bx = p.x + cosA * len * t + (Math.random() - 0.5) * 12;
        var by = p.y + sinA * len * t + (Math.random() - 0.5) * 12;
        if (this.particles.length >= this.maxParticles) break;
        this.particles.push(new Particle(bx, by, 0, 0, 0.5, j % 2 ? '#ffff80' : '#ffffff', 3));
      }
    }
    this.shake(8);
    this.screenFlash = 0.15;
    this.screenFlashColor = 'rgba(255,255,150,0.4)';
    Utils.vibrate(35);
  },

  updateMeteors: function (dt) {
    var p = this.player;
    for (var mi = this.meteors.length - 1; mi >= 0; mi--) {
      var mt = this.meteors[mi];
      mt.delay -= dt;
      if (!mt.impacted && mt.delay <= 0) {
        mt.impacted = true;
        Audio2.meteor();
        for (var i = 0; i < this.enemies.length; i++) {
          var e = this.enemies[i];
          if (e.dead) continue;
          var d = Utils.dist(mt.x, mt.y, e.x, e.y);
          if (d < mt.radius + e.radius) {
            var isCrit = Math.random() < p.critChance;
            if (isCrit) this.registerCrit(); else this.registerNonCrit();
            var dmg = isCrit ? mt.damage * p.critMul : mt.damage;
            e.hurt(dmg);
            e.knockback(Math.atan2(e.y - mt.y, e.x - mt.x), 320);
            e.applyBurn(8, 3);
            this.spawnDamageText(e.x, e.y - e.radius, dmg, isCrit, '#ff9a3c');
            this.applyLifesteal(dmg);
            if (e.dead) this.onEnemyDeath(e);
          }
        }
        this.shake(20);
        this.screenFlash = 0.4;
        this.screenFlashColor = 'rgba(255,140,50,0.55)';
        Utils.vibrate(120);
        if (!this.performanceMode) {
          this.particles.push(new RingParticle(mt.x, mt.y, mt.radius, 0.7, '#ff9a3c', 6));
          this.particles.push(new RingParticle(mt.x, mt.y, mt.radius * 1.3, 1.0, 'rgba(255,180,80,0.4)', 4));
          for (var k = 0; k < 30; k++) {
            if (this.particles.length >= this.maxParticles) break;
            var a = Math.random() * 6.2832;
            var s = 150 + Math.random() * 300;
            this.particles.push(new Particle(mt.x, mt.y,
              Math.cos(a) * s, Math.sin(a) * s,
              0.5 + Math.random() * 0.6,
              Math.random() < 0.5 ? '#ffb066' : '#ffd166', 3 + Math.random() * 3));
          }
        }
      }
      if (mt.impacted) mt.delay -= dt;
      if (mt.impacted && mt.delay < -0.6) mt.dead = true;
      if (mt.dead) this.meteors.splice(mi, 1);
    }
  },

  applyLifesteal: function (dmg) {
    var p = this.player;
    if (p.lifesteal > 0) p.heal(dmg * p.lifesteal);
  },

  /* Единый расчёт множителя урона игрока по цели.
     Здесь же живут уникальные механики классов и ключевые руны. */
  damageMultiplier: function (p, en, baseDist) {
    var mul = 1;
    if (this.mageClass === 'cryomancer' && en.slowTimer > 0) mul *= 1.5;
    if (p.slowVuln > 1 && en.slowTimer > 0) mul *= p.slowVuln;
    if (p.closeRangeBonus > 0 && baseDist !== undefined) {
      mul *= baseDist < 150 ? (1 + p.closeRangeBonus) : 0.8;
    }
    if (p.berserk) mul *= 1 + (1 - p.hp / p.maxHp);
    /* Неподвижная печать: стоял 0.9с — бьёшь на +60% */
    if (p.stillFocus && p.stillTimer >= 0.9) mul *= 1.6;
    /* Босс в окне уязвимости — ещё раз множитель сверху (сам hurt уже ×2) */
    if (en.isBoss && en.exposed > 0) mul *= 1;
    return mul;
  },

  /* Криомант: замедлённый и почти мёртвый враг разбивается насмерть */
  tryFreezeExecute: function (en) {
    var p = this.player;
    if (!p || !p.frozenExecute || !en || en.dead || en.isBoss) return false;
    if (this.mageClass !== 'cryomancer') return false;
    var overkill = en.freezeExecute(p.frozenExecute);
    if (overkill === false) return false;
    this.spawnReactionLabel(en.x, en.y - en.radius - 12, 'ЛЕДЯНАЯ КАЗНЬ', '#7fdcff');
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(en.x, en.y, en.radius * 3.2, 0.4, '#b7ecff', 3));
    }
    Audio2.ice();
    this.onEnemyDeath(en);
    return true;
  },

  updateBasicAttack: function (dt) {
    var p = this.player;
    this.boltCooldown -= dt;
    var holding = this.aimActive || this.mouseDown;
    if (!holding || this.boltCooldown > 0) return;
    var interval = 0.26 * p.cooldownMul;
    this.boltCooldown = interval;
    Audio2.shoot();

    /* Автоприцел: посох сам ведётся на ближайшую цель, целиться не нужно.
       Если врагов рядом нет — стреляем по направлению взгляда. */
    var baseAngle = this.getAimAngle();
    var target = this.autoAim ? this.nearestEnemy(p.x, p.y, 620) : null;
    if (target) {
      baseAngle = Math.atan2(target.y - p.y, target.x - p.x);
      this.aimVec.x = Math.cos(baseAngle);
      this.aimVec.y = Math.sin(baseAngle);
    }

    var count = p.projectiles;
    var spread = count > 1 ? 0.13 : 0;
    /* Ключевая руна «Единый фокус»: снаряды не разлетаются — бьют в одну точку */
    if (p.focusCast) spread = 0;
    var perShotMul = count > 1 ? Math.pow(0.92, count - 1) : 1;
    for (var i = 0; i < count; i++) {
      if (this.projectiles.length >= this.maxProjectiles) break;
      var offset = (i - (count - 1) / 2) * spread;
      var a = baseAngle + offset;
      var dmg = 13 * p.damageMul * perShotMul;
      this.projectiles.push(new Projectile(p.x, p.y, a, 640, dmg, {
        radius: 5, color: '#8ad4ff', life: 1.1,
        pierce: p.boltPierce, burn: p.boltBurn
      }));
    }
    p.castFlash = 0.08;
  },

  /* ---------- ЗОНЫ ОПАСНОСТИ АРЕНЫ ---------- */
  spawnHazardFor: function (boss, anchor, opts) {
    if (!boss) return null;
    var x, y;
    if (opts && opts.x !== undefined) {
      x = opts.x; y = opts.y;
    } else if (anchor === 'player' && this.player) {
      x = this.player.x; y = this.player.y;
    } else {
      x = boss.x; y = boss.y;
    }
    var cfg = {};
    for (var k in opts) if (k !== 'x' && k !== 'y') cfg[k] = opts[k];
    return this.spawnHazard(x, y, cfg);
  },

  spawnHazard: function (x, y, opts) {
    if (this.hazards.length >= this.maxHazards) {
      /* Старейшую зону убираем: арена не должна превратиться в кашу */
      this.hazards.shift();
    }
    var hz = new HazardZone(x, y, opts);
    this.hazards.push(hz);
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(x, y, hz.radius, 0.5, hz.color, 3));
    }
    return hz;
  },

  updateHazards: function (dt) {
    var p = this.player;
    for (var i = this.hazards.length - 1; i >= 0; i--) {
      var hz = this.hazards[i];
      var dealt = hz.update(dt, p);
      if (dealt > 0 && p) {
        this.spawnDamageText(p.x, p.y - p.radius - 6, dealt, false, hz.color);
        this.playerStatuses.burn = Math.max(this.playerStatuses.burn, 0.6);
        if (p.lastHurt) p.lastHurt.src = this.srcFromHazard(hz);
        Audio2.playerHurt();
        this.onPlayerDamaged(this.srcFromHazard(hz));
        if (p.dead) { this.gameOver(); return; }
      }
      if (hz.dead) this.hazards.splice(i, 1);
    }
  },

  update: function (dt) {
    if (this.state !== 'playing') return;
    var p = this.player;
    if (!p) return;

    this.performanceMode = this.lowQuality || this.bloodMoonActive;
    var effMaxParticles = this.performanceMode ? 140 : 320;
    var effMaxDamageTexts = this.performanceMode ? 20 : 40;

    var mv = this.readMovement();
    p.update(dt, mv.x, mv.y);
    this.updateBasicAttack(dt);

    if (!this.performanceMode && (Math.abs(p.vx) > 20 || Math.abs(p.vy) > 20)) {
      this._playerTrailTimer -= dt;
      if (this._playerTrailTimer <= 0) {
        this._playerTrailTimer = 0.06;
        if (this.particles.length < effMaxParticles) {
          this.particles.push(new Particle(
            p.x + (Math.random() - 0.5) * 16,
            p.y + 4 + Math.random() * 8,
            (Math.random() - 0.5) * 40, -20 - Math.random() * 10,
            0.55, Math.random() < 0.5 ? '#b56bff' : '#8ad4ff', 2 + Math.random() * 2));
        }
      }
    }

    if (this.screenFlash > 0) this.screenFlash -= dt;
    if (this.lockTimer > 0) this.lockTimer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    if (this._beamEffect) {
      this._beamEffect.life -= dt;
      if (this._beamEffect.life <= 0) this._beamEffect = null;
    }

    for (var pci = this._poisonClouds.length - 1; pci >= 0; pci--) {
      this._poisonClouds[pci].life -= dt;
      if (this._poisonClouds[pci].life <= 0) this._poisonClouds.splice(pci, 1);
    }

    this.updateMeteors(dt);
    this.updateHazards(dt);
    if (this.player && this.player.dead) return;

    for (var i = this.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies[i];
      if (e.dead) {
        this.enemies.splice(i, 1);
        if (e === this.bossActive) {
          this.bossActive = null;
          this.bossesKilled++;
          /* Зоны босса гаснут вместе с ним: добивать игрока после победы нечестно */
          this.hazards.length = 0;
          Audio2.bossDie();
          this.shake(20);
          this.screenFlash = 0.5;
          this.screenFlashColor = e.hexToRgba(e.bossColor, 0.5);
          var drops = this.getBossDrops(e);
          for (var di = 0; di < drops.length; di++) this.pickups.push(drops[di]);
          this.checkAchievements();
          Music.play('combat');
          this.showRelicChoice();
        }
        continue;
      }
      e.update(dt, p, this.enemies);

      var d = Utils.dist(e.x, e.y, p.x, p.y);
      if (d < e.radius + p.radius) {
        if (e._touchCd <= 0) {
          var dealt = p.hurt(e.damage, this.srcFromEnemy(e));
          e._touchCd = 0.7;
          if (dealt > 0) {
            Audio2.playerHurt(); Utils.vibrate(60);
            this.shake(8);
            this.spawnDamageText(p.x, p.y - p.radius - 6, dealt, false, '#ff5b6e');
            this.bloodMoonEnemyLeech(e, dealt);
            this.onPlayerDamaged(this.srcFromEnemy(e));
          }
          /* Тернии: враг получает урон от касания. Venom-аффикс травит игрока. */
          if (p.relicThorn > 0) {
            var thornDmg = e.hurt(p.relicThorn);
            this.spawnDamageText(e.x, e.y - e.radius, thornDmg, false, '#9dff8a');
            if (e.dead) this.onEnemyDeath(e);
          }
          if (e.affix === 'venom' && Math.random() < 0.5) {
            this._playerPoison = 2.5;
            this._playerPoisonDps = e.damage * 0.15;
            this.playerStatuses.poison = 2.5;
          }
          var ang = Math.atan2(e.y - p.y, e.x - p.x);
          e.knockback(ang, 120);
          if (p.dead) { this.gameOver(); return; }
        }
      }
      if (e._touchCd > 0) e._touchCd -= dt;

      var far = Utils.dist(e.x, e.y, p.x, p.y);
      if (far > 1400) {
        var a = Math.atan2(p.y - e.y, p.x - e.x);
        e.x += Math.cos(a) * 3; e.y += Math.sin(a) * 3;
      }
    }

    this.spatialGrid.rebuild(this.enemies);

    for (var j = this.projectiles.length - 1; j >= 0; j--) {
      var pr = this.projectiles[j];
      pr.update(dt);
      if (pr.dead) { this.projectiles.splice(j, 1); continue; }

      if (!this.performanceMode && this.particles.length < effMaxParticles) {
        pr._trailTimer -= dt;
        if (pr._trailTimer <= 0) {
          pr._trailTimer = 0.04;
          var trailColor = pr.isFireball ? (Math.random() < 0.5 ? '#ffb066' : '#ff7a3c') : (pr.isFrost ? '#a0e0ff' : pr.color);
          var trailPt = new Particle(pr.x, pr.y,
            (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50,
            0.3, trailColor, pr.radius * 0.55);
          trailPt.drag = 0.9;
          this.particles.push(trailPt);
        }
      }

      var nearby = this.spatialGrid.query(pr.x, pr.y, pr.radius + 55);
      for (var k = 0; k < nearby.length; k++) {
        var en = nearby[k];
        if (en.dead || pr.hasHit(en)) continue;
        var dd = Utils.dist(pr.x, pr.y, en.x, en.y);
        if (dd < pr.radius + en.radius) {
          var isCrit = Math.random() < p.critChance;
          if (isCrit) this.registerCrit(); else this.registerNonCrit();
          var dmgMult = this.damageMultiplier(p, en, Utils.dist(p.x, p.y, en.x, en.y));
          var rawDmg = isCrit ? pr.damage * p.critMul * dmgMult : pr.damage * dmgMult;
          var dmg = en.hurt(rawDmg);
          pr.hitSet.push(en);
          var pa = Math.atan2(pr.vy, pr.vx);
          en.knockback(pa, pr.knockback || 55);
          if (pr.burn > 0) en.applyBurn(pr.burn, 2.5);
          if (pr.shock > 0) en.applyShock(pr.shock, 2);
          if (pr.slowDuration > 0) en.applySlow(pr.slowFactor, pr.slowDuration);
          /* Реликвия «Хватка»: шанс продублировать статус */
          if (p.relicGrasp > 0 && Math.random() < p.relicGrasp) {
            if (pr.burn > 0) en.applyBurn(pr.burn, 2.5);
            if (pr.slowDuration > 0) en.applySlow(pr.slowFactor, pr.slowDuration);
            if (pr.shock > 0) en.applyShock(pr.shock, 2);
          }
          /* Реликвия «Эхо»: осколок в ближайшего соседа */
          if (p.relicEcho && Math.random() < 0.35) {
            var echo = this.nearestEnemy(en.x, en.y, 220);
            if (echo && echo !== en) {
              var echoDmg = echo.hurt(pr.damage * 0.4);
              this.spawnDamageText(echo.x, echo.y - echo.radius, echoDmg, false, '#b56bff');
              if (echo.dead) this.onEnemyDeath(echo);
            }
          }
          this.spawnDamageText(en.x, en.y - en.radius, dmg, isCrit, pr.color);
          this.applyLifesteal(dmg);
          Audio2.enemyHit();
          if (!this.performanceMode) {
            this.particles.push(new RingParticle(pr.x, pr.y, 28, 0.22, pr.color, 2));
            for (var q2 = 0; q2 < 3; q2++) {
              if (this.particles.length >= effMaxParticles) break;
              var spa = Math.random() * 6.2832;
              var sps = 50 + Math.random() * 100;
              this.particles.push(new Particle(pr.x, pr.y,
                Math.cos(spa) * sps, Math.sin(spa) * sps,
                0.35, pr.color, 2 + Math.random() * 2));
            }
          }
          if (en.dead) {
            this.onEnemyDeath(en);
          } else if (p.frozenExecute && en.slowTimer > 0) {
            this.tryFreezeExecute(en);
          }
          if (pr.pierce > 0) { pr.pierce--; pr.damage *= 0.85; }
          else { pr.dead = true; break; }
        }
      }
    }

    for (var ep = this.enemyProjectiles.length - 1; ep >= 0; ep--) {
      var epr = this.enemyProjectiles[ep];
      epr.update(dt);
      if (epr.dead) { this.enemyProjectiles.splice(ep, 1); continue; }
      var dp = Utils.dist(epr.x, epr.y, p.x, p.y);
      if (dp < epr.radius + p.radius) {
        /* Реликвия «Отражение»: под щитом снаряд отлетает обратно */
        if (p.relicMirror && p.invulnTimer > 0) {
          epr.vx = -epr.vx * 1.4;
          epr.vy = -epr.vy * 1.4;
          epr.damage *= 2;
          epr.color = '#88ddff';
          this.spawnDamageText(p.x, p.y - p.radius - 6, 0, false, '#88ddff');
          Audio2.shield();
          continue;
        }
        var dmgTaken = p.hurt(epr.damage, { name: 'Снаряд врага', icon: '✦', kind: 'enemy' });
        if (dmgTaken > 0) {
          Audio2.playerHurt();
          Utils.vibrate(40);
          this.shake(5);
          this.spawnDamageText(p.x, p.y - p.radius - 6, dmgTaken, false, '#ff3355');
          this.onPlayerDamaged({ name: 'Снаряд врага', icon: '✦', kind: 'enemy' });
          if (!this.performanceMode) this.particles.push(new RingParticle(epr.x, epr.y, 28, 0.25, '#ff3355', 2));
          if (p.dead) { this.gameOver(); return; }
        }
        epr.dead = true;
      }
    }

    /* Яд от venom-аффикса — тикает на игроке и может добить */
    if (this._playerPoison > 0) {
      this._playerPoison -= dt;
      this.playerStatuses.poison = Math.max(0, this._playerPoison);
      var pdmg = this._playerPoisonDps * dt;
      if (pdmg > 0) {
        p.hp -= pdmg;
        if (p.hp <= 0) {
          p.hp = 0; p.dead = true;
          this.deathCause = 'Яд элитного врага';
          this.deathCauseIcon = '☠';
          this.deathCauseKind = 'poison';
          this.gameOver();
          return;
        }
      }
      if (this._playerPoison <= 0) {
        this._playerPoison = 0;
        this._playerPoisonDps = 0;
        this.playerStatuses.poison = 0;
      }
    }
    /* Статусы игрока затухают сами: HUD не должен врать */
    var st = this.playerStatuses;
    if (st.burn > 0) st.burn -= dt;
    if (st.shock > 0) st.shock -= dt;
    if (this.bossActive && this.bossActive.exposed > 0) st.exposed = this.bossActive.exposed;
    else st.exposed = 0;

    for (var m = this.pickups.length - 1; m >= 0; m--) {
      var pk = this.pickups[m];
      var collected = pk.update(dt, p);
      if (pk.dead) this.pickups.splice(m, 1);
      if (collected) {
        if (pk.type === 'hp') p.heal(pk.value);
        else if (pk.type === 'mana') p.mana = Math.min(p.maxMana, p.mana + pk.value);
        else if (pk.type === 'xp') {
          var lv = p.addXp(pk.value);
          if (lv > 0) {
            p.maxHp += 6; p.heal(12);
            if (!this.performanceMode) {
              this.particles.push(new RingParticle(p.x, p.y, 110, 0.5, '#ffc857', 3));
            }
            this.screenFlash = 0.06;
            this.screenFlashColor = 'rgba(255,200,80,0.25)';
            this.pendingRunes += lv;
          }
        }
      }
    }

    for (var n2 = this.particles.length - 1; n2 >= 0; n2--) {
      var pt = this.particles[n2];
      pt.update(dt);
      if (pt.dead) this.particles.splice(n2, 1);
    }
    if (this.particles.length > effMaxParticles) {
      this.particles.splice(0, this.particles.length - effMaxParticles);
    }

    for (var o = this.damageTexts.length - 1; o >= 0; o--) {
      var txt = this.damageTexts[o];
      txt.life -= dt;
      txt.x += txt.vx * dt;
      txt.y += txt.vy * dt;
      txt.vy += txt.gravity * dt;
      txt.vx *= Math.pow(0.92, dt * 60);
      if (txt.life <= 0) this.damageTexts.splice(o, 1);
    }
    if (this.damageTexts.length > effMaxDamageTexts) {
      this.damageTexts.splice(0, this.damageTexts.length - effMaxDamageTexts);
    }

    this.updateWaves(dt);

    this.camX = Utils.damp(this.camX, p.x - this.W / 2, 9, dt);
    this.camY = Utils.damp(this.camY, p.y - this.H / 2, 9, dt);

    if (this.shakeAmt > 0) {
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 30);
      this.shakeX = (Math.random() - 0.5) * this.shakeAmt;
      this.shakeY = (Math.random() - 0.5) * this.shakeAmt;
    } else { this.shakeX = 0; this.shakeY = 0; }

    this.updateSpellButtons();
  },

  getBossDrops: function (boss) {
    var drops = [];
    var lvl = boss.bossLevel;
    var mul = this.bloodMoonActive ? 2 : 1;
    /* Добыча выросла вместе со сложностью: босс — главный источник ресурсов */
    drops.push(new Pickup(boss.x, boss.y, 'hp', 55 + lvl * 14));
    drops.push(new Pickup(boss.x + 20, boss.y, 'mana', 55 + lvl * 14));
    if (boss.bossType === 'titan') {
      drops.push(new Pickup(boss.x - 20, boss.y, 'hp', 55));
      drops.push(new Pickup(boss.x + 40, boss.y, 'hp', 55));
      drops.push(new Pickup(boss.x - 40, boss.y, 'xp', 45));
    } else if (boss.bossType === 'summoner') {
      for (var j = 0; j < 7; j++) drops.push(new Pickup(boss.x + j * 12 - 36, boss.y + 10, 'xp', 30));
    } else if (boss.bossType === 'mage') {
      drops.push(new Pickup(boss.x - 20, boss.y, 'mana', 65));
      drops.push(new Pickup(boss.x + 30, boss.y, 'mana', 65));
      for (var m = 0; m < 4; m++) drops.push(new Pickup(boss.x + m * 14 - 21, boss.y + 12, 'xp', 28));
    } else {
      for (var d = 0; d < 5; d++) drops.push(new Pickup(boss.x + d * 14 - 28, boss.y + 10, 'xp', 35));
    }
    if (mul > 1) {
      var extra = [];
      for (var e = 0; e < drops.length; e++) {
        var orig = drops[e];
        extra.push(new Pickup(orig.x + (Math.random() - 0.5) * 40, orig.y + (Math.random() - 0.5) * 40, orig.type, Math.round(orig.value * 0.6)));
      }
      drops = drops.concat(extra);
    }
    return drops;
  },

  /* Кровавая луна — событие, а не просто множитель очков:
     враги делятся при смерти (раскол), а часть врагов вампирит HP себе. */
  bloodMoonOnDeath: function (e) {
    if (!this.bloodMoonActive || !e || e.isBoss) return;
    if (e._splitDone) return;
    e._splitDone = true;
    /* Раскол: из трупа вылезает пара мелких с тем же типом */
    var room = this.getMaxEnemiesForCurrentWave() + 12 - this.enemies.length;
    if (room <= 0) return;
    var n = e.isElite ? 2 : (Math.random() < 0.55 ? 1 : 0);
    if (n <= 0) return;
    var hp = Math.max(12, Math.round(e.maxHp * 0.3));
    for (var i = 0; i < n && i < room; i++) {
      var a = Math.random() * 6.2832;
      var child = new Enemy(e.x + Math.cos(a) * 22, e.y + Math.sin(a) * 22, e.type, Math.max(1, this.wave - 1), false);
      child.maxHp = hp;
      child.hp = hp;
      child.damage *= 0.7;
      child.xp = Math.max(1, Math.round(e.xp * 0.4));
      child.bloodSpawn = true;
      /* Деление одноразовое: иначе «делящиеся» враги дают лавину */
      child._splitDone = true;
      this.enemies.push(child);
    }
    if (!this.performanceMode) {
      this.particles.push(new RingParticle(e.x, e.y, e.radius * 2.6, 0.35, '#ff3355', 2));
    }
  },

  /* Вампиризм врагов под луной: бьют игрока — лечатся */
  bloodMoonEnemyLeech: function (e, dealt) {
    if (!this.bloodMoonActive || !e || e.dead || e.isBoss) return;
    if (dealt <= 0) return;
    if (!e._leechCap) e._leechCap = e.maxHp;
    e.hp = Math.min(e.maxHp, e.hp + dealt * 0.45);
  },

  onEnemyDeath: function (e) {
    Audio2.enemyDie();
    this.kills++;
    this.runKills++;
    this.waveKills = (this.waveKills || 0) + 1;
    var baseScore = Math.round(e.xp * 10 * (1 + this.wave * 0.06));
    if (e.isElite) baseScore = Math.round(baseScore * 1.8);
    this.score += baseScore * this.bloodMoonScoreMul;
    this.comboCount++;
    this.comboTimer = 2.5;
    if (this.comboCount > 0 && this.comboCount % 5 === 0) {
      this.score += 15;
    }

    if (!this.performanceMode) {
      var n = Math.min(e.isElite ? 20 : 14, 8 + Math.floor(e.radius * 0.5));
      for (var i = 0; i < n; i++) {
        if (this.particles.length >= 140) break;
        var a = Math.random() * 6.2832;
        var s = 70 + Math.random() * 180;
        var col = e.isElite ? (i % 2 === 0 ? '#ffc857' : '#fff') : (i % 3 === 0 ? '#ffffff' : e.base.color);
        var pt = new Particle(e.x, e.y, Math.cos(a) * s, Math.sin(a) * s,
          0.4 + Math.random() * 0.45, col, 2 + Math.random() * 3);
        pt.drag = 0.91;
        this.particles.push(pt);
      }
      this.particles.push(new RingParticle(e.x, e.y, e.radius * 3, 0.4, e.isElite ? '#ffc857' : e.base.color, e.isElite ? 4 : 3));
    }
    this.shake(Math.min(7, e.radius * 0.3));

    /* Кровавая луна: труп раскалывается на мелких врагов */
    this.bloodMoonOnDeath(e);

    var p = this.player;
    /* Реликвия «Светоч» + руна «Голодный резонанс»: мана за убийство */
    if (p) {
      var manaGain = (p.relicLumen ? 0.3 : 0) + (p.killMana || 0);
      if (manaGain > 0) p.mana = Math.min(p.maxMana, p.mana + manaGain);
    }
    /* Пиромант: огонь распространяется — гибель горящего поджигает соседей */
    if (p && p.classBurnSpread && e.burnTimer > 0 && e !== this.bossActive && !e.isBoss) {
      var spreadR = p.classBurnSpread;
      for (var si = 0; si < this.enemies.length; si++) {
        var se = this.enemies[si];
        if (se === e || se.dead) continue;
        if (Utils.dist(e.x, e.y, se.x, se.y) < spreadR + se.radius) {
          se.applyBurn(e.burnDps * 0.8, 2.2);
        }
      }
      if (!this.performanceMode) {
        this.particles.push(new RingParticle(e.x, e.y, spreadR, 0.3, '#ff9a3c', 2));
      }
    }
    /* Эволюция «Инферно»: горящий враг взрывается при смерти */
    if (p && (p.deathExplodeBurn || p.relicEmber)) {
      var burstRadius = p.relicEmber ? 90 : 70;
      var wasBurning = e.burnTimer > 0;
      if (p.relicEmber || wasBurning) {
        for (var bi = 0; bi < this.enemies.length; bi++) {
          var be = this.enemies[bi];
          if (be === e || be.dead) continue;
          if (Utils.dist(e.x, e.y, be.x, be.y) < burstRadius + be.radius) {
            var bdmg = be.hurt(e.damage * 0.6 + 8);
            be.applyBurn(e.base.hp * 0.1, 2);
            this.spawnDamageText(be.x, be.y - be.radius, bdmg, false, '#ff9a3c');
            if (be.dead) this.onEnemyDeath(be);
          }
        }
        if (!this.performanceMode) {
          this.particles.push(new RingParticle(e.x, e.y, burstRadius, 0.35, '#ff7a3c', 3));
        }
      }
    }

    if (e.isBoss) return;

    var roll = Math.random();
    if (e.isElite) {
      this.pickups.push(new Pickup(e.x, e.y, 'hp', 25));
      this.pickups.push(new Pickup(e.x + 12, e.y, 'mana', 25));
      this.pickups.push(new Pickup(e.x - 12, e.y, 'xp', e.xp));
    } else {
      if (roll < 0.14) this.pickups.push(new Pickup(e.x, e.y, 'hp', 18));
      else if (roll < 0.34) this.pickups.push(new Pickup(e.x, e.y, 'mana', 22));
      else if (roll < 0.80) this.pickups.push(new Pickup(e.x, e.y, 'xp', e.xp));
    }
    if (this.bloodMoonActive && Math.random() < 0.5) {
      this.pickups.push(new Pickup(e.x + (Math.random() - 0.5) * 30, e.y + (Math.random() - 0.5) * 30, 'xp', Math.round(e.xp * 0.7)));
    }
  },

  spawnDamageText: function (x, y, val, crit, color) {
    var maxDT = this.performanceMode ? 20 : 40;
    if (this.damageTexts.length >= maxDT) return;
    this.damageTexts.push({
      x: x + (Math.random() - 0.5) * 12,
      y: y,
      vx: (Math.random() - 0.5) * 80,
      vy: crit ? -120 : -95,
      gravity: 240,
      life: crit ? 1.0 : 0.75,
      maxLife: crit ? 1.0 : 0.75,
      text: String(Math.round(val)),
      color: color || '#fff',
      crit: !!crit,
      rot: (Math.random() - 0.5) * 0.3
    });
  },

  shake: function (a) {
    var maxShake = this.performanceMode ? 5 : 20;
    this.shakeAmt = Math.max(this.shakeAmt, Math.min(a, maxShake));
  },

  refreshDashButton: function () {
    var btn = this.dashBtn || document.getElementById('btn-dash');
    if (!btn || !this.player) return;
    var p = this.player;
    var mask = btn.querySelector('.dash-mask');
    var cnt = btn.querySelector('.dash-count');
    if (mask) {
      /* Маска = затемнение, пока заряд не восстановился */
      var frac = p.dashCharges > 0 ? 0 : Utils.clamp(1 - p.dashRecharge / 1.2, 0, 1);
      mask.style.opacity = String(frac * 0.72);
    }
    if (cnt) cnt.textContent = p.dashCharges;
    if (p.dashCharges > 0) btn.classList.remove('locked');
    else btn.classList.add('locked');
  },

  updateSpellButtons: function () {
    var p = this.player;
    if (!p) return;
    this.refreshDashButton();
    for (var i = 0; i < this.spellBtns.length; i++) {
      var btn = this.spellBtns[i];
      if (!btn) continue;

      if (i >= this.activeSpells.length) {
        btn.style.display = 'none';
        continue;
      }
      btn.style.display = 'flex';

      var spell = this.activeSpells[i];
      var iconEl = btn.querySelector('.icon');
      if (iconEl) iconEl.textContent = spell.icon;

      var total = spell.cooldown * p.cooldownMul * (p.spellCdMod ? p.spellCdMod[i] : 1);
      var frac = total > 0 ? Utils.clamp(p.cd[i] / total, 0, 1) : 0;
      var mask = btn.querySelector('.cd-mask');
      if (mask) mask.style.transform = 'scaleY(' + frac + ')';

      var cost = Math.round(spell.cost * (p.spellCostMod ? p.spellCostMod[i] : 1) * (p.spellCostMul || 1));
      var costEl = btn.querySelector('.cost');
      if (costEl) costEl.textContent = cost;

      /* Три разные причины недоступности — три разных вида кнопки.
         Иначе игрок не понимает, ждать кд, копить ману или каст запрещён. */
      var disabled = !!(p.spellDisabled && p.spellDisabled[i]);
      var noMana = !disabled && p.mana < cost;
      var onCd = !disabled && !noMana && p.cd[i] > 0;

      btn.classList.toggle('locked', disabled);
      btn.classList.toggle('no-mana', noMana);
      btn.classList.toggle('on-cd', onCd);
      btn.classList.toggle('ready', !disabled && !noMana && !onCd);

      var reasonEl = btn.querySelector('.lock-reason');
      if (reasonEl) {
        if (disabled) reasonEl.textContent = '✕ нет';
        else if (noMana) reasonEl.textContent = '−' + Math.ceil(cost - p.mana) + ' ✦';
        else if (onCd) reasonEl.textContent = p.cd[i].toFixed(1) + 'с';
        else reasonEl.textContent = '';
        reasonEl.style.display = (disabled || noMana || onCd) ? 'block' : 'none';
      }
    }
  },

  drawSpellIndicators: function (ctx) {
    if (!this.aimActive && !this.mouseDown) return;
    var p = this.player;
    if (!p) return;
    var angle = this.getAimAngle();

    if (this.hasSpell('beam')) {
      var len = 500;
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = '#ffff80';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -performance.now() * 0.02;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(angle) * len, p.y + Math.sin(angle) * len);
      ctx.stroke();
      ctx.restore();
    }

    if (this.hasSpell('poison')) {
      var ptx = p.x + Math.cos(angle) * 200;
      var pty = p.y + Math.sin(angle) * 200;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = '#8aff4d';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(ptx, pty, 150, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
    }

    if (this.hasSpell('meteor')) {
      var mx = p.x + Math.cos(angle) * 250;
      var my = p.y + Math.sin(angle) * 250;
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = '#ff7a3c';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(mx, my, 200, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
    }

    if (this.hasSpell('teleport')) {
      var tex = p.x + Math.cos(angle) * 250;
      var tey = p.y + Math.sin(angle) * 250;
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#b56bff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tex, tey, 12, 0, 6.2832);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tex - 6, tey - 6);
      ctx.lineTo(tex + 6, tey + 6);
      ctx.moveTo(tex + 6, tey - 6);
      ctx.lineTo(tex - 6, tey + 6);
      ctx.stroke();
      ctx.restore();
    }
  },

  draw: function () {
    var ctx = this.ctx, W = this.W, H = this.H;
    this.performanceMode = this.lowQuality || this.bloodMoonActive;

    ctx.fillStyle = '#0a0714';
    ctx.fillRect(0, 0, W, H);

    if (this.state === 'menu' || this.state === 'book' || this.state === 'class' || !this.player) {
      this.drawNebula(ctx, 0.4);
      this.drawStars(ctx, 0.4);
      this.drawMenuBg(ctx);
      this.drawVignette(ctx);
      return;
    }

    if (!this.bloodMoonActive) {
      this.drawNebula(ctx, 0.35);
    }
    this.drawStars(ctx, 0.5);

    ctx.save();
    ctx.translate(-this.camX + this.shakeX, -this.camY + this.shakeY);

    this.drawBackground(ctx);

    var viewL = this.camX - 50;
    var viewR = this.camX + W + 50;
    var viewT = this.camY - 50;
    var viewB = this.camY + H + 50;

    for (var pci = 0; pci < this._poisonClouds.length; pci++) {
      var pc = this._poisonClouds[pci];
      var alpha = Math.min(1, pc.life / pc.maxLife * 2) * 0.25;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#4dcc30';
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, pc.radius, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = '#8aff4d';
      ctx.lineWidth = 2;
      ctx.globalAlpha = alpha * 2;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, pc.radius, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
    }

    for (var hzi = 0; hzi < this.hazards.length; hzi++) {
      var hz = this.hazards[hzi];
      if (hz.x + hz.radius < viewL || hz.x - hz.radius > viewR) continue;
      if (hz.y + hz.radius < viewT || hz.y - hz.radius > viewB) continue;
      hz.draw(ctx);
    }

    for (var i = 0; i < this.pickups.length; i++) {
      var pk = this.pickups[i];
      if (pk.x < viewL - 20 || pk.x > viewR + 20 || pk.y < viewT - 20 || pk.y > viewB + 20) continue;
      pk.draw(ctx);
    }

    this.drawMeteors(ctx);

    for (var j = 0; j < this.projectiles.length; j++) {
      var pr = this.projectiles[j];
      if (pr.x < viewL - 60 || pr.x > viewR + 60 || pr.y < viewT - 60 || pr.y > viewB + 60) continue;
      if (pr.isFireball) {
        var a = Math.atan2(pr.vy, pr.vx);
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(a);
        var g = ctx.createLinearGradient(-30, 0, 8, 0);
        g.addColorStop(0, 'rgba(255,80,20,0)');
        g.addColorStop(0.4, 'rgba(255,140,50,0.5)');
        g.addColorStop(1, 'rgba(255,210,120,0.9)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-32, -4);
        ctx.quadraticCurveTo(-10, -10, 8, -8);
        ctx.lineTo(8, 8);
        ctx.quadraticCurveTo(-10, 10, -32, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      pr.draw(ctx);
    }

    for (var epi = 0; epi < this.enemyProjectiles.length; epi++) {
      var epr = this.enemyProjectiles[epi];
      if (epr.x < viewL - 40 || epr.x > viewR + 40 || epr.y < viewT - 40 || epr.y > viewB + 40) continue;
      epr.draw(ctx);
    }

    for (var k = 0; k < this.enemies.length; k++) {
      var en = this.enemies[k];
      if (en.x + en.radius < viewL || en.x - en.radius > viewR) continue;
      if (en.y + en.radius < viewT || en.y - en.radius > viewB) continue;
      en.draw(ctx);
    }

    this.player.draw(ctx);
    this.drawSpellIndicators(ctx);
    this.drawAutoAimReticle(ctx);

    if (this._beamEffect) {
      var be = this._beamEffect;
      var ba = be.life / be.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = ba;
      ctx.strokeStyle = '#ffff80';
      ctx.lineWidth = 10 * ba;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(be.x1, be.y1);
      ctx.lineTo(be.x2, be.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4 * ba;
      ctx.beginPath();
      ctx.moveTo(be.x1, be.y1);
      ctx.lineTo(be.x2, be.y2);
      ctx.stroke();
      ctx.restore();
    }

    for (var pidx = 0; pidx < this.particles.length; pidx++) {
      var pt = this.particles[pidx];
      if (pt.x < viewL - 20 || pt.x > viewR + 20 || pt.y < viewT - 20 || pt.y > viewB + 20) continue;
      pt.draw(ctx);
    }

    this.drawDamageTexts(ctx);
    ctx.restore();

    this.drawVignette(ctx);
    this.drawBloodMoonOverlay(ctx);

    if (this.screenFlash > 0) {
      ctx.save();
      ctx.globalAlpha = Utils.clamp(this.screenFlash * 4, 0, 0.5);
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    this.drawHUD(ctx);
    this.drawCombo(ctx);
  },

  drawMeteors: function (ctx) {
    for (var i = 0; i < this.meteors.length; i++) {
      var mt = this.meteors[i];
      if (mt.impacted) continue;
      var progress = 1 - mt.delay / mt.maxDelay;
      ctx.save();
      ctx.globalAlpha = 0.3 + progress * 0.6;
      ctx.strokeStyle = '#ff7a3c';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 10]);
      ctx.lineDashOffset = -performance.now() * 0.03;
      ctx.beginPath();
      ctx.arc(mt.x, mt.y, mt.radius, 0, 6.2832);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.3 + progress * 0.5;
      ctx.fillStyle = 'rgba(255,100,40,0.25)';
      ctx.beginPath();
      ctx.arc(mt.x, mt.y, mt.radius * Math.max(0.2, progress), 0, 6.2832);
      ctx.fill();
      ctx.restore();
      if (!this.performanceMode) {
        var fallY = mt.y - (1 - progress) * 900;
        var tg = ctx.createRadialGradient(mt.x, fallY, 0, mt.x, fallY, 50);
        tg.addColorStop(0, '#fff');
        tg.addColorStop(0.3, '#ffd166');
        tg.addColorStop(0.7, '#ff7a3c');
        tg.addColorStop(1, 'rgba(255,60,20,0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(mt.x, fallY, 50, 0, 6.2832);
        ctx.fill();
      }
    }
  },

  drawVignette: function (ctx) {
    if (this.vignetteCanvas) ctx.drawImage(this.vignetteCanvas, 0, 0);
  },

  drawBloodMoonOverlay: function (ctx) {
    if (!this.bloodMoonActive || !this._bloodMoonCanvas) return;
    ctx.drawImage(this._bloodMoonCanvas, 0, 0);
  },

  drawNebula: function (ctx, parallax) {
    ctx.save();
    var px = -this.camX * parallax;
    var py = -this.camY * parallax;
    for (var i = 0; i < this.nebulae.length; i++) {
      var n = this.nebulae[i];
      var sx = n.x + px, sy = n.y + py;
      if (sx < -n.r * 1.5 || sx > this.W + n.r * 1.5) continue;
      if (sy < -n.r * 1.5 || sy > this.H + n.r * 1.5) continue;
      ctx.globalAlpha = n.a;
      ctx.drawImage(n.canvas, sx - n.r, sy - n.r, n.r * 2, n.r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  },

  drawStars: function (ctx, parallax) {
    var t = performance.now() * 0.001;
    var animate = !this.performanceMode;
    ctx.save();
    var px = -this.camX * parallax * 0.15;
    var py = -this.camY * parallax * 0.15;
    for (var i = 0; i < this.stars.length; i++) {
      var s = this.stars[i];
      var sx = ((s.x + px) % this.W + this.W) % this.W;
      var sy = ((s.y + py) % this.H + this.H) % this.H;
      var alpha = animate ? (0.6 + Math.abs(Math.sin(t * s.speed + s.phase)) * 0.4) * 0.75 : 0.75;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(sx, sy, s.s, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  },

  drawMenuBg: function (ctx) {
    var t = performance.now() * 0.0004;
    ctx.save();
    for (var i = 0; i < this.bgRunes.length; i++) {
      var r = this.bgRunes[i];
      var x = r.x * 0.3 + Math.sin(t + r.rot) * 40 + this.W / 2;
      var y = r.y * 0.3 + Math.cos(t + r.rot) * 40 + this.H / 2;
      ctx.globalAlpha = r.a;
      ctx.fillStyle = '#b56bff';
      ctx.font = (20 * r.s) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var mx = ((x % this.W) + this.W) % this.W;
      var my = ((y % this.H) + this.H) % this.H;
      ctx.fillText(r.glyph, mx, my);
    }
    ctx.restore();
  },

  drawBackground: function (ctx) {
    var left = this.camX - 60, top = this.camY - 60;
    var right = this.camX + this.W + 60, bottom = this.camY + this.H + 60;
    var step = 90;
    ctx.strokeStyle = 'rgba(90,60,160,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var sx = Math.floor(left / step) * step;
    var sy = Math.floor(top / step) * step;
    for (var x = sx; x < right; x += step) { ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
    for (var y = sy; y < bottom; y += step) { ctx.moveTo(left, y); ctx.lineTo(right, y); }
    ctx.stroke();

    if (!this.performanceMode) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var t = performance.now() * 0.0006;
      for (var i = 0; i < this.bgRunes.length; i++) {
        var r = this.bgRunes[i];
        var rx = r.x * 2, ry = r.y * 2;
        if (rx < left || rx > right || ry < top || ry > bottom) continue;
        ctx.globalAlpha = r.a * (0.7 + Math.sin(t + r.rot) * 0.3);
        ctx.fillStyle = '#b56bff';
        ctx.font = (26 * r.s) + 'px sans-serif';
        ctx.fillText(r.glyph, rx, ry);
      }
      ctx.restore();
    }
  },

  drawAutoAimReticle: function (ctx) {
    if (this.lockTimer <= 0 || !this.lockTarget || this.lockTarget.dead) return;
    var t = this.lockTarget;
    var pulse = Utils.clamp(this.lockTimer / 0.55, 0, 1);
    var r = t.radius + 14 + (1 - pulse) * 10;
    var rot = performance.now() * 0.005;
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(rot);
    ctx.strokeStyle = 'rgba(255,150,60,' + (0.4 + pulse * 0.5) + ')';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (var i = 0; i < 4; i++) {
      var a = (i / 4) * 6.2832;
      ctx.beginPath();
      ctx.arc(0, 0, r, a - 0.4, a + 0.4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,180,90,' + (pulse * 0.9) + ')';
    ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, 6.2832); ctx.fill();
    ctx.restore();
  },

  drawDamageTexts: function (ctx) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var i = 0; i < this.damageTexts.length; i++) {
      var t = this.damageTexts[i];
      var progress = 1 - t.life / t.maxLife;
      var pop = progress < 0.2 ? (progress / 0.2) : 1;
      var fade = Utils.clamp(t.life / (t.maxLife * 0.5), 0, 1);
      var scale = (t.crit ? 1.5 : 1) * (0.4 + pop * 0.6);
      if (t.label) scale = 0.75 + pop * 0.25;
      ctx.globalAlpha = fade;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot);
      ctx.scale(scale, scale);
      var size = t.label ? 11 : (t.crit ? 20 : 16);
      ctx.font = (t.crit ? '900 ' : 'bold ') + size + 'px -apple-system, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.label ? t.color : (t.crit ? '#ffc857' : t.color);
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  },

  drawCombo: function (ctx) {
    if (this.comboCount < 3 || this.comboTimer <= 0) return;
    var pulse = Utils.clamp(this.comboTimer / 0.4, 0, 1);
    var t = performance.now() * 0.008;
    var wobble = Math.sin(t) * 0.05;
    ctx.save();
    ctx.translate(this.W / 2, 110);
    ctx.rotate(wobble);
    ctx.scale(1 + pulse * 0.2, 1 + pulse * 0.2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var text = 'x' + this.comboCount + ' COMBO';
    ctx.font = '900 26px -apple-system, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(text, 0, 0);
    if (this.performanceMode) {
      ctx.fillStyle = '#ffc857';
    } else {
      var g = ctx.createLinearGradient(-80, 0, 80, 0);
      g.addColorStop(0, '#ffc857');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, '#ffc857');
      ctx.fillStyle = g;
    }
    ctx.fillText(text, 0, 0);
    ctx.restore();
  },

  drawBossBar: function (ctx) {
    var boss = this.bossActive;
    if (!boss || boss.dead) return;
    var bw = Math.min(this.W * 0.7, 400);
    var bx = (this.W - bw) / 2;
    var by = 52;
    var bh = 22;
    ctx.fillStyle = 'rgba(10,7,20,0.85)';
    this.roundRect(ctx, bx, by, bw, bh, 11); ctx.fill();
    var frac = Utils.clamp(boss.hp / boss.maxHp, 0, 1);
    var grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    if (boss.phase >= 3) {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, boss.bossColor);
      grad.addColorStop(1, boss.bossColorDark);
    } else {
      grad.addColorStop(0, boss.bossColor);
      grad.addColorStop(0.5, boss.bossColor);
      grad.addColorStop(1, boss.bossColorDark);
    }
    ctx.fillStyle = grad;
    if (frac > 0) { this.roundRect(ctx, bx, by, bw * frac, bh, 11); ctx.fill(); }
    ctx.strokeStyle = boss.phase >= 3 ? 'rgba(255,255,255,0.85)' : 'rgba(255,200,87,0.6)';
    ctx.lineWidth = boss.phase >= 3 ? 2 : 1.5;
    this.roundRect(ctx, bx, by, bw, bh, 11); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px -apple-system, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(boss.bossName + ' · Фаза ' + boss.phase, this.W / 2, by + bh / 2 + 0.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    /* Пороги фаз: 0.62 и 0.32 — совпадают с Boss.prototype.update */
    var marks = [0.62, 0.32];
    for (var i = 0; i < marks.length; i++) {
      var mx = bx + bw * marks[i];
      ctx.beginPath(); ctx.moveTo(mx, by); ctx.lineTo(mx, by + bh); ctx.stroke();
    }
    /* Метка приближения к следующей фазе */
    var nextMark = frac > 0.62 ? 0.62 : (frac > 0.32 ? 0.32 : -1);
    if (nextMark > 0) {
      ctx.globalAlpha = 0.5 + Math.sin(performance.now() * 0.006) * 0.3;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(bx + bw * nextMark - 1, by - 2, 2, bh + 4);
      ctx.globalAlpha = 1;
    }
  },

  /* Индикатор статусов под полосой HP: игрок видит, что его тикает */
  drawStatusIcons: function (ctx, x, y) {
    var p = this.player;
    if (!p) return;
    var active = [];
    if (this.playerStatuses.poison > 0) {
      active.push({ icon: '☠', color: '#8aff4d', t: this.playerStatuses.poison, label: 'ЯД' });
    }
    if (this.playerStatuses.burn > 0) {
      active.push({ icon: '🔥', color: '#ff9a3c', t: this.playerStatuses.burn, label: 'ОЖОГ' });
    }
    if (this.playerStatuses.exposed > 0) {
      active.push({ icon: '🎯', color: '#ffd166', t: this.playerStatuses.exposed, label: '×2' });
    }
    if (p.invulnTimer > 0) {
      active.push({ icon: '🛡', color: '#88ddff', t: p.invulnTimer, label: 'ЩИТ' });
    }
    if (p.stillFocus && p.stillTimer >= 0.9) {
      active.push({ icon: '🗿', color: '#c8b6ff', t: 1, label: 'ФОКУС' });
    }
    if (p.berserk && p.hp / p.maxHp < 0.5) {
      active.push({ icon: '🔺', color: '#ff5b6e', t: 1, label: 'ЯРОСТЬ' });
    }
    if (active.length === 0) return;

    var size = 22, gap = 5;
    var cx = x;
    /* Иконки идут строкой под HP; при переполнении — не рисуем дальше 5 штук */
    var count = Math.min(active.length, 5);
    for (var i = 0; i < count; i++) {
      var a = active[i];
      var bx = cx + i * (size + gap);
      ctx.fillStyle = 'rgba(10,7,20,0.85)';
      this.roundRect(ctx, bx, y, size, size, 4); ctx.fill();
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, bx, y, size, size, 4); ctx.stroke();
      ctx.fillStyle = a.color;
      ctx.font = 'bold 11px -apple-system, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(a.icon, bx + size / 2, y + size / 2 + 0.5);
      /* Счётчик секунд: слева-снизу, чтобы яд читался как таймер */
      if (a.t > 0.05 && a.t <= 60) {
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(bx + size - 12, y + size - 9, 12, 9);
        ctx.fillStyle = a.color;
        ctx.font = 'bold 8px -apple-system, sans-serif';
        ctx.fillText(a.t >= 10 ? String(Math.ceil(a.t)) : a.t.toFixed(1), bx + size - 6, y + size - 4.5);
      }
    }
  },

  drawWaveProgress: function (ctx) {
    if (!this.waveActive || this.bossActive) return;
    var alive = this.enemies.length + this.spawnQueue.length;
    /* Знаменатель считаем от фактических убийств: деление врагов под луной
       и призывы боссов иначе ломают прогресс и полоса врёт. */
    var total = this.waveKills + alive;
    if (total <= 0) return;
    var killed = this.waveKills;
    var frac = Utils.clamp(alive / Math.max(1, total), 0, 1);
    /* Заполнение = убито/всего, то есть 1 - осталось */
    frac = 1 - frac;

    var bw = Math.min(this.W * 0.62, 380);
    var bx = (this.W - bw) / 2;
    var by = this.H - 34;
    var bh = 12;

    ctx.fillStyle = 'rgba(10,7,20,0.8)';
    this.roundRect(ctx, bx, by, bw, bh, 6); ctx.fill();

    var grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#b56bff');
    grad.addColorStop(1, '#ff5b6e');
    ctx.fillStyle = grad;
    if (frac > 0.002) { this.roundRect(ctx, bx, by, bw * frac, bh, 6); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, bx, by, bw, bh, 6); ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9px -apple-system, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('ВОЛНА ' + this.wave + ' · ' + killed + ' / ' + total, this.W / 2, by + bh / 2 + 0.5);
  },

  drawHUD: function (ctx) {
    var p = this.player;
    if (!p) return;
    var topPad = 14, leftPad = 14;
    var barW = Math.min(190, this.W * 0.48);
    var barH = 13;

    var hpX = leftPad, hpY = topPad;
    ctx.fillStyle = 'rgba(10,7,20,0.78)';
    this.roundRect(ctx, hpX, hpY, barW, barH, 7); ctx.fill();
    var hpFrac = Utils.clamp(p.hp / p.maxHp, 0, 1);
    var hpGrad = ctx.createLinearGradient(hpX, 0, hpX + barW, 0);
    if (hpFrac > 0.5) { hpGrad.addColorStop(0, '#4ce39a'); hpGrad.addColorStop(1, '#2bb87a'); }
    else if (hpFrac > 0.25) { hpGrad.addColorStop(0, '#ffc857'); hpGrad.addColorStop(1, '#e09b20'); }
    else { hpGrad.addColorStop(0, '#ff5b6e'); hpGrad.addColorStop(1, '#c0273a'); }
    ctx.fillStyle = hpGrad;
    if (hpFrac > 0.001) { this.roundRect(ctx, hpX, hpY, barW * hpFrac, barH, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    this.roundRect(ctx, hpX, hpY, barW, barH, 7); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px -apple-system, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('♥ ' + Math.ceil(p.hp) + ' / ' + Math.round(p.maxHp), hpX + 8, hpY + barH / 2 + 0.5);

    var mpY = hpY + barH + 6;
    ctx.fillStyle = 'rgba(10,7,20,0.78)';
    this.roundRect(ctx, hpX, mpY, barW, barH - 2, 6); ctx.fill();
    var mpFrac = Utils.clamp(p.mana / p.maxMana, 0, 1);
    var mpGrad = ctx.createLinearGradient(hpX, 0, hpX + barW, 0);
    mpGrad.addColorStop(0, '#4d9dff'); mpGrad.addColorStop(1, '#7d5bff');
    ctx.fillStyle = mpGrad;
    if (mpFrac > 0.001) { this.roundRect(ctx, hpX, mpY, barW * mpFrac, barH - 2, 6); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    this.roundRect(ctx, hpX, mpY, barW, barH - 2, 6); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9px -apple-system, sans-serif';
    ctx.fillText('✦ ' + Math.ceil(p.mana) + ' / ' + Math.round(p.maxMana), hpX + 8, mpY + (barH - 2) / 2 + 0.5);

    /* Статусы игрока под маной: яд, ожог, щит, окно уязвимости */
    this.drawStatusIcons(ctx, hpX, mpY + barH + 6);

    var xpFrac = Utils.clamp(p.xp / p.xpNext, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 0, this.W, 3);
    ctx.fillStyle = '#ffc857';
    ctx.fillRect(0, 0, this.W * xpFrac, 3);

    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.font = 'bold 11px -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(10,7,20,0.78)';
    this.roundRect(ctx, this.W - leftPad - 108, topPad, 108, 22, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,80,0.35)';
    this.roundRect(ctx, this.W - leftPad - 108, topPad, 108, 22, 11); ctx.stroke();
    ctx.fillStyle = '#ffc857';
    ctx.fillText('УР ' + p.level, this.W - leftPad - 60, topPad + 6);

    ctx.fillStyle = 'rgba(181,107,255,0.20)';
    this.roundRect(ctx, this.W - leftPad - 108, topPad + 28, 108, 22, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(181,107,255,0.5)';
    this.roundRect(ctx, this.W - leftPad - 108, topPad + 28, 108, 22, 11); ctx.stroke();
    ctx.fillStyle = '#b56bff';
    ctx.fillText('ВОЛНА ' + this.wave, this.W - leftPad - 10, topPad + 34);

    this.drawBossBar(ctx);

    if (this.mageClass) {
      var cls = null;
      for (var ci = 0; ci < MAGE_CLASSES.length; ci++) {
        if (MAGE_CLASSES[ci].id === this.mageClass) { cls = MAGE_CLASSES[ci]; break; }
      }
      if (cls) {
        ctx.fillStyle = 'rgba(10,7,20,0.78)';
        this.roundRect(ctx, this.W - leftPad - 108, topPad + 56, 108, 22, 11); ctx.fill();
        ctx.strokeStyle = cls.color + 'aa';
        this.roundRect(ctx, this.W - leftPad - 108, topPad + 56, 108, 22, 11); ctx.stroke();
        ctx.fillStyle = cls.color;
        ctx.textAlign = 'center';
        ctx.fillText(cls.icon + ' ' + cls.name, this.W - leftPad - 54, topPad + 62);
      }
    }

    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.font = 'bold 11px -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText('✦ ' + Utils.formatNum(this.score), leftPad, this.H - 12);

    if (this.bloodMoonActive) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.font = 'bold 13px -apple-system, sans-serif';
      ctx.fillStyle = '#ff6666';
      ctx.fillText('🌑 КРОВАВАЯ ЛУНА · очки x4 · враги делятся', this.W / 2, this.H - 48);
      this.drawWaveProgress(ctx);
    } else if (this.waveActive && !this.bossActive) {
      /* Полоса прогресса волны вместо бесполезного «врагов: N» */
      this.drawWaveProgress(ctx);
    }

    if (p.hurtFlash > 0 && this._hurtFlashCanvas) {
      var a = Utils.clamp(p.hurtFlash / 0.25, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.drawImage(this._hurtFlashCanvas, 0, 0);
      ctx.restore();
    }
  },

  roundRect: function (ctx, x, y, w, h, r) {
    if (w <= 0 || h <= 0) return;
    var rr = Math.min(r, h / 2, w / 2);
    if (rr < 0) rr = 0;
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  },

  loop: function (now) {
    var self = this;
    requestAnimationFrame(function (t) { self.loop(t); });

    var dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (dt > 0.25) dt = 0.25;
    if (dt < 0) dt = 0;

    if (this.state === 'playing') {
      this.frameTimes.push(dt * 1000);
      if (this.frameTimes.length > 30) this.frameTimes.shift();
      if (this.frameTimes.length === 30) {
        var sum = 0;
        for (var i = 0; i < this.frameTimes.length; i++) sum += this.frameTimes[i];
        var avg = sum / this.frameTimes.length;
        if (this.bloodMoonActive && !this.lowQuality) {
          this.lowQuality = true;
        } else if (!this.bloodMoonActive) {
          if (!this.lowQuality && avg > 26) {
            this.lowQuality = true;
            this._qualityCooldown = 90;
          } else if (this.lowQuality && avg < 16 && this._qualityCooldown <= 0) {
            this.lowQuality = false;
            this._qualityCooldown = 90;
          }
        }
      }
      if (this._qualityCooldown > 0) this._qualityCooldown--;
    }

    this.accumulator += dt;
    var STEP = 1 / 60;
    var steps = 0;
    while (this.accumulator >= STEP && steps < 5) {
      this.update(STEP);
      this.accumulator -= STEP;
      steps++;
    }
    if (steps === 5) this.accumulator = 0;

    this.draw();
  }
};
