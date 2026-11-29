/* КВОТА — генерация района: дороги, кварталы, дома, фонари, убежище. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});
  var T = TG.T;

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }

  function makeBuilding(rng, id, x, y, w, h, side, type) {
    var door = { x: 0, y: 0 };
    if (side === 'N') { door.x = x + rng.int(2, w - 3); door.y = y; }
    else if (side === 'S') { door.x = x + rng.int(2, w - 3); door.y = y + h - 1; }
    else if (side === 'W') { door.x = x; door.y = y + rng.int(2, h - 3); }
    else { door.x = x + w - 1; door.y = y + rng.int(2, h - 3); }

    var out = { x: door.x, y: door.y };
    if (side === 'N') out.y -= 1;
    else if (side === 'S') out.y += 1;
    else if (side === 'W') out.x -= 1;
    else out.x += 1;

    var windows = [];
    var winCount = rng.int(1, 2);
    for (var i = 0; i < winCount; i++) {
      var t = rng.int(1, (side === 'N' || side === 'S') ? w - 2 : h - 2);
      var wx, wy;
      if (side === 'N') { wx = x + t; wy = y; }
      else if (side === 'S') { wx = x + t; wy = y + h - 1; }
      else if (side === 'W') { wx = x; wy = y + t; }
      else { wx = x + w - 1; wy = y + t; }
      if (wx === door.x && wy === door.y) continue;
      windows.push({ x: wx, y: wy });
    }

    return {
      id: id,
      x: x, y: y, w: w, h: h,
      side: side,
      door: door,
      out: out,
      windows: windows,
      type: type,
      isShelter: false,
      interior: null,
      loot: [],
      value: 0
    };
  }

  function placeSolid(grid, b, rng) {
    grid.fillRect(b.x, b.y, b.w, b.h, T.WALL);
    grid.set(b.door.x, b.door.y, T.DOOR);
    for (var i = 0; i < b.windows.length; i++) {
      var w = b.windows[i];
      grid.set(w.x, w.y, T.WINDOW);
    }
  }

  function lootKindsFor(type, rng, mul, tier) {
    var K = TG.LOOT.kinds;
    var out = [];
    function val(kind, jitter) {
      var base = K[kind].base;
      return Math.round(rng.range(base[0], base[1]) * mul * (jitter || rng.range(0.9, 1.25)));
    }
    function add(kind, opts) {
      var k = K[kind];
      var item = {
        kind: kind,
        name: k.name,
        value: val(kind),
        weight: k.weight,
        locked: false,
        needsCode: false,
        opened: false
      };
      if (opts) for (var o in opts) item[o] = opts[o];
      out.push(item);
    }

    if (type === 'shop') {
      add('register', { locked: true });
      var n = rng.int(1, 2);
      for (var i = 0; i < n; i++) add('goods');
    } else if (type === 'house') {
      add('silver');
      add('cash');
      if (rng.chance(0.45)) add('safe', { locked: true, needsCode: true });
      else if (rng.chance(0.4)) add('jewel');
      if (rng.chance(0.2)) add('art');
    } else {
      add('cash');
      add(rng.chance(0.5) ? 'tv' : 'art');
      if (rng.chance(0.3)) add('jewel');
      if (rng.chance(0.2)) add('phone');
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Основная генерация                                                  */
  /* ------------------------------------------------------------------ */

  TG.genCity = function (seed, tier) {
    var cfg = TG.night(tier);
    var rng = new TG.RNG(seed);
    var N = TG.CITY.size;
    var R = TG.CITY.road;
    var B = TG.CITY.block;
    var SW = TG.CITY.sidewalk;
    var grid = new TG.Grid(N, N, T.VOID);

    var bandStarts = [0, 33, 66, 99];
    var blockStarts = [6, 39, 72];

    /* дороги */
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var road = false;
        for (var i = 0; i < bandStarts.length; i++) {
          var s = bandStarts[i];
          if ((x >= s && x < s + R) || (y >= s && y < s + R)) { road = true; break; }
        }
        if (road) grid.set(x, y, T.ROAD);
      }
    }

    /* кварталы */
    var blocks = [];
    for (var bj = 0; bj < 3; bj++) {
      for (var bi = 0; bi < 3; bi++) {
        var bx = blockStarts[bi], by = blockStarts[bj];
        for (var dy = 0; dy < B; dy++) {
          for (var dx = 0; dx < B; dx++) {
            var ed = Math.min(dx, dy, B - 1 - dx, B - 1 - dy);
            var t = ed < SW ? T.SIDEWALK : T.GRASS;
            grid.set(bx + dx, by + dy, t);
          }
        }
        blocks.push({ bi: bi, bj: bj, x: bx, y: by });
      }
    }

    /* дома */
    var buildings = [];
    var rects = [];
    var idCounter = 1;

    blocks.forEach(function (blk) {
      var ix = blk.x + SW, iy = blk.y + SW;
      var IW = B - SW * 2, IH = B - SW * 2;
      var centerDist = Math.max(Math.abs(blk.bi - 1), Math.abs(blk.bj - 1));
      var shopChance = 0.55 - 0.16 * centerDist;

      function pickType() {
        return rng.weighted([
          ['shop', shopChance],
          ['apartment', 0.55],
          ['house', 0.75]
        ]);
      }

      function addBuilding(x, y, w, h, side) {
        var r = { x: x, y: y, w: w, h: h };
        if (w < 6 || h < 6) return;
        for (var i = 0; i < rects.length; i++) {
          if (rectsOverlap(r, rects[i])) return;
        }
        rects.push(r);
        var b = makeBuilding(rng, idCounter++, x, y, w, h, side, pickType());
        b.seed = TG.hash2(b.id, 17, seed >>> 0);
        b.floors = b.type === 'house'
          ? (tier >= 3 ? rng.int(2, 3) : tier >= 2 ? rng.int(1, 2) : (rng.chance(0.25) ? 2 : 1))
          : b.type === 'apartment'
            ? (tier >= 2 ? rng.int(2, 3) : (rng.chance(0.5) ? 2 : 1))
            : (tier >= 3 && rng.chance(0.35) ? 2 : 1);
        placeSolid(grid, b, rng);
        buildings.push(b);
      }

      /* север и юг: одна-две постройки на сторону */
      function placeRows(side) {
        var w1 = rng.int(7, 12);
        var w2 = 0;
        var gap = 1;
        if (IW - w1 - gap >= 7 && rng.chance(0.55)) w2 = IW - w1 - gap;
        var parts = w2 ? [w1, w2] : [w1];
        var cursor = ix + rng.int(0, Math.max(0, IW - (w1 + w2 + (w2 ? gap : 0))));
        parts.forEach(function (pw) {
          var hh = rng.int(6, 7);
          var yy = side === 'N' ? iy : iy + IH - hh;
          addBuilding(cursor, yy, Math.min(pw, IW - (cursor - ix)), hh, side);
          cursor += pw + gap;
        });
      }

      placeRows('N');
      placeRows('S');

      /* запад и восток: по одной колонне между рядами */
      ['W', 'E'].forEach(function (side) {
        var ww = rng.int(6, 8);
        var hh = rng.int(7, IH - 14);
        if (hh < 6) hh = 6;
        var yy = iy + rng.int(7, Math.max(7, IH - hh - 7));
        var xx = side === 'W' ? ix : ix + IW - ww;
        addBuilding(xx, yy, ww, hh, side);
      });
    });

    /* типы: гарантируем магазины */
    var sheltersCandidates = buildings.filter(function (b) { return b.type !== 'shop'; });
    if (!sheltersCandidates.length) sheltersCandidates = buildings;

    /* убежище — дом ближе к центру */
    var shelter = sheltersCandidates[0];
    var bestD = Infinity;
    sheltersCandidates.forEach(function (b) {
      var d = Math.abs(b.x + b.w / 2 - TG.CITY.center) + Math.abs(b.y + b.h / 2 - TG.CITY.center);
      if (d < bestD) { bestD = d; shelter = b; }
    });
    shelter.isShelter = true;
    shelter.type = shelter.type === 'shop' ? 'apartment' : shelter.type;

    /* магазины рядом с убежищем: считаем по центрам кварталов, а не по фасадам */
    function blockCenter(x, y) {
      var bx = Math.floor(x / TG.CITY.block) % 3;
      var by = Math.floor(y / TG.CITY.block) % 3;
      return { x: bx * TG.CITY.block + TG.CITY.block / 2, y: by * TG.CITY.block + TG.CITY.block / 2 };
    }
    var shelterBC = blockCenter(shelter.x + shelter.w / 2, shelter.y + shelter.h / 2);
    var NEAR_SHOPS = Math.ceil(TG.CITY.block * 2.6);

    function distToShelter(b) {
      var bc = blockCenter(b.x + b.w / 2, b.y + b.h / 2);
      var dx = bc.x - shelterBC.x;
      var dy = bc.y - shelterBC.y;
      return Math.sqrt(dx * dx + dy * dy);
    }

    var shops = buildings.filter(function (b) { return b.type === 'shop'; });
    var need = cfg.shops;
    var nearCount = shops.filter(function (b) { return distToShelter(b) <= NEAR_SHOPS; }).length;
    if (nearCount < need) {
      var pool = buildings
        .filter(function (b) { return !b.isShelter && b.type !== 'shop'; })
        .sort(function (a, b) { return distToShelter(a) - distToShelter(b); });
      for (var pi = 0; pi < pool.length && nearCount < need; pi++) {
        pool[pi].type = 'shop';
        nearCount++;
      }
      shops = buildings.filter(function (b) { return b.type === 'shop'; });
    }

    /* добыча */
    var mul = cfg.lootMul;
    var totalLoot = 0;
    buildings.forEach(function (b) {
      b.loot = lootKindsFor(b.type, rng.fork(b.id), mul, tier);
      b.value = b.loot.reduce(function (s, it) { return s + it.value; }, 0);
      totalLoot += b.value;
    });

    /* часть дверей заперта — выбираешь: отмычка или окно */
    buildings.forEach(function (b) {
      if (b.isShelter) { b.locked = false; return; }
      var p = b.type === 'shop' ? 0.82 : b.type === 'house' ? 0.55 : 0.62;
      b.locked = rng.fork(b.id + 501).chance(p);
    });

    /* фонари */
    var lamps = [];
    blocks.forEach(function (blk) {
      var pts = [
        [blk.x + 1, blk.y + 1], [blk.x + B - 2, blk.y + 1],
        [blk.x + 1, blk.y + B - 2], [blk.x + B - 2, blk.y + B - 2],
        [blk.x + (B >> 1), blk.y + 1], [blk.x + (B >> 1), blk.y + B - 2],
        [blk.x + 1, blk.y + (B >> 1)], [blk.x + B - 2, blk.y + (B >> 1)]
      ];
      for (var i = 0; i < pts.length; i++) {
        var lx = pts[i][0], ly = pts[i][1];
        if (grid.isWalkable(lx, ly)) lamps.push({ x: lx + 0.5, y: ly + 0.5, r: TG.LIGHT.streetLampRadius });
      }
    });

    /* Проходимые точки тротуаров для навигации NPC */
    var walkNodes = [];
    for (var wy = 0; wy < N; wy++) {
      for (var wx = 0; wx < N; wx++) {
        if (grid.get(wx, wy) !== T.SIDEWALK) continue;
        if ((wx + wy) % 3 !== 0) continue;
        if (!grid.circleBlocked(wx + 0.5, wy + 0.5, 0.3)) walkNodes.push({ x: wx + 0.5, y: wy + 0.5 });
      }
    }

    var city = {
      seed: seed >>> 0,
      tier: tier,
      cfg: cfg,
      grid: grid,
      buildings: buildings,
      lamps: lamps,
      walkNodes: walkNodes,
      shelter: shelter,
      spawn: { x: shelter.out.x + 0.5, y: shelter.out.y + 0.5 },
      shops: shops,
      nearShops: nearCount,
      totalLoot: totalLoot
    };
    return city;
  };

  /* ------------------------------------------------------------------ */
  /* Проверки, на которых держатся гарантии                              */
  /* ------------------------------------------------------------------ */

  TG.validateCity = function (city) {
    var problems = [];
    var grid = city.grid;

    if (!grid.isWalkable(Math.floor(city.spawn.x), Math.floor(city.spawn.y))) {
      problems.push('точка старта не проходима');
    }

    /* связность: BFS от старта */
    var seen = new Uint8Array(grid.w * grid.h);
    var q = [[Math.floor(city.spawn.x), Math.floor(city.spawn.y)]];
    seen[q[0][1] * grid.w + q[0][0]] = 1;
    var head = 0;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < q.length) {
      var cx = q[head][0], cy = q[head][1];
      head++;
      for (var d = 0; d < 4; d++) {
        var nx = cx + dirs[d][0], ny = cy + dirs[d][1];
        if (!grid.inBounds(nx, ny)) continue;
        var ni = ny * grid.w + nx;
        if (seen[ni]) continue;
        if (!grid.isWalkable(nx, ny)) continue;
        seen[ni] = 1;
        q.push([nx, ny]);
      }
    }

    var unreachable = 0;
    city.buildings.forEach(function (b) {
      var oi = b.out.y * grid.w + b.out.x;
      if (!grid.isWalkable(b.out.x, b.out.y) || !seen[oi]) unreachable++;
    });
    if (unreachable) problems.push('недостижимых дверей: ' + unreachable);

    var nearShops = city.nearShops;
    if (nearShops < city.cfg.shops) problems.push('магазинов рядом с убежищем: ' + nearShops);

    if (city.totalLoot < city.cfg.quota * 3) {
      problems.push('добычи мало: ' + city.totalLoot + ' < ' + city.cfg.quota * 3);
    }

    city.buildings.forEach(function (b) {
      for (var y = b.y; y < b.y + b.h; y++) {
        for (var x = b.x; x < b.x + b.w; x++) {
          var t = grid.get(x, y);
          if (t === T.ROAD) problems.push('дом №' + b.id + ' на дороге');
        }
      }
    });

    return problems;
  };

  TG.genCityChecked = function (seed, tier, maxAttempts) {
    maxAttempts = maxAttempts || 8;
    var last = null;
    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      var s = (seed ^ TG.hash2(attempt, 991, 0x1b873593)) >>> 0;
      var city = TG.genCity(s, tier);
      var problems = TG.validateCity(city);
      if (!problems.length) return { city: city, attempt: attempt, problems: [] };
      last = { city: city, attempt: attempt, problems: problems };
    }
    return last;
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);