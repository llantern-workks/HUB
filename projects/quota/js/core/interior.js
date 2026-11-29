/* КВОТА — интерьеры: этажи, комнаты, мебель, добыча, жильцы. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});
  var T = TG.T;

  var ROOM_ROLES = {
    shop: ['hall', 'hall', 'storage', 'office'],
    apartment: ['living', 'bedroom', 'kitchen'],
    house: ['living', 'bedroom', 'kitchen', 'study']
  };

  /* мебель: [ширина, высота, проходима ли] */
  var PROPS = {
    bed:      { w: 2, h: 3, solid: true },
    sofa:     { w: 3, h: 1, solid: true },
    table:    { w: 2, h: 1, solid: true },
    desk:     { w: 2, h: 1, solid: true },
    shelf:    { w: 1, h: 2, solid: true },
    wardrobe: { w: 1, h: 1, solid: true },
    counter:  { w: 3, h: 1, solid: true },
    tv:       { w: 2, h: 1, solid: true },
    plant:    { w: 1, h: 1, solid: true },
    rug:      { w: 3, h: 3, solid: false },
    boxes:    { w: 1, h: 1, solid: true }
  };

  function roomTiles(grid, room) {
    var out = [];
    for (var y = room.y; y < room.y + room.h; y++) {
      for (var x = room.x; x < room.x + room.w; x++) {
        if (grid.get(x, y) === T.FLOOR) out.push({ x: x, y: y });
      }
    }
    return out;
  }

  function freeRect(grid, x, y, w, h, reserved) {
    if (x < 1 || y < 1 || x + w > grid.w - 1 || y + h > grid.h - 1) return false;
    for (var j = y; j < y + h; j++) {
      for (var i = x; i < x + w; i++) {
        if (grid.get(i, j) !== T.FLOOR) return false;
        if (reserved && reserved.some(function (r) {
          return i >= r.x - 1 && i <= r.x + r.w && j >= r.y - 1 && j <= r.y + r.h;
        })) return false;
      }
    }
    return true;
  }

  function placeProp(grid, room, props, kind, rng, reserved) {
    var def = PROPS[kind];
    if (!def) return null;
    for (var attempt = 0; attempt < 22; attempt++) {
      var x = room.x + rng.int(0, Math.max(0, room.w - def.w));
      var y = room.y + rng.int(0, Math.max(0, room.h - def.h));
      if (!freeRect(grid, x, y, def.w, def.h, reserved)) continue;
      if (def.solid) {
        for (var j = y; j < y + def.h; j++) {
          for (var i = x; i < x + def.w; i++) grid.set(i, j, T.PROP);
        }
      }
      var p = { kind: kind, x: x, y: y, w: def.w, h: def.h, solid: def.solid };
      props.push(p);
      return p;
    }
    return null;
  }

  /* нарезка комнат: стена толщиной в тайл с проёмом */
  function partition(grid, x, y, w, h, depth, rng, rooms, doors) {
    var MIN = 3;
    var canV = w >= MIN * 2 + 3;
    var canH = h >= MIN * 2 + 3;
    if (depth <= 0 || (!canV && !canH)) {
      rooms.push({ x: x, y: y, w: w, h: h });
      return;
    }
    var vertical = canV && (!canH || rng.chance(0.5));
    if (vertical) {
      var cut = rng.int(MIN + 1, w - MIN - 2);
      var doorY = y + rng.int(0, h - 1);
      for (var yy = y; yy < y + h; yy++) grid.set(x + cut, yy, T.WALL);
      grid.set(x + cut, doorY, T.FLOOR);
      if (doors) doors.push({ x: x + cut, y: doorY });
      partition(grid, x, y, cut, h, depth - 1, rng, rooms, doors);
      partition(grid, x + cut + 1, y, w - cut - 1, h, depth - 1, rng, rooms, doors);
    } else {
      var cutH = rng.int(MIN + 1, h - MIN - 2);
      var doorX = x + rng.int(0, w - 1);
      for (var xx = x; xx < x + w; xx++) grid.set(xx, y + cutH, T.WALL);
      grid.set(doorX, y + cutH, T.FLOOR);
      if (doors) doors.push({ x: doorX, y: y + cutH });
      partition(grid, x, y, w, cutH, depth - 1, rng, rooms, doors);
      partition(grid, x, y + cutH + 1, w, h - cutH - 1, depth - 1, rng, rooms, doors);
    }
  }

  /* Набор мебели под роль комнаты */
  function furnitureFor(role, type) {
    if (type === 'shop') {
      if (role === 'hall') return [['counter', 1], ['shelf', 2], ['plant', 0.4]];
      if (role === 'storage') return [['boxes', 2], ['shelf', 1]];
      return [['desk', 1], ['shelf', 1]];
    }
    if (role === 'bedroom') return [['bed', 1], ['wardrobe', 1], ['rug', 0.6], ['shelf', 0.5]];
    if (role === 'living') return [['sofa', 1], ['tv', 0.9], ['table', 1], ['rug', 0.7], ['plant', 0.4]];
    if (role === 'kitchen') return [['counter', 1], ['table', 0.8], ['shelf', 0.5]];
    if (role === 'study') return [['desk', 1], ['shelf', 1], ['wardrobe', 0.5], ['plant', 0.3]];
    return [['table', 1], ['shelf', 0.6], ['plant', 0.5]];
  }

  function decorateRoom(grid, room, props, rng, type, role, reserved) {
    room.role = role;
    var plan = furnitureFor(role, type);
    plan.forEach(function (entry) {
      var kind = entry[0], chance = entry[1];
      if (rng.next() > chance) return;
      placeProp(grid, room, props, kind, rng, reserved);
    });
  }

  function roomCenterTiles(grid, room) {
    var t = roomTiles(grid, room);
    return t.length ? t : [];
  }

  /* ---------------- уровень ---------------- */

  function genLevel(building, tier, floor, floors, rng, stairPos, w, h) {
    var grid = new TG.Grid(w, h, T.WALL);
    grid.fillRect(1, 1, w - 2, h - 2, T.FLOOR);

    var door = null, inward = { x: 0, y: 0 };
    if (floor === 0) {
      /* Дверь дома живёт в координатах дома, а интерьер теперь крупнее:
         переносим её вдоль той же стены пропорционально. */
      var side = building.side;
      if (side === 'N' || side === 'S') {
        var tx0 = (building.door.x - building.x) / Math.max(1, building.w - 1);
        door = { x: Math.max(2, Math.min(w - 3, Math.round(tx0 * (w - 1)))), y: side === 'N' ? 0 : h - 1 };
        inward = { x: 0, y: side === 'N' ? 1 : -1 };
      } else {
        var ty0 = (building.door.y - building.y) / Math.max(1, building.h - 1);
        door = { x: side === 'W' ? 0 : w - 1, y: Math.max(2, Math.min(h - 3, Math.round(ty0 * (h - 1)))) };
        inward = { x: side === 'W' ? 1 : -1, y: 0 };
      }
      grid.set(door.x, door.y, T.DOOR);
      for (var step = 1; step <= 3; step++) {
        var tx = door.x + inward.x * step, ty = door.y + inward.y * step;
        if (!grid.inBounds(tx, ty)) break;
        grid.set(tx, ty, T.FLOOR);
      }
    }

    var rooms = [];
    var doors = [];

    /* окна: на первом этаже — фасадные, выше — по боковым стенам */
    var windows = [];
    if (floor === 0) {
      (building.windows || []).forEach(function (bw) {
        var side2 = building.side;
        var win;
        if (side2 === 'N' || side2 === 'S') {
          var t2 = (bw.x - building.x) / Math.max(1, building.w - 1);
          win = { x: Math.max(2, Math.min(w - 3, Math.round(t2 * (w - 1)))), y: side2 === 'N' ? 0 : h - 1 };
        } else {
          var t3 = (bw.y - building.y) / Math.max(1, building.h - 1);
          win = { x: side2 === 'W' ? 0 : w - 1, y: Math.max(2, Math.min(h - 3, Math.round(t3 * (h - 1)))) };
        }
        windows.push(win);
      });
    } else {
      var sides = [];
      if (building.side !== 'N') sides.push('N');
      if (building.side !== 'S') sides.push('S');
      if (building.side !== 'W') sides.push('W');
      if (building.side !== 'E') sides.push('E');
      var put = 1 + (rng.chance(0.5) ? 1 : 0);
      for (var wi = 0; wi < put && sides.length; wi++) {
        var side = sides.splice(rng.int(0, sides.length - 1), 1)[0];
        if (side === 'N') windows.push({ x: rng.int(2, w - 3), y: 0 });
        else if (side === 'S') windows.push({ x: rng.int(2, w - 3), y: h - 1 });
        else if (side === 'W') windows.push({ x: 0, y: rng.int(2, h - 3) });
        else windows.push({ x: w - 1, y: rng.int(2, h - 3) });
      }
    }
    windows.forEach(function (win) {
      if (grid.inBounds(win.x, win.y)) grid.set(win.x, win.y, T.WINDOW);
    });

    partition(grid, 1, 1, w - 2, h - 2, floor === 0 ? 5 : 4, rng, rooms, doors);

    /* лестница: одна и та же клетка на всех этажах */
    var stairs = null;
    if (stairPos && grid.inBounds(stairPos.x, stairPos.y)) {
      grid.set(stairPos.x, stairPos.y, T.STAIRS);
      stairs = { x: stairPos.x, y: stairPos.y };
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nx = stairPos.x + d[0], ny = stairPos.y + d[1];
        if (grid.inBounds(nx, ny) && grid.get(nx, ny) === T.WALL) {
          var walk = false;
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d2) {
            var mx = nx + d2[0], my = ny + d2[1];
            if (grid.inBounds(mx, my) && TG.WALKABLE[grid.get(mx, my)]) walk = true;
          });
          if (!walk) grid.set(nx, ny, T.FLOOR);
        }
      });
      carveOut(grid, stairPos.x, stairPos.y);
    }

    var props = [];
    var reserved = (stairs ? [{ x: stairs.x - 1, y: stairs.y - 1, w: 3, h: 3 }] : [])
      .concat(doors.map(function (d) { return { x: d.x - 1, y: d.y - 1, w: 3, h: 3 }; }));
    var roles = ROOM_ROLES[building.type] || ROOM_ROLES.apartment;
    rooms.forEach(function (room) {
      var role = floor === 0 && rooms.length > 1 && room.w * room.h > 24 ? 'living' : rng.pick(roles);
      decorateRoom(grid, room, props, rng, building.type, role, reserved);
    });

    /* у выхода всегда свободно */
    if (door) {
      var inx = door.x + inward.x, iny = door.y + inward.y;
      if (grid.inBounds(inx, iny)) grid.set(inx, iny, T.FLOOR);
    }

    /* стартовая точка этажа и всё, что с неё достижимо */
    var start;
    if (door) {
      var ix = door.x + inward.x, iy = door.y + inward.y;
      start = { x: ix, y: iy };
      if (!grid.isWalkable(ix, iy)) start = { x: door.x, y: door.y };
    } else if (stairs) {
      start = { x: stairs.x, y: stairs.y };
    } else {
      start = { x: Math.floor(w / 2), y: Math.floor(h / 2) };
    }
    if (!grid.isWalkable(start.x, start.y)) {
      var near = grid.nearestWalkable(start.x, start.y, 6);
      if (near) start = near;
    }
    var reach = new Uint8Array(grid.w * grid.h);
    if (grid.isWalkable(start.x, start.y)) {
      var q = [[start.x, start.y]];
      reach[start.y * grid.w + start.x] = 1;
      var head = 0;
      while (head < q.length) {
        var cx = q[head][0], cy = q[head][1];
        head++;
        for (var dd = 0; dd < 4; dd++) {
          var nx = cx + [1, -1, 0, 0][dd], ny = cy + [0, 0, 1, -1][dd];
          if (!grid.inBounds(nx, ny)) continue;
          var ni = ny * grid.w + nx;
          if (reach[ni] || !grid.isWalkable(nx, ny)) continue;
          reach[ni] = 1;
          q.push([nx, ny]);
        }
      }
    }

    var lamps = [];
    rooms.forEach(function (room) {
      var tiles = roomCenterTiles(grid, room);
      if (!tiles.length) return;
      var best = null;
      for (var i = 0; i < tiles.length; i++) {
        var t = tiles[i];
        var cx = room.x + room.w / 2, cy = room.y + room.h / 2;
        var d = Math.abs(t.x + 0.5 - cx) + Math.abs(t.y + 0.5 - cy);
        if (!best || d < best.d) best = { t: t, d: d };
      }
      if (best) {
        lamps.push({ x: best.t.x + 0.5, y: best.t.y + 0.5, r: TG.LIGHT.lampRadius * 0.95, indoor: true });
        /* вторая лампа в больших комнатах — в доме должно быть светло */
        if (room.w * room.h > 30) {
          var far = tiles[Math.floor(tiles.length / 2)];
          lamps.push({ x: far.x + 0.5, y: far.y + 0.5, r: TG.LIGHT.lampRadius * 0.8, indoor: true, dim: true });
        }
      }
    });

    return {
      index: floor,
      grid: grid,
      rooms: rooms,
      props: props,
      lamps: lamps,
      stairs: stairs,
      door: door,
      inward: inward,
      windows: windows,
      reach: reach,
      spawn: { x: start.x + 0.5, y: start.y + 0.5 },
      loot: [],
      npcRecords: []
    };
  }

  /* ---------------- сборка здания ---------------- */

  TG.genInterior = function (building, tier) {
    var rng = new TG.RNG(building.seed >>> 0);
    var floors = Math.max(1, Math.min(3, building.floors || 1));
    /* Внутри дом просторнее, чем пятно на карте: иначе комнаты — пеналы. */
    var w = Math.max(11, Math.round(building.w * 1.75));
    var h = Math.max(9, Math.round(building.h * 1.75));

    /* выбираем место под лестницу по планировке первого этажа: подальше от двери,
       но в проходимом месте. Остальные этажи получают ту же клетку. */
    var stairPos = null;

    var levels = [];
    for (var f = 0; f < floors; f++) {
      var lv = genLevel(building, tier, f, floors, rng, (f > 0 && floors > 1) ? stairPos : null, w, h);
      if (f === 0 && floors > 1) {
        stairPos = pickStairs(lv);
        if (stairPos) {
          lv.grid.set(stairPos.x, stairPos.y, T.STAIRS);
          lv.stairs = { x: stairPos.x, y: stairPos.y };
        }
      }
      levels.push(lv);
    }

    /* добыча по этажам: основное внизу, часть наверху */
    var lootPool = building.loot.slice();
    levels.forEach(function (lv, idx) {
      var take = idx === 0 ? Math.max(1, Math.ceil(lootPool.length * (floors > 1 ? 0.6 : 1))) : lootPool.length;
      var mine = lootPool.splice(0, take);
      mine.forEach(function (item) {
        var spot = pickSpot(lv, rng);
        if (!spot) return;
        lv.loot.push({
          x: spot.x, y: spot.y, level: idx,
          item: {
            kind: item.kind, name: item.name, value: item.value, weight: item.weight,
            locked: !!item.locked, needsCode: !!item.needsCode, opened: false,
            code: item.code
          }
        });
      });
    });

    /* код от сейфа — на другом этаже, если сейф есть */
    var safeRef = null;
    levels.forEach(function (lv) {
      lv.loot.forEach(function (l) { if (l.item.needsCode) safeRef = l; });
    });
    if (safeRef) {
      var codeLevel = null;
      for (var i = 0; i < levels.length; i++) {
        if (i !== safeRef.level && levels[i].loot.length < 4) { codeLevel = levels[i]; break; }
      }
      if (!codeLevel) codeLevel = levels[safeRef.level];
      var cp = pickSpot(codeLevel, rng, true);
      if (!cp && codeLevel !== levels[safeRef.level]) cp = pickSpot(levels[safeRef.level], rng, true);
      if (cp) {
        var codeStr = String(1000 + rng.int(0, 8999));
        codeLevel.loot.push({
          x: cp.x, y: cp.y, level: codeLevel.index,
          item: {
            kind: 'code', name: 'Код от сейфа', value: 0, weight: 0,
            locked: false, needsCode: false, opened: false, isCode: true,
            code: codeStr
          }
        });
        /* Сейфу — тот же код: иначе ввод кода сравнивать не с чем. */
        safeRef.item.code = codeStr;
      } else {
        /* бумажку некуда положить — пусть сейф вскрывается отмычкой, а не висит мёртвым */
        safeRef.item.needsCode = false;
        safeRef.item.locked = true;
      }
    }

    /* жильцы */
    levels.forEach(function (lv, idx) {
      var count = idx === 0 ? (building.type === 'shop' ? rng.int(1, 2) : 1) : (rng.chance(0.7) ? 1 : 0);
      for (var n = 0; n < count; n++) {
        /* не селим жильца у входа/лестницы: иначе тебя замечают в ту же секунду */
        var spot = pickSpot(lv, rng, false, 5);
        if (!spot) continue;
        var anchors = lv.props.filter(function (p) { return p.kind === 'bed' || p.kind === 'sofa'; });
        var anchor = anchors.length ? anchors[rng.int(0, anchors.length - 1)] : null;
        lv.npcRecords.push({
          x: spot.x + 0.5,
          y: spot.y + 0.5,
          type: building.type === 'shop' ? 'clerk' : 'resident',
          level: idx,
          home: roomAt(lv, spot.x, spot.y),
          anchor: anchor ? { kind: anchor.kind, x: anchor.x + anchor.w / 2, y: anchor.y + anchor.h / 2 } : null
        });
      }
    });

    var inter = {
      buildingId: building.id,
      type: building.type,
      tier: tier,
      w: w, h: h,
      floors: floors,
      levels: levels,
      current: 0,
      populated: false
    };
    TG.useLevel(inter, 0);
    return inter;
  };

  function roomAt(lv, x, y) {
    for (var i = 0; i < lv.rooms.length; i++) {
      var r = lv.rooms[i];
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r;
    }
    return null;
  }

  function pickSpot(lv, rng, farFromDoor, minFromSpawn) {
    var grid = lv.grid;
    for (var attempt = 0; attempt < 80; attempt++) {
      var room = lv.rooms[rng.int(0, lv.rooms.length - 1)];
      if (!room) continue;
      var tiles = roomTiles(grid, room);
      if (!tiles.length) continue;
      var t = tiles[rng.int(0, tiles.length - 1)];
      if (grid.get(t.x, t.y) !== T.FLOOR) continue;
      if (lv.reach && !lv.reach[t.y * grid.w + t.x]) continue;
      if (lv.door && Math.abs(t.x - lv.door.x) + Math.abs(t.y - lv.door.y) < 2) continue;
      if (lv.stairs && Math.abs(t.x - lv.stairs.x) + Math.abs(t.y - lv.stairs.y) < 1) continue;
      if (minFromSpawn && lv.spawn) {
        var d = Math.abs(t.x + 0.5 - lv.spawn.x) + Math.abs(t.y + 0.5 - lv.spawn.y);
        if (d < minFromSpawn) continue;
      }
      return t;
    }
    return null;
  }

  /* Лестница, поставленная в стену, должна получить проход к комнате. */
  function carveOut(grid, sx, sy) {
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    function connects(x, y) {
      for (var i = 0; i < 4; i++) if (grid.isWalkable(x + dirs[i][0], y + dirs[i][1])) return true;
      return false;
    }
    if (connects(sx, sy)) return;
    var queue = [[sx, sy]], head = 0, goal = null, seen = {};
    seen[sx + ',' + sy] = 1;
    while (head < queue.length && head < 500) {
      var cur = queue[head++];
      if (Math.abs(cur[0] - sx) + Math.abs(cur[1] - sy) > 9) continue;
      if (grid.isWalkable(cur[0], cur[1]) && !(cur[0] === sx && cur[1] === sy)) { goal = cur; break; }
      for (var d = 0; d < 4; d++) {
        var nx = cur[0] + dirs[d][0], ny = cur[1] + dirs[d][1];
        if (!grid.inBounds(nx, ny)) continue;
        var k = nx + ',' + ny;
        if (seen[k]) continue;
        seen[k] = 1;
        queue.push([nx, ny]);
      }
    }
    if (!goal) return;
    var x = sx, y = sy;
    while (x !== goal[0]) { x += (goal[0] > x ? 1 : -1); grid.set(x, y, T.FLOOR); }
    while (y !== goal[1]) { y += (goal[1] > y ? 1 : -1); grid.set(x, y, T.FLOOR); }
  }

  /* Место под лестницу на первом этаже: подальше от входа, но в проходном месте. */
  function pickStairs(lv) {
    var grid = lv.grid;
    if (!lv.reach || !lv.door) return null;
    var best = null, bestScore = -1;
    for (var y = 1; y < grid.h - 1; y++) {
      for (var x = 1; x < grid.w - 1; x++) {
        if (grid.get(x, y) !== T.FLOOR) continue;
        if (!lv.reach[y * grid.w + x]) continue;
        var d = Math.abs(x - lv.door.x) + Math.abs(y - lv.door.y);
        if (d < 3) continue;
        var open = 0;
        if (grid.isWalkable(x + 1, y)) open++;
        if (grid.isWalkable(x - 1, y)) open++;
        if (grid.isWalkable(x, y + 1)) open++;
        if (grid.isWalkable(x, y - 1)) open++;
        if (open < 2) continue;
        var score = d * 2 + open;
        if (score > bestScore) { bestScore = score; best = { x: x, y: y }; }
      }
    }
    /* запасной вариант: любая проходимая клетка, лишь бы лестница существовала */
    if (!best) {
      for (var y2 = 1; y2 < grid.h - 1 && !best; y2++) {
        for (var x2 = 1; x2 < grid.w - 1; x2++) {
          if (grid.get(x2, y2) !== T.FLOOR) continue;
          if (!lv.reach[y2 * grid.w + x2]) continue;
          best = { x: x2, y: y2 };
          break;
        }
      }
    }
    return best;
  }

  /* Переключение «вида» интерьера на этаж: остальной код читает inter.grid/loot/npcs. */
  TG.useLevel = function (inter, idx) {
    var lv = inter.levels[idx];
    if (!lv) return null;
    inter.current = idx;
    inter.grid = lv.grid;
    inter.rooms = lv.rooms;
    inter.props = lv.props;
    inter.lamps = lv.lamps;
    inter.lights = lv.lights || (lv.lights = TG.Light
      ? TG.Light.compute(lv.grid, lv.lamps, 0.3)
      : (function () {
        var a = new Float32Array(lv.grid.w * lv.grid.h);
        a.fill(0.3);
        return a;
      })());
    inter.loot = lv.loot;
    inter.npcs = lv.npcRecords;
    inter.stairs = lv.stairs;
    inter.windows = lv.windows || [];
    inter.door = lv.door;
    inter.inward = lv.inward;
    inter.spawn = lv.spawn || (lv.spawn = lv.stairs ? { x: lv.stairs.x + 0.5, y: lv.stairs.y + 0.5 }
      : { x: lv.grid.w / 2 + 0.5, y: lv.grid.h / 2 + 0.5 });
    return lv;
  };

  TG.validateInterior = function (inter) {
    var problems = [];
    inter.levels.forEach(function (lv, idx) {
      var grid = lv.grid;
      var start = idx === 0
        ? (lv.spawn || { x: (lv.door ? lv.door.x : 2) + 0.5, y: (lv.door ? lv.door.y : 2) + 0.5 })
        : (lv.stairs ? { x: lv.stairs.x + 0.5, y: lv.stairs.y + 0.5 } : { x: 1.5, y: 1.5 });
      /* для нулевого этажа стартуем от двери внутрь */
      if (idx === 0 && lv.door) {
        var ix = lv.door.x + lv.inward.x, iy = lv.door.y + lv.inward.y;
        if (grid.inBounds(ix, iy) && grid.isWalkable(ix, iy)) start = { x: ix + 0.5, y: iy + 0.5 };
      }
      var sx = Math.floor(start.x), sy = Math.floor(start.y);
      if (!grid.isWalkable(sx, sy)) {
        var near = grid.nearestWalkable(sx, sy, 4);
        if (!near) { problems.push('этаж ' + idx + ': нет старта'); return; }
        sx = near.x; sy = near.y;
      }
      var seen = new Uint8Array(grid.w * grid.h);
      var q = [[sx, sy]];
      seen[sy * grid.w + sx] = 1;
      var head = 0;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (head < q.length) {
        var cx = q[head][0], cy = q[head][1];
        head++;
        for (var d = 0; d < 4; d++) {
          var nx = cx + dirs[d][0], ny = cy + dirs[d][1];
          if (!grid.inBounds(nx, ny)) continue;
          var ni = ny * grid.w + nx;
          if (seen[ni] || !grid.isWalkable(nx, ny)) continue;
          seen[ni] = 1;
          q.push([nx, ny]);
        }
      }
      lv.loot.forEach(function (l) {
        if (!seen[l.y * grid.w + l.x]) problems.push('этаж ' + idx + ': добыча недостижима (' + l.item.kind + ')');
      });
      lv.npcRecords.forEach(function (n) {
        var nx = Math.floor(n.x), ny = Math.floor(n.y);
        if (!seen[ny * grid.w + nx]) problems.push('этаж ' + idx + ': жилец вне комнат');
      });
      if (lv.stairs && !seen[lv.stairs.y * grid.w + lv.stairs.x]) {
        problems.push('этаж ' + idx + ': лестница недостижима');
      }
    });
    return problems;
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);