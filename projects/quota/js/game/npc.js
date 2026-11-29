/* КВОТА — прохожие, полиция, жильцы. Навигация, зрение, слух, состояния. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var V = TG.VIEW;
  var S = TG.SUSP;
  var R = Math.random;

  function rnd(a, b) { return a + R() * (b - a); }

  /* ---------------- навигация ---------------- */

  function setGoal(agent, x, y) {
    if (!isFinite(x) || !isFinite(y)) return false;
    var path = agent.grid.astar(agent.x, agent.y, x, y, 14000);
    if (!path || !path.length) return false;
    agent.path = agent.grid.smoothPath(path, agent.x, agent.y);
    agent.pathIndex = 0;
    agent.goal = { x: x, y: y };
    return true;
  }

  function pathDone(agent) {
    return !agent.path || agent.pathIndex >= agent.path.length;
  }

  function moveAlong(agent, dt, speed) {
    if (pathDone(agent)) return true;
    var node = agent.path[agent.pathIndex];
    var tx = node.x + 0.5, ty = node.y + 0.5;
    var dx = tx - agent.x, dy = ty - agent.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var step = speed * dt;
    if (d <= step) {
      agent.x = tx; agent.y = ty;
      agent.pathIndex++;
      return pathDone(agent);
    }
    agent.x += (dx / d) * step;
    agent.y += (dy / d) * step;
    agent.dir = { x: dx / d, y: dy / d };
    return false;
  }

  function trackMotion(agent, dt, onStuck) {
    var moved = Math.abs(agent.x - agent.px) + Math.abs(agent.y - agent.py);
    agent.px = agent.x; agent.py = agent.y;
    if (!pathDone(agent) && moved < 0.004) {
      agent.stuckTime += dt;
      if (agent.stuckTime > TG.NPC.stuckTime) {
        agent.stuckTime = 0;
        agent.path = null;
        agent.pathIndex = 0;
        agent.goal = null;
        if (onStuck) onStuck();
        return true;
      }
    } else {
      agent.stuckTime = 0;
    }
    return false;
  }

  function randomNear(grid, x, y, minR, maxR) {
    for (var i = 0; i < 10; i++) {
      var a = R() * Math.PI * 2;
      var r = minR + R() * (maxR - minR);
      var tx = Math.floor(x + Math.cos(a) * r);
      var ty = Math.floor(y + Math.sin(a) * r);
      if (grid.isWalkable(tx, ty)) return { x: tx + 0.5, y: ty + 0.5 };
    }
    return null;
  }

  /* ---------------- зрение ---------------- */

  function perception(agent, run) {
    var p = run.player;
    if (run.hidden) return { visible: false, dist: 99 };
    if (agent.scene !== run.scene) return { visible: false, dist: 99 };
    if ((agent.level || 0) !== (run.scene.level || 0)) return { visible: false, dist: 99 };
    if (agent.state === 'sleep') return { visible: false, dist: 99 };
    var range = agent.type === 'cop' ? V.copRange : (agent.scene.isIndoor() ? V.indoorRange : V.range);
    if (agent.state === 'chase') range += 2.0;
    var dx = p.x - agent.x, dy = p.y - agent.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > range) return { visible: false, dist: dist };
    var ang = Math.atan2(dy, dx);
    var fa = Math.atan2(agent.dir.y, agent.dir.x);
    var diff = Math.abs(((ang - fa + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (diff > V.halfAngle && dist > 1.5) return { visible: false, dist: dist };
    if (!agent.grid.los(agent.x, agent.y, p.x, p.y)) return { visible: false, dist: dist };
    return { visible: true, dist: dist };
  }

  function playerVisibility(run) {
    var p = run.player;
    var light = TG.Light.at(run.scene.lights, run.scene.grid, p.x, p.y);
    var f = p.crouch ? TG.VIS.crouch : (p.sprinting ? TG.VIS.sprint : TG.VIS.stand);
    f *= run.derived.visibility;
    f *= light >= 0.72 ? 1 : (light >= 0.42 ? 0.82 : TG.VIS.dark);
    if (run.smoke) f *= 0.45;
    return Math.max(0.06, Math.min(1.3, f));
  }

  function gainSuspicion(dt, dist, broadness, vis) {
    var prox = 1 / Math.max(0.6, dist * 0.22);
    return broadness * prox * vis * dt;
  }

  function notifyNoise(run, ev) {
    var list = ev.scene.npcs;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.down) continue;
      if ((a.level || 0) !== (ev.level || 0)) continue;
      if (ev.quiet && a.type === 'pedestrian') continue;
      var dx = ev.x - a.x, dy = ev.y - a.y;
      if (dx * dx + dy * dy > ev.radius * ev.radius) continue;

      if (a.type === 'cop') {
        if (a.state === 'patrol' || a.state === 'investigate') {
          a.suspicion = Math.max(a.suspicion, ev.radius >= 6 ? 0.75 : 0.5);
          a.investigateRest = S.searchTime;
          if (setGoal(a, ev.x, ev.y)) a.state = 'investigate';
        }
      } else if (a.type === 'resident' || a.type === 'clerk') {
        if (a.state === 'patrol') {
          a.suspicion = Math.max(a.suspicion, 0.6);
          a.investigateRest = 3.5;
          if (setGoal(a, ev.x, ev.y)) a.state = 'investigate';
        }
      } else if (a.type === 'pedestrian' && ev.panic) {
        a.state = 'flee';
        a.fleeTime = 2 + R() * 2.5;
        a.fleeDir = { x: a.x - ev.x, y: a.y - ev.y };
        a.path = null;
      }
    }
    return ev;
  }

  /* ---------------- поимка и погоня ---------------- */

  function tryCatch(agent, run) {
    if (agent.scene !== run.scene) return false;
    if ((agent.level || 0) !== (run.scene.level || 0)) return false;
    var p = run.player;
    var dx = p.x - agent.x, dy = p.y - agent.y;
    if (dx * dx + dy * dy < TG.NPC.catchRadius * TG.NPC.catchRadius) {
      if (TG.game && TG.game.onCaught) TG.game.onCaught(run, agent);
      return true;
    }
    return false;
  }

  function chaseStep(agent, run, dt, speed) {
    /* Гонимся к последней замеченной точке, а не к живой позиции:
       иначе от полиции не оторваться, даже завернув за угол. */
    var p = run.player;
    var target = agent.lastSeen || { x: p.x, y: p.y };
    var near = Math.hypot(p.x - target.x, p.y - target.y) < 1.2;
    var tx = near ? p.x : target.x;
    var ty = near ? p.y : target.y;

    var dx = tx - agent.x, dy = ty - agent.y;
    var dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
    agent.dir = { x: dx / dist, y: dy / dist };

    if (dist < 2.6 && agent.grid.los(agent.x, agent.y, tx, ty)) {
      var step = Math.min(speed * dt, Math.max(0, dist - 0.35));
      agent.x += (dx / dist) * step;
      agent.y += (dy / dist) * step;
      agent.path = null;
    } else {
      agent.repath -= dt;
      if (agent.repath <= 0) {
        agent.repath = TG.NPC.repath;
        setGoal(agent, tx, ty);
      }
      moveAlong(agent, dt, speed);
    }
  }

  /* ---------------- полицейский ---------------- */

  function updateCop(agent, run, dt) {
    var p = run.player;
    var seen = perception(agent, run);
    var vis = playerVisibility(run);

    /* На улице ночью полиция не придирается к прохожим. Подозрение растёт, если
       розыск уже большой, если преступление было только что рядом, если ты бежишь
       поблизости или стоишь вплотную. */
    /* Полиция реагирует на преступления, а не на само твоё существование.
       Иначе ночная улица превращается в тир: коп ловит тебя просто за то,
       что ты прошёл мимо. */
    var recentCrime = run.crimeTime !== undefined && (run.clock - run.crimeTime) < 8 && seen.dist < 10;
    var suspicious = recentCrime || run.heat.value >= 60;

    if (seen.visible) {
      agent.lostTimer = 0;
      agent.lastSeen = { x: p.x, y: p.y };
      if (agent.state !== 'chase') {
        if (suspicious) {
          agent.suspicion = Math.min(1, agent.suspicion + gainSuspicion(dt, seen.dist, 2.6, vis));
          if (agent.suspicion > 0.22 && agent.state === 'patrol') agent.state = 'investigate';
          agent.investigateRest = S.searchTime;
        } else {
          agent.suspicion = Math.max(0, agent.suspicion - S.decay * dt);
        }
      }
    } else {
      agent.lostTimer += dt;
      agent.suspicion = Math.max(0, agent.suspicion - S.decay * dt);
    }

    if (agent.suspicion >= 1) agent.state = 'chase';

    if (agent.state === 'chase') {
      if (TG.game) TG.game.onCopChasing(run, agent);
      if (!seen.visible && agent.lostTimer > S.loseSight) {
        agent.state = 'search';
        agent.searchRest = S.searchTime;
        if (agent.lastSeen) setGoal(agent, agent.lastSeen.x, agent.lastSeen.y);
        return;
      }
      if (agent.chaseTimer > 14 && !seen.visible) {
        agent.state = 'search';
        agent.searchRest = S.searchTime;
        agent.chaseTimer = 0;
        return;
      }
      agent.chaseTimer += dt;
      /* копы тоже устают: долгая погоня замедляется, иначе от них не уйти */
      var chaseSpeed = TG.NPC.copChase;
      if (agent.chaseTimer > 10) chaseSpeed *= 0.62;
      else if (agent.chaseTimer > 5) chaseSpeed *= 0.8;
      chaseStep(agent, run, dt, chaseSpeed);
      if (TG.game) TG.game.onCopNear(run, agent);
      tryCatch(agent, run);
      return;
    }

    if (agent.state === 'search') {
      agent.searchRest -= dt;
      if (!pathDone(agent)) moveAlong(agent, dt, TG.NPC.copPatrol * 1.25);
      else if (agent.searchRest > 0) {
        var ls = agent.lastSeen || { x: agent.x, y: agent.y };
        var t = randomNear(agent.grid, ls.x, ls.y, 1, S.searchRadius);
        if (t) setGoal(agent, t.x, t.y);
      } else {
        agent.state = 'patrol';
        agent.suspicion = 0;
        agent.lastSeen = null;
      }
      trackMotion(agent, dt, function () { agent.searchRest -= 1.5; });
      return;
    }

    if (agent.state === 'investigate') {
      agent.investigateRest -= dt;
      if (!pathDone(agent)) moveAlong(agent, dt, TG.NPC.copPatrol * 1.2);
      else if (agent.investigateRest <= 0) {
        agent.state = seen.visible ? 'investigate' : 'search';
        if (agent.state === 'search') agent.searchRest = S.searchTime;
      }
      trackMotion(agent, dt, function () { agent.state = 'search'; agent.searchRest = S.searchTime; });
      return;
    }

    /* patrol */
    if (pathDone(agent)) {
      agent.wait -= dt;
      if (agent.wait <= 0) {
        pickPatrolTarget(agent, run);
        agent.wait = 1 + R() * 2.4;
      }
    } else {
      moveAlong(agent, dt, TG.NPC.copPatrol);
    }
    trackMotion(agent, dt, function () { pickPatrolTarget(agent, run); });
  }

  function pickPatrolTarget(agent, run) {
    var scene = agent.scene;
    if (scene.isIndoor()) {
      var room = agent.home;
      if (room) {
        var t = randomNear(agent.grid, room.x + room.w / 2, room.y + room.h / 2, 0.5,
          Math.max(1, Math.min(room.w, room.h) / 2));
        if (t && setGoal(agent, t.x, t.y)) return;
      }
      var any = randomNear(agent.grid, agent.x, agent.y, 2, 6);
      if (any) setGoal(agent, any.x, any.y);
      return;
    }
    var nodes = run.city.walkNodes;
    if (!nodes.length) return;
    var base = null;
    if (agent.beat && agent.beat.length) {
      base = agent.beat[agent.beatIndex % agent.beat.length] || agent.beat[0];
      agent.beatIndex = (agent.beatIndex + 1) % agent.beat.length;
    }
    if (!base) base = nodes[Math.floor(R() * nodes.length)];
    if (base) setGoal(agent, base.x, base.y);
  }

  /* ---------------- прохожий ---------------- */

  function updatePedestrian(agent, run, dt) {
    if (agent.callTimer > 0) {
      agent.callTimer -= dt;
      if (agent.callTimer <= 0 && TG.game && TG.game.onPedCall) TG.game.onPedCall(run, agent);
    }

    if (agent.state === 'flee') {
      agent.fleeTime -= dt;
      if (agent.fleeTime <= 0) {
        respawnPedestrian(agent, run);
        return;
      }
      if (pathDone(agent)) {
        var dir = agent.fleeDir || { x: R() * 2 - 1, y: R() * 2 - 1 };
        var away = randomNear(agent.grid, agent.x + dir.x * 9, agent.y + dir.y * 9, 2, 9);
        if (away) setGoal(agent, away.x, away.y);
      } else {
        moveAlong(agent, dt, TG.NPC.flee);
      }
      trackMotion(agent, dt);
      return;
    }

    for (var i = 0; i < run.noiseEvents.length; i++) {
      var ev = run.noiseEvents[i];
      if (ev.scene !== agent.scene || !ev.panic || ev.pedConsumed) continue;
      var dx = ev.x - agent.x, dy = ev.y - agent.y;
      if (dx * dx + dy * dy > 49) continue;
      ev.pedConsumed = true;
      agent.state = 'flee';
      agent.fleeTime = 2 + R() * 2.5;
      agent.fleeDir = { x: dx, y: dy };
      agent.path = null;
    }

    if (pathDone(agent)) {
      agent.wait -= dt;
      if (agent.wait <= 0) {
        var nodes = run.city.walkNodes;
        for (var k = 0; k < 3; k++) {
          var target = nodes[Math.floor(R() * nodes.length)];
          if (target && setGoal(agent, target.x, target.y)) break;
        }
        agent.wait = 0.4 + R() * 2.6;
      }
    } else {
      moveAlong(agent, dt, agent.speed);
    }
    trackMotion(agent, dt);
  }

  function respawnPedestrian(agent, run) {
    var city = run.city;
    var nodes = city.walkNodes;
    for (var i = 0; i < 40; i++) {
      var n = nodes[Math.floor(R() * nodes.length)];
      var dx = n.x - run.player.x, dy = n.y - run.player.y;
      if (dx * dx + dy * dy < 100) continue;
      agent.x = n.x; agent.y = n.y;
      break;
    }
    agent.px = agent.x; agent.py = agent.y;
    agent.state = 'patrol';
    agent.path = null;
    agent.goal = null;
    agent.loot = rollPedLoot();
    agent.wait = 0;
    agent.pathIndex = 0;
    agent.suspicion = 0;
  }

  function rollPedLoot() {
    var out = [];
    if (R() < 0.55) out.push('wallet');
    if (R() < 0.5) out.push('phone');
    if (R() < 0.22) out.push('watch');
    return out;
  }

  /* ---------------- жилец и продавец ---------------- */

  function updateResident(agent, run, dt) {
    var p = run.player;

    if (agent.state === 'chase') {
      chaseStep(agent, run, dt, TG.NPC.resident * 1.35);
      var dd = Math.hypot(p.x - agent.x, p.y - agent.y);
      if (dd < 1.2 && !agent.shouted) {
        agent.shouted = true;
        if (TG.game && TG.game.onResidentAlarm) TG.game.onResidentAlarm(run, agent);
      }
      agent.chaseTimer += dt;
      /* крикнул и убежал прятаться — гоняться за вором жильцы не станут вечно */
      if (agent.chaseTimer > 4) {
        agent.state = 'afraid';
        agent.afraidTime = 6;
        agent.path = null;
      }
      if (agent.lostTimer > 4) {
        agent.state = 'afraid';
        agent.afraidTime = 5;
        agent.path = null;
      }
      return;
    }

    var seen = perception(agent, run);
    var vis = playerVisibility(run);
    if (seen.visible && agent.state === 'afraid') {
      agent.state = 'chase';
      agent.chaseTimer = 0;
      agent.shouted = true;
      if (TG.game && TG.game.onResidentAlarm) TG.game.onResidentAlarm(run, agent);
    }
    if (seen.visible) {
      agent.lostTimer = 0;
      agent.lastSeen = { x: p.x, y: p.y };
      agent.suspicion = Math.min(1, agent.suspicion + gainSuspicion(dt, seen.dist, 1.1, vis));
    } else {
      agent.lostTimer += dt;
      agent.suspicion = Math.max(0, agent.suspicion - S.decay * dt);
    }

    if (agent.suspicion >= 0.8 && !agent.called) {
      agent.called = true;
      if (TG.game && TG.game.onResidentAlarm) TG.game.onResidentAlarm(run, agent);
      agent.state = 'afraid';
      agent.afraidTime = 5;
      agent.path = null;
      return;
    }
    if (agent.suspicion >= 1) { agent.state = 'chase'; agent.chaseTimer = 0; return; }

    /* Крикнул и убегает: раньше это состояние просто проваливалось в патруль. */
    if (agent.state === 'afraid') {
      agent.afraidTime -= dt;
      if (agent.afraidTime <= 0) {
        agent.state = 'patrol';
        agent.suspicion = 0.25;
        agent.called = false;
        agent.shouted = false;
        agent.path = null;
      } else if (pathDone(agent)) {
        var away = randomNear(agent.grid, agent.x, agent.y, 2, 5);
        if (away) setGoal(agent, away.x, away.y);
      } else {
        moveAlong(agent, dt, TG.NPC.flee * 0.5);
      }
      trackMotion(agent, dt);
      return;
    }

    if (agent.state === 'investigate') {
      agent.investigateRest -= dt;
      if (!pathDone(agent)) moveAlong(agent, dt, TG.NPC.resident);
      else agent.state = 'patrol';
      return;
    }

    /* рутина: сидят на диване, лежат в постели */
    if (agent.state === 'sit' || agent.state === 'sleep') {
      agent.restUntil -= dt;
      if (agent.restUntil <= 0) {
        agent.state = 'patrol';
        agent.path = null;
        agent.wait = R() * 1.5;
      }
      return;
    }
    if (agent.state === 'goRest') {
      if (pathDone(agent)) {
        var want = agent.anchor.kind === 'bed' ? 'sleep' : 'sit';
        agent.state = want;
        agent.restUntil = want === 'sleep'
          ? rnd(TG.ROUTINE.sleepTime[0], TG.ROUTINE.sleepTime[1])
          : rnd(TG.ROUTINE.sitTime[0], TG.ROUTINE.sitTime[1]);
        agent.x = agent.anchor.x;
        agent.y = agent.anchor.y;
        agent.path = null;
      } else {
        moveAlong(agent, dt, TG.NPC.resident * 0.7);
      }
      trackMotion(agent, dt);
      return;
    }

    if (pathDone(agent)) {
      agent.wait -= dt;
      if (agent.wait <= 0) {
        /* решаем, чем заняться: пройтись, присесть или лечь */
        var chance = R();
        if (agent.anchor && chance < TG.ROUTINE.sitChance) {
          agent.state = 'goRest';
          if (!setGoal(agent, agent.anchor.x, agent.anchor.y)) agent.state = 'patrol';
          agent.wait = 1;
          return;
        }
        var room = agent.home;
        var t = room ? randomNear(agent.grid, room.x + room.w / 2, room.y + room.h / 2, 0.5,
          Math.max(1.2, Math.min(room.w, room.h) / 2))
          : randomNear(agent.grid, agent.x, agent.y, 1, 4);
        if (t) setGoal(agent, t.x, t.y);
        agent.wait = 2 + R() * 3.5;
      }
    } else {
      moveAlong(agent, dt, TG.NPC.resident * 0.75);
    }
    trackMotion(agent, dt);
  }

  /* ---------------- создание ---------------- */

  function make(type, x, y, scene, extra) {
    var a = {
      type: type,
      x: x, y: y, px: x, py: y,
      dir: { x: 0, y: 1 },
      state: 'patrol',
      suspicion: 0,
      path: null,
      pathIndex: 0,
      goal: null,
      wait: R() * 1.8,
      scene: scene,
      speed: 1.3 + R() * 0.5,
      lostTimer: 0,
      searchRest: 0,
      investigateRest: 0,
      repath: 0,
      stuckTime: 0,
      lastSeen: null,
      home: null,
      buildingId: null,
      loot: null,
      callTimer: 0,
      down: false,
      level: 0,
      grid: scene.grid,
      anchor: null,
      restUntil: 0
    };
    if (extra) for (var k in extra) if (extra[k] !== undefined) a[k] = extra[k];
    if (!a.grid) a.grid = scene.grid;
    return a;
  }

  function spawnStreet(run, city, count) {
    var scene = run.street;
    var sp = city.spawn;
    var nodes = city.walkNodes;
    for (var i = 0; i < count; i++) {
      var pos = null;
      for (var t = 0; t < 200 && !pos; t++) {
        var n = nodes[Math.floor(R() * nodes.length)];
        var dx = n.x - sp.x, dy = n.y - sp.y;
        if (dx * dx + dy * dy < 49) continue;
        pos = n;
      }
      if (!pos) continue;
      var a = make('pedestrian', pos.x, pos.y, scene, { grid: city.grid });
      a.loot = rollPedLoot();
      scene.npcs.push(a);
    }
  }

  function spawnCops(run, city, count) {
    var scene = run.street;
    var sp = city.spawn;
    var nodes = city.walkNodes;
    for (var i = 0; i < count; i++) {
      var pos = null;
      for (var t = 0; t < 300 && !pos; t++) {
        var n = nodes[Math.floor(R() * nodes.length)];
        var dx = n.x - sp.x, dy = n.y - sp.y;
        if (dx * dx + dy * dy < 400) continue;
        pos = n;
      }
      if (!pos) pos = nodes[Math.floor(R() * nodes.length)];
      var a = make('cop', pos.x, pos.y, scene, {});
      a.beat = [nodes[Math.floor(R() * nodes.length)], nodes[Math.floor(R() * nodes.length)],
        nodes[Math.floor(R() * nodes.length)]];
      a.beatIndex = 0;
      scene.npcs.push(a);
    }
  }

  /* Вызов: коп появляется в 18–34 тайлах от места и идёт туда. */
  function spawnDispatch(run, target, kind) {
    var nodes = run.city.walkNodes;
    var best = null, bestD = -1;
    for (var i = 0; i < 120; i++) {
      var n = nodes[Math.floor(R() * nodes.length)];
      if (!n) continue;
      var d = Math.abs(n.x - target.x) + Math.abs(n.y - target.y);
      if (d < 18 || d > 34) continue;
      if (d > bestD) { bestD = d; best = n; }
    }
    if (!best) {
      for (var j = 0; j < 60; j++) {
        var m = nodes[Math.floor(R() * nodes.length)];
        if (!m) continue;
        var dd = Math.abs(m.x - target.x) + Math.abs(m.y - target.y);
        if (dd > 14) { best = m; break; }
      }
    }
    if (!best) return null;
    var a = make('cop', best.x, best.y, run.street, {});
    a.state = 'search';
    a.searchRest = S.searchTime * 1.8;
    a.lastSeen = { x: target.x, y: target.y };
    a.pendingBuilding = kind && kind.buildingId ? kind.buildingId : null;
    a.dispatched = true;
    var beat = nodes[Math.floor(R() * nodes.length)];
    a.beat = [beat];
    setGoal(a, target.x, target.y);
    run.street.npcs.push(a);
    return a;
  }

  function find(scene, x, y, range) {
    var r2 = range * range;
    var out = [];
    for (var i = 0; i < scene.npcs.length; i++) {
      var a = scene.npcs[i];
      var dx = a.x - x, dy = a.y - y;
      if (dx * dx + dy * dy <= r2) out.push(a);
    }
    return out;
  }

  /* ВАЖНО: не перезаписываем TG.NPC целиком — там константы из balance.js. */
  var NPC = TG.NPC;
  NPC.make = make;
  NPC.setGoal = setGoal;
  NPC.moveAlong = moveAlong;
  NPC.pathDone = pathDone;
  NPC.perception = perception;
  NPC.playerVisibility = playerVisibility;
  NPC.spawnStreet = spawnStreet;
  NPC.spawnCops = spawnCops;
  NPC.spawnDispatch = spawnDispatch;
  NPC.rollPedLoot = rollPedLoot;
  NPC.updatePedestrian = updatePedestrian;
  NPC.updateResident = updateResident;
  NPC.updateCop = updateCop;
  NPC.find = find;
  NPC.randomNear = randomNear;
  NPC.notifyNoise = notifyNoise;

})(typeof globalThis !== 'undefined' ? globalThis : this);