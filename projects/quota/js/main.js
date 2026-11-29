/* КВОТА — сборка: состояния, цикл, правила ночи. */
(function (root) {
  'use strict';
  var TG = root.TG;

  var app = {
    state: 'title',
    run: null,
    save: null,
    input: null,
    camera: null,
    canvas: null,
    fps: 60,
    minimapOpen: false,
    debug: false,
    seedParam: null,
    tierParam: null
  };
  TG.app = app;

  var lastTs = 0;
  var fpsAcc = 0, fpsFrames = 0;

  /* ------------------------------------------------------------------ */
  /* Инициализация                                                       */
  /* ------------------------------------------------------------------ */

  function boot() {
    app.canvas = document.getElementById('game');
    app.camera = new TG.Camera(app.canvas);
    app.input = new TG.Input(app.canvas);
    TG.HUD.init();
    TG.Menus.init();
    resize();
    window.addEventListener('resize', resize);

    /* Присед теперь переключается, а не удерживается. Поэтому при потере
       фокуса окна (Alt+Tab и т.п.) сами снимаем присяд — иначе игрок
       вернётся в игру уже в присяде без всякой клавиши. */
    window.addEventListener('blur', function () {
      if (app.run && app.run.player) {
        app.run.player.crouch = false;
      }
    });

    app.save = TG.save.load();

    var params = new URLSearchParams(location.search);
    if (params.get('seed')) app.seedParam = TG.hashStr(params.get('seed'));
    if (params.get('tier')) app.tierParam = parseInt(params.get('tier'), 10);
    if (params.get('debug')) app.debug = true;

    if (params.get('selftest')) {
      runSelfTest();
      return;
    }

    if (params.get('autostart')) {
      startNight({ seed: app.seedParam, tier: app.tierParam });
    } else {
      showTitle();
    }
    lastTs = 0;
    requestAnimationFrame(loop);
  }

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    app.camera.resize(root.innerWidth, root.innerHeight, dpr);
  }

  /* ------------------------------------------------------------------ */
  /* Экраны                                                              */
  /* ------------------------------------------------------------------ */

  function showTitle() {
    app.state = 'title';
    TG.HUD.show(false);
    TG.Menus.title({ start: showHub });
  }

  function showHub() {
    app.state = 'hub';
    app.run = null;
    app.minimapOpen = false;
    TG.HUD.show(false);
    TG.Menus.hub({
      save: app.save.data,
      persistent: app.save.persistent
    }, {
      night: function () { startNight({}); },
      buy: buyUpgrade,
      reset: function () {
        TG.save.clear();
        app.save = TG.save.load();
        showHub();
      }
    });
  }

  function buyUpgrade(id) {
    var u = null;
    for (var i = 0; i < TG.UPGRADES.length; i++) if (TG.UPGRADES[i].id === id) u = TG.UPGRADES[i];
    if (!u) return;
    var data = app.save.data;
    var lvl = data.upgrades[id] | 0;
    if (lvl >= u.max) return;
    var price = u.cost[lvl];
    if (data.stash < price) return;
    data.stash -= price;
    data.upgrades[id] = lvl + 1;
    TG.save.save(data);
    app.save = TG.save.load();
    TG.audio.pickup();
    showHub();
  }

  function startNight(opts) {
    opts = opts || {};
    var data = app.save ? app.save.data : TG.save.fresh();
    var tier = opts.tier || app.tierParam || data.tier || 1;
    tier = Math.max(1, Math.min(3, tier));
    var run = TG.World.start({
      seed: opts.seed !== undefined ? opts.seed : app.seedParam,
      tier: tier,
      upgrades: data.upgrades
    });
    run.startStash = run.banked;
    run.dispatchLimit = 2 + tier;
    run.dispatchCount = 0;
    app.run = run;
    app.state = 'play';
    app.minimapOpen = false;
    TG.Menus.clear();
    TG.HUD.show(true);
    app.camera.zoom = TG.CAM.street;
    app.camera.snap(run.player.x, run.player.y);
    app.camera.shake = 0;
    TG.HUD.toast('Квота ' + run.quota + '. До рассвета ' + Math.floor(run.time / 60) + ' минуты.', 'info');

    if ((app.save.data.stats.nights | 0) === 0) {
      var tips = [
        'Присед — C (нажатие, не удержание). Зайди со спины прохожего и жми E — обчистишь карман.',
        'Двери домов: E у входа. Заперто — держи E, чтобы вскрыть.',
        'Жёлтый указатель ведёт к убежищу. Донеси добычу, чтобы закрыть квоту.'
      ];
      tips.forEach(function (t, i) {
        setTimeout(function () {
          if (app.state === 'play') TG.HUD.toast(t, 'info');
        }, 2500 + i * 5000);
      });
    }
  }

  function endNight(win, cause) {
    var run = app.run;
    if (!run || run.phase !== 'play') return;
    if (TG.Minigame) TG.Minigame.close();
    run.phase = 'over';
    run.cause = cause;

    var haul = Math.max(0, run.banked - (run.startStash || 0));
    var bonus = win ? Math.round(haul * 0.25) : 0;
    var newStash = run.banked + bonus;

    var s = app.save.data;
    s.stash = newStash;
    s.stats.nights = (s.stats.nights | 0) + 1;
    s.stats.totalLoot = (s.stats.totalLoot | 0) + haul;
    s.stats.crimes = (s.stats.crimes | 0) + run.crimes;
    if (haul > (s.stats.bestNight | 0)) s.stats.bestNight = haul;
    if (win) {
      s.stats.wins = (s.stats.wins | 0) + 1;
      s.tier = Math.min(3, (s.tier | 0) + 1);
    } else if (cause === 'caught') {
      s.stats.catches = (s.stats.catches | 0) + 1;
    }
    TG.save.save(s);
    app.save = TG.save.load();

    app.state = 'summary';
    TG.HUD.show(false);
    if (win) TG.audio.win(); else TG.audio.lose();

    TG.Menus.summary({
      run: run,
      win: win,
      cause: cause,
      banked: run.banked,
      haul: haul,
      bonus: bonus,
      carryValue: win ? 0 : run.player.carryValue,
      newStash: newStash
    }, {
      hub: showHub
    });
  }

  function openPause() {
    if (TG.Minigame && TG.Minigame.isActive()) return;
    app.state = 'pause';
    TG.Menus.pause({
      resume: function () { app.state = 'play'; TG.Menus.clear(); },
      quit: function () {
        app.state = 'hub';
        app.run = null;
        TG.Menus.clear();
        TG.HUD.show(false);
        showHub();
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Игровые события                                                     */
  /* ------------------------------------------------------------------ */

  var game = {
    notice: function (text, kind) { TG.HUD.toast(text, kind); },

    addHeat: function (run, amount) {
      run.heat.value = Math.min(TG.HEAT.max, run.heat.value + amount);
      run.heat.delay = TG.HEAT.decayDelay;
      run.lastCrime = { x: run.player.x, y: run.player.y };
    },

    onStars: function (run, n) {
      if (n > 0) TG.HUD.toast('Розыск: ' + new Array(n + 1).join('★'), 'bad');
    },

    onCopChasing: function (run, agent) {
      if (!run.heat.active) {
        run.heat.active = true;
        run.heat.value = Math.max(run.heat.value, 35);
        run.heat.delay = TG.HEAT.decayDelay;
        run.lastCrime = { x: run.player.x, y: run.player.y };
        TG.HUD.toast('Полиция видит тебя! Беги или прячься.', 'bad');
        TG.audio.alarm();
      }
    },

    onCopNear: function (run, agent) {
      if (app.camera) app.camera.shakeIt(0.05);
    },

    onCaught: function (run, agent) {
      endNight(false, 'caught');
    },

    onPedCall: function (run, ped) {
      if (ped.calledOnce) return;
      ped.calledOnce = true;
      dispatchCop(run, { x: ped.x, y: ped.y }, {});
    },

    onResidentAlarm: function (run, agent) {
      if (agent.alarmed) return;
      agent.alarmed = true;
      game.addHeat(run, TG.HEAT.alarm);
      TG.HUD.toast('Жильцы вызвали полицию!', 'bad');
      TG.audio.alarm();
      var b = run.scene.meta.building;
      if (run.scene.isIndoor() && b) {
        dispatchCop(run, { x: b.out.x + 0.5, y: b.out.y + 0.5 }, { buildingId: b.id });
      } else {
        dispatchCop(run, { x: run.player.x, y: run.player.y }, {});
      }
    },

    onLoot: function (run, item) {
      TG.Render.spawnParticles(run.player.x, run.player.y - 0.2, 'rgba(232,163,61,0.9)', 8, 1.2);
    },

    bank: function (run) {
      var v = run.player.carryValue;
      if (v <= 0) return;
      run.banked += v;
      TG.Player.emptyCarry(run);
      var haul = run.banked - (run.startStash || 0);
      TG.HUD.toast('Спрятано ' + v + '. За ночь: ' + haul + ' / ' + run.quota, 'good');
      TG.audio.pickup();
      if (haul >= run.quota) endNight(true, 'quota');
    },

    enterBuilding: function (run, b, viaWindow) {
      TG.World.enterBuilding(run, b, !!viaWindow);
      b.burgled = true;
      app.camera.snap(run.player.x, run.player.y);
      TG.HUD.toast('Внутри: ' + TG.buildingTitle(b) + '. Не шуми.', 'info');
      if (TG.audio) TG.audio.ui();

      /* если коп видел, как ты заходишь, — он идёт следом */
      var seenEntry = false;
      if (run.heat.value >= 40 || run.heat.active) {
        var p = run.player;
        var cops = run.street.npcs;
        for (var i = 0; i < cops.length; i++) {
          var a = cops[i];
          if (a.type !== 'cop' || a.down) continue;
          var d = Math.hypot(a.x - p.x, a.y - p.y);
          if (d < 9 && run.street.grid.los(a.x, a.y, p.x, p.y)) { seenEntry = true; break; }
        }
      }
      if (seenEntry) {
        run.pendingEnter = { buildingId: b.id, at: (run.clock || 0) + 2.6, spawned: 0 };
        TG.HUD.toast('Полиция у двери. Времени мало.', 'bad');
      }
    },

    leaveBuilding: function (run) {
      var b = TG.World.leaveBuilding(run);
      if (b) {
        app.camera.snap(run.player.x, run.player.y);
        TG.HUD.toast('На улице', 'info');
      }
    },

    exitViaWindow: function (run, index) {
      var scene = run.scene;
      if (!scene.isIndoor()) return;
      var b = scene.meta.building;
      var w = b && b.windows ? b.windows[index] : null;
      if (!w) return;
      if (TG.Minigame) TG.Minigame.close();
      TG.World.leaveViaWindow(run, w);
      app.camera.snap(run.player.x, run.player.y);
      TG.HUD.toast('Вылез в окно', 'info');
      if (TG.audio) TG.audio.glass();
    },

    changeFloor: function (run, dir) {
      var inter = run.scene.meta.interior;
      if (!inter) return;
      var next = inter.current + dir;
      if (next < 0 || next >= inter.levels.length) return;
      var lv = inter.levels[next];
      TG.World.setLevel(run, inter, next, lv.stairs ? { x: lv.stairs.x + 0.5, y: lv.stairs.y + 0.5 } : null);
      run.target = null;
      run.promptText = null;
      app.camera.snap(run.player.x, run.player.y);
      TG.HUD.toast(next === 0 ? 'Первый этаж' : (next + 1) + '-й этаж', 'info');
      if (TG.audio) TG.audio.ui();
    }
  };
  TG.game = game;

  function dispatchCop(run, pos, opts) {
    if (!pos) return null;
    if (run.dispatchCount >= run.dispatchLimit) {
      if (!run.dispatchFullNoticed) {
        run.dispatchFullNoticed = true;
        TG.HUD.toast('Подкрепления больше не будет', 'info');
      }
      return null;
    }
    run.dispatchCount++;
    var cop = TG.NPC.spawnDispatch(run, pos, opts || {});
    if (cop) {
      TG.HUD.toast('Полиция едет', 'bad');
      TG.audio.alarm();
    }
    return cop;
  }

  /* ------------------------------------------------------------------ */
  /* Обновление                                                          */
  /* ------------------------------------------------------------------ */

  function updatePlay(dt) {
    var run = app.run;
    if (!run || run.phase !== 'play') return;

    run.clock = (run.clock || 0) + dt;
    run.time -= dt;
    if (run.time <= 0) {
      run.time = 0;
      endNight(false, 'dawn');
      return;
    }

    TG.Player.update(run, dt);
    TG.Crime.update(run, dt);

    var evs = run.noiseEvents;
    for (var i = evs.length - 1; i >= 0; i--) {
      evs[i].life -= dt;
      if (evs[i].life <= 0) evs.splice(i, 1);
    }

    updateNpcs(run, dt);
    TG.Heat.update(run, dt);
    updateDispatch(run, dt);
    updatePursuit(run, dt);
    updateSmoke(run, dt);
    handleItems(run);
    TG.Render.updateParticles(dt);

    var targetZoom = run.scene.isIndoor() ? indoorZoom(run) : TG.CAM.street;
    app.camera.zoom += (targetZoom - app.camera.zoom) * Math.min(1, dt * 4);
    app.camera.follow(run.player.x, run.player.y, dt);
    clampCamera(run);

    TG.HUD.update(run, app);
  }

  function updateNpcs(run, dt) {
    /* Интерьер: живут только те, кто на текущем этаже. Улица считается реже
       и только рядом с игроком — иначе 30+ прохожих роняют кадры. */
    if (run.scene.isIndoor()) {
      tickScene(run, run.scene, dt, true, true);
      run._streetAcc = (run._streetAcc || 0) + dt;
      if (run._streetAcc >= 1 / 15) {
        tickScene(run, run.street, run._streetAcc, false, false);
        run._streetAcc = 0;
      }
      return;
    }

    run._streetAcc = (run._streetAcc || 0) + dt;
    if (run._streetAcc < 1 / 30) return;
    tickScene(run, run.street, run._streetAcc, true, false);
    run._streetAcc = 0;
  }

  function tickScene(run, scene, dt, cull, sameLevelOnly) {
    var list = scene.npcs;
    var px = run.player.x, py = run.player.y;
    var cullR2 = TG.PERF.cullTiles * TG.PERF.cullTiles;
    for (var i = list.length - 1; i >= 0; i--) {
      var a = list[i];
      if (sameLevelOnly && (a.level || 0) !== (scene.level || 0)) continue;
      if (a.down) {
        a.downTimer -= dt;
        if (a.downTimer <= 0) {
          a.down = false;
          a.state = 'patrol';
          a.suspicion = 0.3;
        }
        continue;
      }
      if (cull && a.type !== 'cop') {
        var dx = a.x - px, dy = a.y - py;
        if (dx * dx + dy * dy > cullR2) continue;
      }
      if (a.type === 'cop') TG.NPC.updateCop(a, run, dt);
      else if (a.type === 'resident' || a.type === 'clerk') TG.NPC.updateResident(a, run, dt);
      else TG.NPC.updatePedestrian(a, run, dt);
      if (run.phase !== 'play') return;
    }
  }

  function updateDispatch(run, dt) {
    run.callCooldown = Math.max(0, run.callCooldown - dt);
    /* Полиция приезжает по звонкам, а не сама по себе. Единственное исключение —
       полный розыск: тогда в район выезжает последняя свободная машина. */
    if (run.heat.value >= 95 && run.callCooldown <= 0 && run.dispatchCount < run.dispatchLimit) {
      run.callCooldown = 25;
      dispatchCop(run, run.lastCrime || null, {});
    }
  }

  function updatePursuit(run, dt) {
    var pe = run.pendingEnter;
    if (!pe) return;
    if (!run.scene.isIndoor() || run.scene.meta.building.id !== pe.buildingId) {
      run.pendingEnter = null;
      return;
    }
    if ((run.clock || 0) < pe.at) return;
    var b = run.scene.meta.building;
    var inter = run.scene.meta.interior;
    var cop = TG.NPC.make('cop', inter.spawn.x, inter.spawn.y, run.scene, {
      /* иначе коп «с нулевого этажа» никого не видит на верхних */
      level: inter.current,
      grid: inter.levels[inter.current].grid
    });
    cop.state = 'search';
    cop.suspicion = 0.9;
    cop.searchRest = 20;
    cop.lastSeen = { x: run.player.x, y: run.player.y };
    TG.NPC.setGoal(cop, run.player.x, run.player.y);
    run.scene.npcs.push(cop);
    pe.spawned = (pe.spawned || 0) + 1;
    TG.HUD.toast('Полиция в доме!', 'bad');
    TG.audio.alarm();
    if (pe.spawned >= 2) run.pendingEnter = null;
    else pe.at += 4;
  }

  function updateSmoke(run, dt) {
    if (run.smoke) {
      run.smoke.t -= dt;
      if (run.smoke.t <= 0) run.smoke = null;
    }
  }

  function handleItems(run) {
    var input = app.input;
    var p = run.player;
    if (input.wasPressed('KeyQ') && run.coins > 0) {
      run.coins--;
      var tx = p.x + p.facing.x * 2.2, ty = p.y + p.facing.y * 2.2;
      TG.noise(run, { x: tx, y: ty, radius: 6, scene: run.scene, quiet: false, life: 1.0 });
      TG.HUD.toast('Монета брошена. Осталось: ' + run.coins, 'info');
      TG.audio.step(false, true);
      TG.Render.spawnParticles(tx, ty, 'rgba(255,220,150,0.9)', 6, 1);
    }
    if (input.wasPressed('KeyF') && run.smokeCharges > 0) {
      run.smokeCharges--;
      run.smoke = { t: 4, x: p.x, y: p.y };
      TG.HUD.toast('Дымовая шашка', 'good');
      TG.audio.glass();
    }
  }

  function clampCamera(run) {
    var cam = app.camera;
    var g = run.scene.grid;
    var halfW = cam.w / (2 * cam.zoom);
    var halfH = cam.h / (2 * cam.zoom);
    if (g.w < halfW * 2) cam.x = g.w / 2;
    else cam.x = Math.max(halfW, Math.min(g.w - halfW, cam.x));
    if (g.h < halfH * 2) cam.y = g.h / 2;
    else cam.y = Math.max(halfH, Math.min(g.h - halfH, cam.y));
  }

  /* Внутри дома масштаб зависит от планировки: комната должна занимать экран. */
  function indoorZoom(run) {
    var g = run.scene.grid;
    var cam = app.camera;
    var pad = 1.8;
    var z = Math.min(cam.w / (g.w + pad), cam.h / (g.h + pad));
    z = Math.max(TG.CAM.indoorMin, Math.min(TG.CAM.indoorMax, z));
    return z;
  }

  /* ------------------------------------------------------------------ */
  /* Цикл                                                                */
  /* ------------------------------------------------------------------ */

  function loop(ts) {
    requestAnimationFrame(loop);
    var now = ts / 1000;
    var dt = lastTs ? now - lastTs : 0.016;
    lastTs = now;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    dt = Math.min(dt, 0.1);

    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.4) {
      app.fps = fpsFrames / fpsAcc;
      fpsAcc = 0; fpsFrames = 0;
    }

    if (app.state === 'play') {
      var mgActive = !!(TG.Minigame && TG.Minigame.isActive());
      if (mgActive) {
        /* Мини-игра двигает свою метку сама; мир при этом продолжает жить. */
        TG.Minigame.update(dt);
        if (app.input.wasPressed('Escape')) {
          /* Esc уже обработан мини-игрой (она закрылась) — паузу не открываем. */
          app.input.pressed.Escape = false;
        }
      }
      if (app.input.wasPressed('Escape') && !mgActive) {
        openPause();
      } else if (!mgActive) {
        if (app.input.wasPressed('Tab')) app.minimapOpen = !app.minimapOpen;
        if (app.input.wasPressed('F1')) app.debug = !app.debug;
        if (app.input.wasPressed('KeyM')) TG.HUD.toast(TG.audio.toggle() ? 'Звук выключен' : 'Звук включён', 'info');
      }
      if (app.state === 'play') updatePlay(dt);
    } else if (app.state === 'pause') {
      if (app.input.wasPressed('Escape')) {
        app.state = 'play';
        TG.Menus.clear();
      }
    }

    if (app.run) {
      TG.Render.draw(app.run, app.camera);
    } else {
      var ctx = app.camera.ctx;
      ctx.setTransform(app.camera.dpr, 0, 0, app.camera.dpr, 0, 0);
      ctx.fillStyle = '#05070b';
      ctx.fillRect(0, 0, app.camera.w, app.camera.h);
    }

    app.input.endFrame();
  }

  /* ------------------------------------------------------------------ */
  /* Автотест: ?selftest=1                                               */
  /* ------------------------------------------------------------------ */

  function runSelfTest() {
    var out = [];
    var fail = 0;
    function check(name, fn) {
      try {
        var r = fn();
        if (!r) fail++;
        out.push((r ? 'OK' : 'FAIL') + ':' + name);
      } catch (e) {
        fail++;
        out.push('ERR:' + name + '[' + e.message + ']');
      }
    }

    check('city-d1', function () {
      var res = TG.genCityChecked(777, 1);
      return res.city && TG.validateCity(res.city).length === 0;
    });

    var city = TG.genCityChecked(778, 2).city;
    check('interiors', function () {
      var bad = 0;
      city.buildings.forEach(function (b) {
        if (TG.validateInterior(TG.genInterior(b, 2)).length) bad++;
      });
      return bad === 0;
    });

    check('world', function () {
      var run = TG.World.start({ seed: 991, tier: 1, upgrades: {} });
      app.run = run;
      app.state = 'play';
      return run.scene.kind === 'street' && run.scene.npcs.length > 20 && run.city.walkNodes.length > 100;
    });

    check('sim', function () {
      var run = app.run;
      var input = app.input;
      var caught = 0;
      var origCaught = game.onCaught;
      game.onCaught = function () { caught++; };
      for (var i = 0; i < 600; i++) {
        input.down.KeyW = i % 60 < 30;
        input.down.KeyD = i % 60 >= 30;
        TG.Player.update(run, 1 / 60);
        TG.Crime.update(run, 1 / 60);
        updateNpcs(run, 1 / 60);
        TG.Heat.update(run, 1 / 60);
        var evs = run.noiseEvents;
        for (var j = evs.length - 1; j >= 0; j--) { evs[j].life -= 1 / 60; if (evs[j].life <= 0) evs.splice(j, 1); }
        clampCamera(run);
      }
      game.onCaught = origCaught;
      input.down.KeyW = false;
      input.down.KeyD = false;
      var px = run.player.x, py = run.player.y;
      return isFinite(px) && isFinite(py) && run.scene.grid.isWalkable(Math.floor(px), Math.floor(py));
    });

    check('enter-leave', function () {
      var run = app.run;
      var b = run.city.buildings.filter(function (x) { return !x.isShelter; })[0];
      TG.World.enterBuilding(run, b, false);
      var insideOk = run.scene.isIndoor() && run.scene.grid.isWalkable(Math.floor(run.player.x), Math.floor(run.player.y));
      TG.World.leaveBuilding(run);
      return insideOk && run.scene.kind === 'street';
    });

    check('interior-sim', function () {
      var run = app.run;
      var inter = run.scene;
      for (var i = 0; i < 40; i++) TG.World.enterBuilding(run, city.buildings[i % city.buildings.length], false);
      for (var k = 0; k < 300; k++) {
        app.input.down.KeyW = k % 80 < 40;
        TG.Player.update(run, 1 / 60);
        TG.Crime.update(run, 1 / 60);
        updateNpcs(run, 1 / 60);
      }
      app.input.down.KeyW = false;
      var ok = run.scene.isIndoor();
      TG.World.leaveBuilding(run);
      return ok;
    });

    check('floors', function () {
      var run = app.run;
      var b = city.buildings.filter(function (x) { return (x.floors | 0) >= 3; })[0];
      if (!b) return true;
      TG.World.enterBuilding(run, b, false);
      var inter = run.scene.meta.interior;
      var ok = true;
      for (var f = 0; f < inter.levels.length - 1; f++) {
        TG.World.setLevel(run, inter, f, null);
        var st = inter.stairs;
        if (!st) { ok = false; break; }
        run.player.x = st.x + 0.5; run.player.y = st.y + 0.5;
        var t = TG.Crime.target(run);
        if (!t || t.kind !== 'stairs' || !t.up) { ok = false; break; }
        TG.game.changeFloor(run, 1);
        if (inter.current !== f + 1) { ok = false; break; }
      }
      if (ok) {
        var st2 = inter.stairs;
        run.player.x = st2.x + 0.5; run.player.y = st2.y + 0.5;
        var td = TG.Crime.target(run);
        ok = !!td && td.kind === 'stairs' && td.down === true;
        if (ok) {
          TG.game.changeFloor(run, -1);
          ok = inter.current === inter.levels.length - 2;
        }
      }
      TG.World.leaveBuilding(run);
      return ok;
    });

    check('lockpick', function () {
      if (!TG.Minigame) return false;
      var run = app.run;
      var b = run.city.buildings.filter(function (x) { return !x.isShelter; })[0];
      b.locked = true;
      run.player.x = b.out.x + 0.5; run.player.y = b.out.y + 0.5;
      run.enterCooldown = 0;
      app.input.down.KeyE = true;
      app.input.pressed.KeyE = true;
      TG.Crime.update(run, 1 / 60);
      var st = TG.Minigame.getState();
      if (!st || st.type !== 'lock') { app.input.down.KeyE = false; return false; }
      var before = st.pos;
      TG.Minigame.update(1 / 60);
      var moved = st.pos !== before;
      for (var h = 0; h < 8 && TG.Minigame.isActive(); h++) {
        st.pos = st.zoneAt;
        TG.Minigame.strike();
      }
      app.input.down.KeyE = false;
      var ok = !TG.Minigame.isActive() && !b.locked && run.scene.isIndoor();
      TG.World.leaveBuilding(run);
      return ok && moved;
    });

    check('render', function () {
      TG.Render.draw(app.run, app.camera);
      return true;
    });

    check('save', function () {
      var s = TG.save.fresh();
      s.stash = 1234;
      s.upgrades.boots = 2;
      var saved = TG.save.save(s);
      var loaded = TG.save.load();
      if (!saved) return loaded.data.stash === 1234;
      return loaded.data.stash === 1234 && loaded.data.upgrades.boots === 2;
    });

    var div = document.createElement('div');
    div.id = 'testout';
    div.style.position = 'fixed';
    div.style.left = '-9999px';
    div.textContent = (fail === 0 ? 'SELFTEST PASS' : 'SELFTEST FAIL(' + fail + ')') + ' | ' + out.join(' | ');
    document.body.appendChild(div);
    document.title = div.textContent;
    app.state = 'done';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  /* Отладочный/тестовый фасад: пинает игру без браузера. */
  TG.app.api = {
    showTitle: showTitle,
    showHub: showHub,
    startNight: startNight,
    endNight: endNight,
    updatePlay: updatePlay,
    openPause: openPause,
    buyUpgrade: buyUpgrade,
    getState: function () { return app.state; }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);