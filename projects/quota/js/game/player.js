/* КВОТА — игрок: движение, выносливость, вес, шаги. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var P = TG.PLAYER;

  function speed(run) {
    var p = run.player;
    var base = p.crouch ? P.crouch : (p.sprinting ? P.sprint : run.derived.walkSpeed);
    var w = p.carryWeight || 0;
    var mul = Math.max(P.weightFloor, 1 - P.weightPenalty * w);
    if (run.smoke && run.smoke.t > 0) mul *= 0.9;
    return base * mul;
  }

  function addCarry(run, item) {
    var p = run.player;
    if ((p.carryWeight || 0) + item.weight > run.derived.capacity + 0.001) return false;
    p.carry.push(item);
    p.carryWeight += item.weight;
    p.carryValue += item.value;
    return true;
  }

  function emptyCarry(run) {
    var p = run.player;
    var out = p.carry;
    p.carry = [];
    p.carryWeight = 0;
    p.carryValue = 0;
    return out;
  }

  function move(run, dx, dy) {
    var p = run.player;
    var g = run.scene.grid;
    var r = p.r;
    var nx = p.x + dx;
    if (!g.circleBlocked(nx, p.y, r)) p.x = nx;
    var ny = p.y + dy;
    if (!g.circleBlocked(p.x, ny, r)) p.y = ny;
  }

  function emitStep(run) {
    var p = run.player;
    var radius = p.crouch ? TG.NOISE.crouch : (p.sprinting ? TG.NOISE.sprint : TG.NOISE.walk);
    TG.noise(run, { x: p.x, y: p.y, radius: radius, scene: run.scene, quiet: p.crouch });
  }

  function update(run, dt) {
    var p = run.player;
    var input = TG.app.input;
    var g = run.scene.grid;

    /* Присед теперь ПЕРЕКЛЮЧАЕТСЯ по нажатию, а не удерживается.
       Ctrl слева/справа или C — нажал → присел, нажал ещё раз → встал.
       Ставим до early-return по run.action, чтобы можно было
       переключить присед даже во время лута/взлома. */
    if (input.wasPressed('ControlLeft') ||
        input.wasPressed('ControlRight') ||
        input.wasPressed('KeyC')) {
      p.crouch = !p.crouch;
    }

    if (run.action) {
      /* пока идёт действие, игрок стоит */
      p.sprinting = false;
      p.stepTimer = (p.stepTimer || 0) + dt;
      updateStamina(run, dt, false);
      updateFacing(run);
      return;
    }

    var ax = input.axis();
    var moving = ax.x !== 0 || ax.y !== 0;

    var wantSprint = (input.isDown('ShiftLeft') || input.isDown('ShiftRight')) && moving && !p.crouch;
    if (p.staminaLock > 0) wantSprint = false;
    p.sprinting = wantSprint && p.stamina > 0.5;

    updateStamina(run, dt, p.sprinting);

    if (moving) {
      var sp = speed(run) * dt;
      move(run, ax.x * sp, ax.y * sp);
      p.walkPhase = (p.walkPhase || 0) + dt * (p.sprinting ? 14 : p.crouch ? 5 : 9);

      p.stepTimer = (p.stepTimer || 0) + dt;
      var interval = p.crouch ? 0.75 : (p.sprinting ? 0.3 : 0.46);
      if (p.stepTimer >= interval) {
        p.stepTimer = 0;
        emitStep(run);
        if (TG.audio) TG.audio.step(run.scene.isIndoor(), p.crouch);
      }
    } else {
      p.stepTimer = 0;
    }

    updateFacing(run);
  }

  function updateStamina(run, dt, sprinting) {
    var p = run.player;
    if (sprinting) {
      p.stamina = Math.max(0, p.stamina - P.sprintDrain * dt);
      p.staminaIdle = 0;
      if (p.stamina <= 0) p.staminaLock = 1.2;
    } else {
      if (p.staminaLock > 0) p.staminaLock = Math.max(0, p.staminaLock - dt);
      p.staminaIdle += dt;
      if (p.staminaIdle > P.staminaDelay) {
        p.stamina = Math.min(P.stamina, p.stamina + P.staminaRegen * dt);
      }
    }
  }

  function updateFacing(run) {
    var cam = TG.app.camera;
    if (!cam) return;
    var p = run.player;
    var m = cam.screenToWorld(TG.app.input.mouse.x, TG.app.input.mouse.y);
    var dx = m.x - p.x, dy = m.y - p.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len > 0.05) p.facing = { x: dx / len, y: dy / len };
  }

  TG.Player = {
    update: update,
    speed: speed,
    addCarry: addCarry,
    emptyCarry: emptyCarry,
    emitStep: emitStep
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);