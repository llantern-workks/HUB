/* КВОТА — преступления и взаимодействия: кража, грабёж, лом, взлом, лут, код. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var C = TG.CRIME;

  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function behind(agent, p) {
    if (!agent || !agent.dir) return false;
    var dx = p.x - agent.x, dy = p.y - agent.y;
    return dx * agent.dir.x + dy * agent.dir.y < 0;
  }

  function inFront(agent, p) {
    if (!agent || !agent.dir) return false;
    var dx = agent.x - p.x, dy = agent.y - p.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 0.001;
    return (dx / len) * p.facing.x + (dy / len) * p.facing.y > 0.2;
  }

  function nearestNpc(run, range, filter) {
    var list = run.scene.npcs;
    var lvl = run.scene.level || 0;
    var best = null, bestD = range;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.down) continue;
      /* жильцы с других этажей не считаются: иначе можно вырубить человека сквозь потолок */
      if ((a.level || 0) !== lvl) continue;
      if (filter && !filter(a)) continue;
      var d = dist(run.player.x, run.player.y, a.x, a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  /* Здание, в котором мы сейчас находимся (или null на улице). */
  function buildingOf(run) {
    var meta = run.scene && run.scene.meta;
    return (meta && meta.building) ? meta.building : null;
  }

  /* Коды, которые игрок уже прочитал: запоминаем по зданию, а не «вообще». */
  function knownCodes(run) {
    if (!run.player.codes) run.player.codes = {};
    return run.player.codes;
  }

  function knowsCode(run) {
    var b = buildingOf(run);
    var codes = knownCodes(run);
    if (b && codes[b.id]) return true;
    return !!run.player.hasCode;
  }

  /* Какую последовательность вводить в сейф. */
  function codeFor(run, loot) {
    var b = buildingOf(run);
    var codes = knownCodes(run);
    if (b && codes[b.id]) return String(codes[b.id]);
    if (loot && loot.item && loot.item.code) return String(loot.item.code);
    if (run.player.codeValue) return String(run.player.codeValue);
    return '';
  }

  function floorName(i) {
    return i === 0 ? '1-й' : (i + 1) + '-й';
  }

  /* Лестница: рядом с ней E ведёт вверх, X — вниз. */
  function stairsTarget(run, inter) {
    if (!inter || !inter.stairs) return null;
    var st = inter.stairs;
    var p = run.player;
    if (Math.abs(p.x - (st.x + 0.5)) >= 0.75) return null;
    if (Math.abs(p.y - (st.y + 0.5)) >= 0.75) return null;
    var up = inter.current < inter.levels.length - 1;
    var down = inter.current > 0;
    if (!up && !down) return null;
    var label;
    if (up && down) {
      label = '<b>E</b> — на ' + floorName(inter.current + 1) + ' этаж · ' +
        '<b>X</b> — на ' + floorName(inter.current - 1) + ' этаж';
    } else if (up) {
      label = '<b>E</b> — подняться на ' + floorName(inter.current + 1) + ' этаж';
    } else {
      label = '<b>E</b> — спуститься на ' + floorName(inter.current - 1) + ' этаж';
    }
    return { kind: 'stairs', dir: up ? 1 : -1, up: up, down: down, stairs: st, label: label };
  }

  /* Что можно сделать рядом. */
  function target(run) {
    var p = run.player;
    var scene = run.scene;

    if (scene.isIndoor()) {
      var inter = scene.meta.interior;

      /* 0. лестница — всегда первая: иначе добыча у ступеней перехватывает E */
      var st = stairsTarget(run, inter);
      if (st) return st;

      /* 1. добыча внутри */
      var knows = knowsCode(run);
      var best = null, bestD = TG.PLAYER.interactRange + 0.55;
      var blocked = null, blockedD = 1e9;
      for (var i = 0; i < inter.loot.length; i++) {
        var l = inter.loot[i];
        if (l.taken) continue;
        var d = dist(p.x, p.y, l.x + 0.5, l.y + 0.5);
        if (d > TG.PLAYER.interactRange + 0.55) continue;
        if (l.item.needsCode && !knows) {
          if (d < blockedD) { blockedD = d; blocked = l; }
          continue;
        }
        if (d < bestD) { bestD = d; best = l; }
      }
      if (!best && blocked) best = blocked;
      if (best) {
        var it = best.item;
        if (it.isCode) {
          return { kind: 'codeNote', loot: best, label: 'забрать код от сейфа' };
        }
        if (it.needsCode && !knows) {
          return { kind: 'needCode', loot: best, label: 'сейф: нужен код' };
        }
        if (run.player.carryWeight + it.weight > run.derived.capacity + 0.001) {
          return { kind: 'full', loot: best, label: 'не влезет: ' + it.name + ' · разгрузиться' };
        }
        if (it.locked) {
          if (it.needsCode) {
            return { kind: 'safeOpen', loot: best, label: 'набрать код', duration: 2.2 };
          }
          return {
            kind: 'lock', loot: best, label: 'вскрыть замок',
            duration: (it.weight > 3 ? 2.8 : 2.0) * run.derived.pickMul
          };
        }
        return { kind: 'take', loot: best, label: 'взять «' + it.name + '» (' + it.value + ')' };
      }
    }

    /* 2. люди */
    var n = nearestNpc(run, TG.PLAYER.interactRange + 0.25, function (a) {
      return a.type === 'pedestrian' || a.type === 'resident' || a.type === 'clerk';
    });
    if (n) {
      if (p.crouch) return { kind: 'pick', npc: n, label: '<b>E</b> — обчистить карман' };
      if (behind(n, p) && n.state !== 'chase' && n.state !== 'flee' && n.suspicion < 0.6) {
        return { kind: 'takedown', npc: n, label: '<b>R</b> — вырубить сзади' };
      }
    }

    /* 3. двери, окна, убежище */
    if (scene.isIndoor()) {
      var inter2 = scene.meta.interior;
      var door = inter2.door;
      if (door && dist(p.x, p.y, door.x + 0.5, door.y + 0.5) < 1.5) {
        return { kind: 'exit', label: 'выйти на улицу' };
      }
      /* вылезти обратно в уже выбитое окно — второй выход, если у двери ждут */
      var outWin = brokenWindowNear(run, inter2);
      if (outWin) return outWin;
    } else {
      var b = buildingNearDoor(run);
      if (b) {
        if (b.isShelter) {
          if (p.carryValue > 0) return { kind: 'bank', label: 'спрятать добычу: ' + p.carryValue };
          return { kind: 'shelter', label: 'убежище: нечего прятать' };
        }
        if (b.locked) {
          return {
            kind: 'door', building: b, label: 'вскрыть дверь',
            duration: (b.type === 'shop' ? 2.9 : 2.4) * run.derived.pickMul
          };
        }
        return { kind: 'enter', building: b, label: 'войти: ' + TG.buildingTitle(b) };
      }
      var bw = buildingNearWindow(run);
      if (bw) {
        return {
          kind: 'window', building: bw,
          label: run.derived.crowbar ? 'выбить окно ломом' : 'выбить окно',
          duration: run.derived.crowbar ? 0.7 : 1.6
        };
      }
    }
    return null;
  }

  /* Окно, через которое можно вылезти: только выбитое и только на первом этаже. */
  function brokenWindowNear(run, inter) {
    var b = buildingOf(run);
    if (!b || !b.windows || !inter.windows) return null;
    if ((inter.current | 0) !== 0) return null;
    var wmap = (run.windows && run.windows[b.id]) || {};
    var p = run.player;
    for (var i = 0; i < inter.windows.length && i < b.windows.length; i++) {
      if (!wmap[i]) continue;
      var w = inter.windows[i];
      if (dist(p.x, p.y, w.x + 0.5, w.y + 0.5) > 1.4) continue;
      return { kind: 'windowOut', winIndex: i, window: { x: w.x + 0.5, y: w.y + 0.5 }, label: 'вылезти в окно' };
    }
    return null;
  }

  function buildingNearDoor(run) {
    var p = run.player;
    var list = run.city.buildings;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (dist(p.x, p.y, b.out.x + 0.5, b.out.y + 0.5) < 1.35) return b;
    }
    return null;
  }

  function buildingNearWindow(run) {
    var p = run.player;
    var list = run.city.buildings;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      for (var k = 0; k < b.windows.length; k++) {
        var w = b.windows[k];
        if (dist(p.x, p.y, w.x + 0.5, w.y + 0.5) < 1.35) return b;
      }
    }
    return null;
  }

  /* ---------------- действия ---------------- */

  function holdAction(run, spec) {
    spec.elapsed = 0;
    run.action = spec;
  }

  function update(run, dt) {
    var p = run.player;
    var input = TG.app.input;
    var act = run.action;

    /* Пока открыта мини-игра, мир живёт, но игровые действия заблокированы:
       иначе каждое нажатие E перезапускало бы отмычку с нуля. */
    if (TG.Minigame && TG.Minigame.isActive()) return;

    if (run.enterCooldown > 0) {
      run.enterCooldown -= dt;
      return;
    }

    if (act) {
      if (act.kind === 'instant') {
        act.run();
        run.action = null;
        return;
      }
      if (act.kind === 'minigame') {
        /* мини-игра закрылась, не сообщив об этом (например, Esc) */
        run.action = null;
        return;
      }
      if (act.kind !== 'mug' && !input.isDown('KeyE')) {
        run.action = null;
        run.promptText = null;
        return;
      }
      act.elapsed += dt;
      if (act.elapsed >= act.duration) {
        run.action = null;
        act.run();
      }
      return;
    }

    var t = target(run);
    run.target = t;
    run.promptText = t ? t.label : null;

    /* Вниз по лестнице — отдельная клавиша: E уже занята подъёмом. */
    if (t && t.kind === 'stairs' && t.up && t.down && input.wasPressed('KeyX')) {
      TG.game.changeFloor(run, -1);
      return;
    }

    if (input.wasPressed('KeyR')) {
      var tk = nearestNpc(run, TG.PLAYER.interactRange + 0.25, function (a) {
        return a.type === 'pedestrian' || a.type === 'resident' || a.type === 'clerk';
      });
      if (tk && behind(tk, p) && tk.state !== 'chase' && tk.state !== 'flee' && tk.suspicion < 0.6) {
        doTakedown(run, tk);
        return;
      }
    }

    if (input.mouse.rightPressed) {
      var m = nearestNpc(run, TG.CRIME.mugRange, function (a) {
        return a.type === 'pedestrian' || a.type === 'resident' || a.type === 'clerk';
      });
      if (m && inFront(m, p)) {
        startMug(run, m);
        return;
      }
    }

    if (!t) return;
    var eHeld = input.isDown('KeyE');
    var ePressed = input.wasPressed('KeyE');
    if (!eHeld) return;

    if (t.kind === 'bank') {
      if (ePressed) run.action = { kind: 'instant', run: function () { TG.game.bank(run); } };
      return;
    }
    if (t.kind === 'shelter') {
      if (ePressed) TG.game.notice('В убежище пусто. Принеси добычу.');
      return;
    }
    if (t.kind === 'exit') {
      if (ePressed) TG.game.leaveBuilding(run);
      return;
    }
    if (t.kind === 'windowOut') {
      if (ePressed) TG.game.exitViaWindow(run, t.winIndex);
      return;
    }
    if (t.kind === 'stairs') {
      if (ePressed) TG.game.changeFloor(run, t.up ? 1 : -1);
      return;
    }
    if (t.kind === 'enter') {
      if (ePressed) run.action = { kind: 'instant', run: function () { TG.game.enterBuilding(run, t.building); } };
      return;
    }
    if (t.kind === 'needCode') {
      if (ePressed) TG.game.notice('Сейф заперт. Код должен быть где-то в доме.');
      return;
    }
    if (t.kind === 'full') {
      if (ePressed) TG.game.notice('Сумка полна. Разгрузиться в убежище.');
      return;
    }
    if (t.kind === 'take') {
      holdAction(run, {
        kind: 'take', duration: 0.45, label: 'беру…',
        run: function () { takeLoot(run, t.loot); }
      });
      return;
    }
    if (t.kind === 'codeNote') {
      holdAction(run, {
        kind: 'take', duration: 1.0, label: 'читаю код…',
        run: function () { takeLoot(run, t.loot); }
      });
      return;
    }
    if (t.kind === 'lock') {
      return startLockpick(run, t);
    }
    if (t.kind === 'safeOpen') {
      return startKeypad(run, t);
    }
    if (t.kind === 'door') {
      return startLockpick(run, { loot: null, building: t.building, isDoor: true });
    }
    if (t.kind === 'window') {
      holdAction(run, {
        kind: 'window', duration: t.duration || 1.6, label: 'окно…',
        run: function () { breakWindow(run, t.building); }
      });
      return;
    }
    if (t.kind === 'pick') {
      var isBehind = behind(t.npc, p);
      holdAction(run, {
        kind: 'pick',
        duration: TG.CRIME.pickTime * (isBehind ? 0.85 : 1.2),
        label: 'карман…',
        run: function () { pickpocket(run, t.npc, isBehind); }
      });
      return;
    }
    if (t.kind === 'takedown') {
      doTakedown(run, t.npc);
    }
  }

  /* ---------------- мини-игры ---------------- */

  function startLockpick(run, t) {
    var p = run.player;
    if (TG.Minigame.isActive()) return;
    run.action = { kind: 'minigame' };
    TG.Minigame.start('lock', {
      title: t.isDoor ? 'Замок двери' : 'Замок',
      need: t.isDoor ? 3 : (t.loot && t.loot.item.weight > 3 ? 4 : 3),
      speed: t.isDoor ? 1.05 : 0.92,
      zone: t.isDoor ? 0.15 : 0.18,
      onSuccess: function () {
        run.action = null;
        if (t.isDoor) {
          t.building.locked = false;
          t.building.burgled = true;
          TG.noise(run, { x: p.x, y: p.y, radius: TG.NOISE.door, scene: run.scene });
          TG.Heat.add(run, 3, 'взлом');
          TG.game.notice('Дверь открыта', 'good');
          TG.game.enterBuilding(run, t.building);
        } else {
          t.loot.item.locked = false;
          TG.game.notice('Замок вскрыт', 'good');
          TG.noise(run, { x: p.x, y: p.y, radius: TG.NOISE.lockpick, scene: run.scene });
          TG.Heat.add(run, 2, 'взлом');
        }
        if (TG.audio) TG.audio.pickup();
      },
      onFail: function () {
        run.action = null;
        TG.game.notice('Сорвалось — нашумел!', 'bad');
        TG.noise(run, { x: p.x, y: p.y, radius: TG.NOISE.lockpick * 2.5, scene: run.scene });
        TG.Heat.add(run, 7, 'взлом');
        if (TG.audio) TG.audio.takedown();
      },
      onCancel: function () { run.action = null; }
    });
  }

  function startKeypad(run, t) {
    var p = run.player;
    var code = codeFor(run, t.loot);
    if (!code) {
      TG.game.notice('Сначала найди бумажку с кодом', 'info');
      return;
    }
    if (TG.Minigame.isActive()) return;
    run.action = { kind: 'minigame' };
    TG.Minigame.start('keypad', {
      title: 'Сейф',
      code: code,
      need: 3,
      onSuccess: function () {
        run.action = null;
        t.loot.item.locked = false;
        t.loot.item.needsCode = false;
        TG.game.notice('Сейф открыт', 'good');
        TG.noise(run, { x: p.x, y: p.y, radius: TG.NOISE.lockpick, scene: run.scene });
        if (TG.audio) TG.audio.pickup();
      },
      onWrong: function () {
        TG.Heat.add(run, 4, 'сейф');
        TG.noise(run, { x: p.x, y: p.y, radius: 2.5, scene: run.scene });
      },
      onFail: function () {
        run.action = null;
        TG.game.notice('Замок сейфа заблокирован', 'bad');
        TG.Heat.add(run, 10, 'сейф');
        TG.noise(run, { x: p.x, y: p.y, radius: TG.NOISE.lockpick * 2, scene: run.scene });
      },
      onCancel: function () { run.action = null; }
    });
  }

  /* ---------------- эффекты ---------------- */

  function takeLoot(run, l) {
    var it = l.item;
    if (it.isCode) {
      run.player.hasCode = true;
      run.player.codeValue = it.code ? String(it.code) : '';
      var b = buildingOf(run);
      if (b && it.code) knownCodes(run)[b.id] = String(it.code);
      l.taken = true;
      TG.game.notice('Код от сейфа записан: ' + (it.code || '????'), 'good');
      if (TG.audio) TG.audio.pickup();
      return;
    }
    if (!TG.Player.addCarry(run, it)) {
      TG.game.notice('Не влезает в сумку', 'bad');
      return;
    }
    l.taken = true;
    run.crimes = (run.crimes || 0) + 1;
    TG.game.notice('Взято: ' + it.name + ' +' + it.value, 'good');
    if (TG.audio) TG.audio.pickup();
    if (TG.game.onLoot) TG.game.onLoot(run, it);
  }

  function pickpocket(run, npc, isBehind) {
    var p = run.player;
    if (!npc.loot || !npc.loot.length) {
      TG.game.notice('Карман пуст', 'info');
      return;
    }
    var chance = run.player.crouch ? 0.93 : 0.85;
    if (!isBehind) chance -= 0.28;
    if (Math.random() > chance) {
      TG.game.notice('Заметили!', 'bad');
      npc.state = 'flee';
      npc.fleeTime = 6;
      npc.callTimer = TG.CRIME.callDelay;
      npc.callScheduled = true;
      TG.Heat.add(run, TG.HEAT.failPick, 'кража');
      TG.noise(run, { x: npc.x, y: npc.y, radius: TG.NOISE.scream, scene: run.scene, panic: true });
      return;
    }
    var kind = npc.loot.pop();
    var def = TG.LOOT.kinds[kind];
    var value = Math.round((def.base[0] + Math.random() * (def.base[1] - def.base[0])) * (1 + run.tier * 0.35));
    var item = { kind: kind, name: def.name, value: value, weight: def.weight };
    if (!TG.Player.addCarry(run, item)) {
      TG.game.notice('Не влезает', 'bad');
      return;
    }
    run.crimes++;
    TG.Heat.add(run, 4, 'кража');
    TG.game.notice('Кошелёк: +' + value, 'good');
    if (TG.audio) TG.audio.pickup();
    npc.wasRobbed = true;
  }

  function startMug(run, npc) {
    var p = run.player;
    run.action = {
      kind: 'mug', elapsed: 0, duration: TG.CRIME.mugTime, label: 'угрожаю…',
      run: function () {
        if (!npc.loot) npc.loot = [];
        var total = 0;
        npc.loot.forEach(function (kind) {
          var def = TG.LOOT.kinds[kind];
          var v = Math.round((def.base[0] + Math.random() * (def.base[1] - def.base[0])) * (1 + run.tier * 0.35) * 1.15);
          if (TG.Player.addCarry(run, { kind: kind, name: def.name, value: v, weight: def.weight })) total += v;
        });
        npc.loot = [];
        npc.state = 'flee';
        npc.fleeTime = 5;
        npc.callTimer = TG.CRIME.callDelay;
        run.crimes++;
        TG.Heat.add(run, TG.HEAT.mug, 'грабёж');
        TG.noise(run, { x: p.x, y: p.y, radius: TG.NOISE.mug, scene: run.scene, panic: true });
        TG.game.notice('Отдал: +' + total, 'good');
        if (TG.audio) TG.audio.mug();
      }
    };
  }

  function doTakedown(run, npc) {
    var p = run.player;
    if (!npc || npc.down) return;
    if (!behind(npc, p)) { TG.game.notice('Нужно зайти со спины', 'info'); return; }
    if (npc.state === 'chase' || npc.state === 'flee') { TG.game.notice('Он настороже', 'info'); return; }
    npc.down = true;
    npc.downTimer = 20;
    npc.path = null;
    npc.state = 'asleep';
    run.crimes++;
    TG.noise(run, { x: p.x, y: p.y, radius: TG.NOISE.takedown, scene: run.scene });
    TG.Heat.add(run, TG.HEAT.takedown, 'тихое устранение');
    TG.game.notice('Вырублен', 'good');
    if (TG.audio) TG.audio.takedown();
  }

  function breakWindow(run, b) {
    var p = run.player;
    if (!run.windows) run.windows = {};
    if (!run.windows[b.id]) run.windows[b.id] = {};
    var idx = 0;
    for (var i = 0; i < b.windows.length; i++) {
      var w = b.windows[i];
      if (dist(p.x, p.y, w.x + 0.5, w.y + 0.5) < 1.35) { idx = i; break; }
    }
    run.windows[b.id][idx] = true;
    b.brokenWindow = true;
    b.locked = false;
    b.burgled = true;
    TG.noise(run, { x: p.x, y: p.y, radius: TG.NOISE.glass, scene: run.scene, panic: true });
    TG.Heat.add(run, TG.HEAT.window, 'разбитое окно');
    TG.game.notice('Окно выбито — шумно!', 'bad');
    if (TG.audio) TG.audio.glass();
    TG.game.enterBuilding(run, b, true);
  }

  TG.Crime = {
    update: update,
    target: target,
    behind: behind,
    nearestNpc: nearestNpc,
    inFront: inFront,
    /* Код от сейфа, уже прочитанный в этом доме (для таблички в HUD). */
    knownCode: function (run) {
      var b = buildingOf(run);
      if (!b) return null;
      var codes = run.player.codes || {};
      if (codes[b.id]) return String(codes[b.id]);
      return run.player.hasCode && run.player.codeValue ? String(run.player.codeValue) : null;
    }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);