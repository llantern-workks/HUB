/* КВОТА — HUD, подсказки, тосты, миникарта. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var el = {};
  var progressEl = null;
  var progressFill = null;
  var toastTimer = [];

  function $(id) { return document.getElementById(id); }

  function init() {
    el.hud = $('hud');
    el.quotaText = $('quotaText');
    el.quotaFill = $('quotaFill');
    el.quotaBank = $('quotaBank');
    el.carryText = $('carryText');
    el.carryFill = $('carryFill');
    el.stamText = $('stamText');
    el.stamFill = $('stamFill');
    el.clock = $('clock');
    el.stars = $('stars');
    el.where = $('where');
    el.prompt = $('prompt');
    el.toasts = $('toasts');
    el.minimapWrap = $('minimapWrap');
    el.minimap = $('minimap');
    el.debug = $('debug');
    el.codeNote = $('codeNote');
    el.codeValue = $('codeValue');

    progressEl = document.createElement('div');
    progressEl.className = 'progress hidden';
    progressFill = document.createElement('i');
    progressEl.appendChild(progressFill);
    el.hud.appendChild(progressEl);
  }

  function show(v) { el.hud.classList.toggle('hidden', !v); }

  function toast(text, kind) {
    if (!el.toasts) return;
    var d = document.createElement('div');
    d.className = 'toast ' + (kind || '');
    d.textContent = text;
    el.toasts.appendChild(d);
    var t = setTimeout(function () {
      d.classList.add('fade');
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 600);
    }, 2800);
    toastTimer.push(t);
  }

  function clockText(run) {
    var elapsed = run.timeMax - run.time;
    var mins = 23 * 60 + (elapsed / run.timeMax) * 360;
    var hh = Math.floor(mins / 60) % 24;
    var mm = Math.floor(mins % 60);
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function starString(n) {
    var s = '';
    for (var i = 0; i < 5; i++) s += i < n ? '★' : '☆';
    return s;
  }

  function update(run, app) {
    var p = run.player;
    var haul = Math.max(0, run.banked - (run.startStash || 0));
    var total = haul + p.carryValue;

    el.quotaText.textContent = total + ' / ' + run.quota;
    var qp = Math.min(1, total / run.quota);
    el.quotaFill.style.width = (qp * 100) + '%';
    el.quotaBank.style.width = (Math.min(1, haul / run.quota) * 100) + '%';

    el.carryText.textContent = p.carryValue + ' · ' + p.carryWeight.toFixed(1) + '/' + run.derived.capacity;
    el.carryFill.style.width = Math.min(100, (p.carryWeight / run.derived.capacity) * 100) + '%';
    el.carryFill.classList.toggle('danger', p.carryWeight / run.derived.capacity > 0.92);

    el.stamFill.style.width = (p.stamina / TG.PLAYER.stamina * 100) + '%';
    el.stamText.textContent = Math.round(p.stamina);

    el.clock.textContent = clockText(run);
    el.clock.classList.toggle('late', run.time < 60);

    var st = TG.Heat.stars(run.heat.value);
    el.stars.textContent = starString(st);
    el.stars.classList.toggle('calm', st === 0);

    var where = 'Улица';
    if (run.scene.isIndoor()) {
      var inter = run.scene.meta.interior;
      var floors = inter && inter.levels ? inter.levels.length : 1;
      var floor = inter ? inter.current + 1 : 1;
      where = run.scene.meta.name + ' · ' + TG.buildingTitle(run.scene.meta.building) +
        ' · ' + floor + '-й этаж' + (floors > 1 ? ' из ' + floors : '');
    } else {
      where = 'Улица · ' + (run.heat.value > 40 ? 'розыск' : 'спокойно');
    }
    el.where.textContent = where;

    /* табличка с кодом сейфа: держим перед глазами, вводить всё равно вручную */
    var knownCode = run.scene.isIndoor() && TG.Crime && TG.Crime.knownCode
      ? TG.Crime.knownCode(run) : null;
    if (el.codeNote) {
      if (knownCode) {
        el.codeNote.classList.remove('hidden');
        if (el.codeValue) el.codeValue.textContent = knownCode;
      } else {
        el.codeNote.classList.add('hidden');
      }
    }

    /* подсказка */
    var text = run.promptText;
    if (run.action) {
      text = run.action.label || '…';
    }
    if (text) {
      el.prompt.classList.remove('hidden');
      el.prompt.innerHTML = text.indexOf('<') === 0 ? text : '<b>E</b> — ' + text;
    } else {
      el.prompt.classList.add('hidden');
    }

    if (run.action && run.action.duration > 0) {
      progressEl.classList.remove('hidden');
      progressFill.style.width = Math.min(100, (run.action.elapsed / run.action.duration) * 100) + '%';
    } else {
      progressEl.classList.add('hidden');
    }

    if (app.minimapOpen) {
      el.minimapWrap.classList.remove('hidden');
      var now = performance.now();
      if (!drawMinimap.last || now - drawMinimap.last > 220) {
        drawMinimap.last = now;
        drawMinimap(run);
      }
    } else {
      el.minimapWrap.classList.add('hidden');
    }

    if (app.debug) {
      el.debug.classList.remove('hidden');
      el.debug.textContent =
        'seed ' + run.seed + '  tier ' + run.tier + '  scene ' + run.scene.kind + '\n' +
        'fps ' + Math.round(app.fps) + '  npcs ' + run.scene.npcs.length + '  streetNPC ' + run.street.npcs.length + '\n' +
        'pos ' + run.player.x.toFixed(1) + ',' + run.player.y.toFixed(1) + '  heat ' + Math.round(run.heat.value) + '\n' +
        'buildings ' + run.city.buildings.length + '  loot ' + run.city.totalLoot;
    } else {
      el.debug.classList.add('hidden');
    }
  }

  function drawMinimap(run) {
    var cv = el.minimap;
    var ctx = cv.getContext('2d');
    var g = run.scene.grid;
    var W = cv.width, H = cv.height;
    var sc = Math.min(W / g.w, H / g.h);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, W, H);

    var ox = (W - g.w * sc) / 2;
    var oy = (H - g.h * sc) / 2;

    for (var y = 0; y < g.h; y++) {
      for (var x = 0; x < g.w; x++) {
        var t = g.get(x, y);
        if (t === TG.T.VOID) continue;
        var c = null;
        if (t === TG.T.ROAD) c = '#1b1e24';
        else if (t === TG.T.SIDEWALK) c = '#2c313a';
        else if (t === TG.T.WALL) c = '#4a525f';
        else if (t === TG.T.FLOOR) c = '#33363d';
        else if (t === TG.T.WINDOW) c = '#6f88a8';
        else if (t === TG.T.DOOR) c = '#8a6236';
        else if (t === TG.T.GRASS) c = '#1f2a20';
        if (c) { ctx.fillStyle = c; ctx.fillRect(ox + x * sc, oy + y * sc, Math.ceil(sc), Math.ceil(sc)); }
      }
    }

    /* лестница — отдельным знаком */
    var interMini = run.scene.meta && run.scene.meta.interior;
    if (interMini && interMini.stairs) {
      ctx.fillStyle = '#e8a33d';
      ctx.fillRect(ox + interMini.stairs.x * sc, oy + interMini.stairs.y * sc,
        Math.ceil(sc), Math.ceil(sc));
    }

    /* метки */
    if (!run.scene.isIndoor()) {
      var list = run.city.buildings;
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        ctx.fillStyle = b.isShelter ? '#e8a33d' : (b.type === 'shop' && run.derived.informant ? '#5a86c8' : 'rgba(0,0,0,0)');
        if (b.isShelter || (b.type === 'shop' && run.derived.informant)) {
          ctx.fillRect(ox + b.x * sc, oy + b.y * sc, b.w * sc, b.h * sc);
        }
      }
    }

    /* копы */
    for (var k = 0; k < run.scene.npcs.length; k++) {
      var a = run.scene.npcs[k];
      if (a.type !== 'cop' || a.down) continue;
      ctx.fillStyle = a.state === 'chase' ? '#ff6a5a' : '#6f9fe0';
      ctx.fillRect(ox + a.x * sc - 1, oy + a.y * sc - 1, 3, 3);
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ox + run.player.x * sc, oy + run.player.y * sc, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  TG.HUD = {
    init: init,
    show: show,
    update: update,
    toast: toast,
    clockText: clockText
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);