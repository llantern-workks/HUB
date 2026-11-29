/* КВОТА — сохранение между ночами. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var KEY = 'thief.save.v1';
  var VERSION = 1;

  function fresh() {
    var upgrades = {};
    TG.UPGRADES.forEach(function (u) { upgrades[u.id] = 0; });
    return {
      version: VERSION,
      stash: 0,
      upgrades: upgrades,
      stats: { nights: 0, wins: 0, catches: 0, bestHaul: 0, bestNight: 0, totalLoot: 0, crimes: 0 },
      tier: 1
    };
  }

  function storage() {
    try {
      var s = root.localStorage;
      if (!s) return null;
      var probe = '__tg_probe__';
      s.setItem(probe, '1');
      s.removeItem(probe);
      return s;
    } catch (e) {
      return null;
    }
  }

  function num(v, def) {
    var n = Number(v);
    return isFinite(n) ? n : def;
  }

  function sanitize(raw) {
    var def = fresh();
    if (!raw || typeof raw !== 'object') return { data: def, reset: true };
    var out = fresh();
    var ok = true;
    if (num(raw.version, 0) < 1) ok = false;
    out.stash = Math.max(0, Math.floor(num(raw.stash, 0)));
    if (raw.upgrades && typeof raw.upgrades === 'object') {
      TG.UPGRADES.forEach(function (u) {
        var lv = Math.floor(num(raw.upgrades[u.id], 0));
        out.upgrades[u.id] = Math.max(0, Math.min(u.max, lv));
      });
    } else ok = false;
    if (raw.stats && typeof raw.stats === 'object') {
      Object.keys(out.stats).forEach(function (k) {
        out.stats[k] = Math.max(0, num(raw.stats[k], 0));
      });
    }
    out.tier = Math.max(1, Math.min(3, Math.floor(num(raw.tier, 1))));
    if (raw.version !== VERSION) ok = false;
    return { data: out, reset: !ok };
  }

  var mem = null;

  function load() {
    var s = storage();
    if (!s) {
      return { data: mem ? mem : (mem = fresh()), persistent: false };
    }
    try {
      var txt = s.getItem(KEY);
      if (!txt) return { data: fresh(), persistent: true, fresh: true };
      var parsed = JSON.parse(txt);
      var res = sanitize(parsed);
      return { data: res.data, persistent: true, reset: res.reset };
    } catch (e) {
      return { data: fresh(), persistent: true, reset: true };
    }
  }

  function save(data) {
    var clean = sanitize(data).data;
    var s = storage();
    if (!s) { mem = clean; return false; }
    try {
      s.setItem(KEY, JSON.stringify(clean));
      return true;
    } catch (e) {
      mem = clean;
      return false;
    }
  }

  function clear() {
    var s = storage();
    if (s) { try { s.removeItem(KEY); } catch (e) {} }
    mem = fresh();
  }

  TG.save = {
    key: KEY,
    version: VERSION,
    fresh: fresh,
    load: load,
    save: save,
    clear: clear,
    sanitize: sanitize,
    _storage: storage
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);