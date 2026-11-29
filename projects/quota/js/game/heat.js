/* КВОТА — розыск: рост, спад, звёзды, вызовы полиции. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var H = TG.HEAT;

  function add(run, amount, what) {
    if (amount <= 0) return;
    run.heat.value = Math.min(H.max, run.heat.value + amount);
    run.heat.delay = H.decayDelay;
    run.lastCrime = { x: run.player.x, y: run.player.y };
    run.crimeTime = run.clock || 0;
    if (run.heat.value >= H.max) run.heat.active = true;
  }

  function delta(run, amount) {
    run.heat.value = Math.max(0, Math.min(H.max, run.heat.value + amount));
  }

  function stars(value) {
    var n = 0;
    for (var i = 0; i < H.stars.length; i++) if (value >= H.stars[i]) n = i + 1;
    return n;
  }

  function update(run, dt) {
    var h = run.heat;
    if (h.delay > 0) h.delay -= dt;
    else if (h.value > 0) {
      h.value = Math.max(0, h.value - H.decay * dt);
      h.calm += dt;
    }
    if (h.value >= H.max) h.active = true;
    if (h.active && h.value < H.max * 0.35) h.active = false;
    var s = stars(h.value);
    if (s !== h.star) {
      h.star = s;
      if (TG.game) TG.game.onStars(run, s);
    }
    if (h.calm > 20 && h.value === 0) h.calm = 0;
  }

  function witnesses(run, x, y, radius) {
    var found = TG.NPC.find(run.scene, x, y, radius || TG.CRIME.witnessRange);
    return found.filter(function (a) {
      return a.type === 'pedestrian' || a.type === 'resident' || a.type === 'cop';
    });
  }

  TG.Heat = {
    add: add,
    delta: delta,
    stars: stars,
    update: update,
    witnesses: witnesses
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);