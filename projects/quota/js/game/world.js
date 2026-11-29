/* КВОТА — мир забега: сцены, этажи, переходы улица ↔ дом. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  function Scene(kind, grid, lamps, lights, meta) {
    this.kind = kind;
    this.grid = grid;
    this.lamps = lamps;
    this.lights = lights;
    this.meta = meta || {};
    this.npcs = [];
    this.level = 0;
  }
  Scene.prototype.isIndoor = function () { return this.kind === 'interior'; };

  /* Жильцы не должны стоять вплотную к точке входа: иначе тебя видят сразу. */
  function pushNpcsAway(run, inter, px, py) {
    var lv = inter.levels[inter.current];
    if (!lv) return;
    var grid = lv.grid;
    var col = (inter.scene && inter.scene.npcs) || [];
    for (var i = 0; i < col.length; i++) {
      var a = col[i];
      if ((a.level || 0) !== inter.current) continue;
      if (Math.abs(a.x - px) + Math.abs(a.y - py) > 4.5) continue;
      var best = null, bestD = -1;
      for (var y = 1; y < grid.h - 1; y++) {
        for (var x = 1; x < grid.w - 1; x++) {
          if (!grid.isWalkable(x, y)) continue;
          var d = Math.abs(x + 0.5 - px) + Math.abs(y + 0.5 - py);
          if (d < 5) continue;
          if (d > bestD) { bestD = d; best = { x: x + 0.5, y: y + 0.5 }; }
        }
      }
      if (!best) continue;
      a.x = best.x; a.y = best.y; a.px = best.x; a.py = best.y;
      a.path = null; a.pathIndex = 0; a.goal = null;
      a.state = 'patrol'; a.suspicion = 0; a.lostTimer = 0;
    }
  }

  var World = {
    start: function (opts) {
      opts = opts || {};
      var seed = (opts.seed !== undefined && opts.seed !== null)
        ? (opts.seed >>> 0)
        : (TG.hashStr(String(Date.now()) + Math.random()) >>> 0);
      var tier = Math.max(1, Math.min(3, opts.tier || 1));
      var cfg = TG.night(tier);
      var res = TG.genCityChecked(seed, tier);
      var city = res.city;
      var derived = TG.derive(opts.upgrades);

      var street = new Scene('street', city.grid, city.lamps,
        TG.Light.compute(city.grid, city.lamps, 0.24),
        { name: 'Улица', city: city });

      var saved = TG.save.load();
      var run = {
        seed: seed,
        genAttempt: res.attempt,
        tier: tier,
        cfg: cfg,
        derived: derived,
        city: city,
        street: street,
        interiors: {},
        scene: street,
        player: {
          x: city.spawn.x, y: city.spawn.y,
          facing: { x: 0, y: 1 },
          r: TG.PLAYER.radius,
          crouch: false,
          sprinting: false,
          stamina: TG.PLAYER.stamina,
          staminaIdle: 0,
          staminaLock: 0,
          stepTimer: 0,
          carry: [],
          carryValue: 0,
          carryWeight: 0,
          hasCode: false,
          codeValue: '',
          codes: {},
          hidden: false,
          walkPhase: 0
        },
        time: cfg.time,
        timeMax: cfg.time,
        heat: { value: 0, calm: 0, active: false, star: 0, delay: 0 },
        banked: saved.data.stash,
        quota: cfg.quota,
        coins: derived.coins,
        smokeCharges: derived.smoke,
        crimes: 0,
        noiseEvents: [],
        windows: {},
        action: null,
        target: null,
        promptText: null,
        canReturn: false,
        lastCrime: null,
        dispatchLimit: 1 + tier,
        dispatchCount: 0,
        callCooldown: 0,
        clock: 0,
        phase: 'play',
        startedAt: Date.now()
      };

      TG.NPC.spawnStreet(run, city, TG.PERF.pedestrians);
      TG.NPC.spawnCops(run, city, cfg.cops);
      return run;
    },

    ensureInterior: function (run, b) {
      if (run.interiors[b.id]) return run.interiors[b.id];
      var inter = null;
      var seedBackup = b.seed;
      for (var attempt = 0; attempt < 6; attempt++) {
        if (attempt > 0) b.seed = TG.hash2(b.id, attempt + 2, run.seed);
        inter = TG.genInterior(b, run.tier);
        if (!TG.validateInterior(inter).length) break;
      }
      b.seed = seedBackup;

      inter.scene = new Scene('interior', inter.grid, inter.lamps, inter.lights, {
        name: inter.type === 'shop' ? 'Магазин' : inter.type === 'house' ? 'Частный дом' : 'Квартира',
        building: b,
        interior: inter
      });
      inter.scene.level = 0;
      inter.alarm = false;
      inter.populated = false;
      run.interiors[b.id] = inter;
      return inter;
    },

    /* Расставляем жильцов всех этажей один раз. */
    populate: function (run, inter, b) {
      if (inter.populated) return;
      inter.levels.forEach(function (lv) {
        lv.npcRecords.forEach(function (rec) {
          if (rec.agent) return;
          var agent = TG.NPC.make(rec.type, rec.x, rec.y, inter.scene, {
            home: rec.home,
            buildingId: b.id,
            level: lv.index,
            grid: lv.grid,
            anchor: rec.anchor
          });
          rec.agent = agent;
          inter.scene.npcs.push(agent);
        });
      });
      inter.populated = true;
    },

    /* Переключение этажа: сцена и «вид» интерьера начинают смотреть на другой уровень. */
    setLevel: function (run, inter, idx, at) {
      var lv = TG.useLevel(inter, idx);
      if (!lv) return false;
      var scene = inter.scene;
      scene.level = idx;
      scene.grid = lv.grid;
      scene.lamps = lv.lamps;
      scene.lights = lv.lights;
      scene.props = lv.props;
      var p = run.player;
      if (at) { p.x = at.x; p.y = at.y; }
      else if (lv.stairs) { p.x = lv.stairs.x + 0.5; p.y = lv.stairs.y + 0.5; }
      p.sprinting = false;
      run.enterCooldown = 0.45;
      if (inter.scene && inter.scene.npcs) pushNpcsAway(run, inter, p.x, p.y);
      return true;
    },

    enterBuilding: function (run, b, viaWindow) {
      if (TG.Minigame) TG.Minigame.close();
      var inter = this.ensureInterior(run, b);
      this.populate(run, inter, b);

      this.setLevel(run, inter, 0, null);
      var lv = inter.levels[0];
      var spawn = { x: lv.spawn.x, y: lv.spawn.y };
      if (viaWindow) {
        var wmap = run.windows[b.id] || {};
        /* Окно внутри дома живёт по своим координатам: интерьер крупнее пятна. */
        var wins = lv.windows || [];
        for (var i = 0; i < wins.length; i++) {
          if (!wmap[i]) continue;
          var w = wins[i];
          var dx = w.x <= 0 ? 1 : (w.x >= lv.grid.w - 1 ? -1 : 0);
          var dy = w.y <= 0 ? 1 : (w.y >= lv.grid.h - 1 ? -1 : 0);
          var near = lv.grid.nearestWalkable(w.x + dx, w.y + dy, 6);
          if (near) spawn = { x: near.x + 0.5, y: near.y + 0.5 };
          break;
        }
      }

      /* Знание кода привязано к дому: в чужом сейфе оно не поможет. */
      var codes = run.player.codes || (run.player.codes = {});
      run.player.hasCode = !!codes[b.id];
      run.player.codeValue = codes[b.id] || '';

      run.scene = inter.scene;
      run.player.x = spawn.x;
      run.player.y = spawn.y;
      run.player.facing = { x: lv.inward.x, y: lv.inward.y };
      run.player.sprinting = false;
      run.canReturn = false;
      run.action = null;
      run.enterCooldown = 0.5;
      pushNpcsAway(run, inter, spawn.x, spawn.y);
      return inter;
    },

    /* Выход через окно: сразу на улицу, этаж учитывается (сверху — прыжок). */
    leaveViaWindow: function (run, win) {
      var scene = run.scene;
      if (!scene.isIndoor()) return null;
      if (TG.Minigame) TG.Minigame.close();
      var b = scene.meta.building;
      var inter = scene.meta.interior;
      var gx = b.x + win.x, gy = b.y + win.y;
      var dir = { x: 0, y: 0 };
      if (win.x <= 0) dir = { x: -1, y: 0 };
      else if (win.x >= inter.grid.w - 1) dir = { x: 1, y: 0 };
      else if (win.y <= 0) dir = { x: 0, y: -1 };
      else dir = { x: 0, y: 1 };

      run.scene = run.street;
      run.player.x = gx + 0.5 + dir.x * 0.8;
      run.player.y = gy + 0.5 + dir.y * 0.8;
      var near = run.street.grid.nearestWalkable(Math.floor(run.player.x), Math.floor(run.player.y), 6);
      if (near) {
        run.player.x = near.x + 0.5;
        run.player.y = near.y + 0.5;
      }
      run.player.facing = dir;
      run.player.sprinting = false;
      run.canReturn = false;
      run.action = null;
      run.enterCooldown = 0.6;
      return b;
    },

    leaveBuilding: function (run) {
      var scene = run.scene;
      if (!scene.isIndoor()) return null;
      if (TG.Minigame) TG.Minigame.close();
      var b = scene.meta.building;
      run.scene = run.street;
      run.player.x = b.out.x + 0.5;
      run.player.y = b.out.y + 0.5;
      run.player.facing = { x: b.out.x - b.door.x, y: b.out.y - b.door.y };
      run.canReturn = false;
      run.action = null;
      run.enterCooldown = 0.5;

      var near = TG.NPC.find(run.street, b.out.x + 0.5, b.out.y + 0.5, 12);
      for (var i = 0; i < near.length; i++) {
        var a = near[i];
        if (a.type !== 'cop') continue;
        a.state = 'chase';
        a.suspicion = 1;
        a.lastSeen = { x: run.player.x, y: run.player.y };
        a.path = null;
      }
      return b;
    },

    currentLevel: function (run) {
      var inter = run.scene.meta && run.scene.meta.interior;
      return inter ? inter.levels[inter.current] : null;
    }
  };

  function title(b) {
    if (b.isShelter) return 'убежище';
    if (b.type === 'shop') return 'магазин';
    if (b.type === 'house') return 'частный дом';
    return 'квартира';
  }

  TG.noise = function (run, ev) {
    ev.life = ev.life || 0.85;
    ev.maxLife = ev.life;
    /* Шум отзывается только на своём этаже: жильцы сверху не слышат шаги снизу. */
    if (ev.level === undefined) {
      ev.level = (ev.scene && ev.scene.level) ? ev.scene.level : 0;
    }
    run.noiseEvents.push(ev);
    if (TG.NPC && TG.NPC.notifyNoise) TG.NPC.notifyNoise(run, ev);
    return ev;
  };

  TG.World = World;
  TG.buildingTitle = title;

})(typeof globalThis !== 'undefined' ? globalThis : this);