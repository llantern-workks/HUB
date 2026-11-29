/* КВОТА — тайловая сетка: коллизии, видимость, поиск пути. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  function Grid(w, h, fill) {
    this.w = w;
    this.h = h;
    this.t = new Uint8Array(w * h);
    if (fill !== undefined) this.t.fill(fill);
  }

  Grid.prototype.idx = function (x, y) { return y * this.w + x; };

  Grid.prototype.inBounds = function (x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  };

  Grid.prototype.get = function (x, y) {
    if (!this.inBounds(x, y)) return TG.T.VOID;
    return this.t[y * this.w + x];
  };

  Grid.prototype.set = function (x, y, v) {
    if (!this.inBounds(x, y)) return;
    this.t[y * this.w + x] = v;
  };

  Grid.prototype.fillRect = function (x, y, w, h, v) {
    for (var j = y; j < y + h; j++) {
      for (var i = x; i < x + w; i++) this.set(i, j, v);
    }
  };

  Grid.prototype.isSolid = function (x, y) {
    return !!TG.SOLID[this.get(x, y)];
  };

  Grid.prototype.isWalkable = function (x, y) {
    return !!TG.WALKABLE[this.get(x, y)];
  };

  Grid.prototype.isOpaque = function (x, y) {
    return !!TG.OPAQUE[this.get(x, y)];
  };

  /* Круг не помещается в тайл — проверяем четыре угла и центр. */
  Grid.prototype.circleBlocked = function (px, py, r) {
    if (this.isSolid(Math.floor(px - r), Math.floor(py - r))) return true;
    if (this.isSolid(Math.floor(px + r), Math.floor(py - r))) return true;
    if (this.isSolid(Math.floor(px - r), Math.floor(py + r))) return true;
    if (this.isSolid(Math.floor(px + r), Math.floor(py + r))) return true;
    if (this.isSolid(Math.floor(px), Math.floor(py))) return true;
    return false;
  };

  /* Прямая видимость между двумя точками (в тайловых координатах). */
  Grid.prototype.los = function (x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.0001) return true;
    var steps = Math.ceil(dist * 4);
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var x = Math.floor(x0 + dx * t);
      var y = Math.floor(y0 + dy * t);
      if (this.isOpaque(x, y)) return false;
    }
    return true;
  };

  /* То же, но с толщиной: тело радиуса r должно пройти целиком, а не по линии. */
  Grid.prototype.losWide = function (x0, y0, x1, y1, r) {
    var dx = x1 - x0, dy = y1 - y0;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.0001) return true;
    var steps = Math.ceil(dist * 3);
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      if (this.circleBlocked(x0 + dx * t, y0 + dy * t, r)) return false;
    }
    return true;
  };

  Grid.prototype.nearestWalkable = function (x, y, maxR) {
    x = Math.floor(x); y = Math.floor(y);
    if (this.isWalkable(x, y)) return { x: x, y: y };
    maxR = maxR || 6;
    for (var r = 1; r <= maxR; r++) {
      for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          if (this.isWalkable(x + dx, y + dy)) return { x: x + dx, y: y + dy };
        }
      }
    }
    return null;
  };

  /* --- Двоичная куча для A* --- */
  function Heap() { this.items = []; }
  Heap.prototype.push = function (idx, f) {
    var a = this.items;
    a.push({ i: idx, f: f });
    var k = a.length - 1;
    while (k > 0) {
      var p = (k - 1) >> 1;
      if (a[p].f <= a[k].f) break;
      var t = a[p]; a[p] = a[k]; a[k] = t;
      k = p;
    }
  };
  Heap.prototype.pop = function () {
    var a = this.items;
    if (!a.length) return null;
    var top = a[0];
    var last = a.pop();
    if (a.length) {
      a[0] = last;
      var k = 0, n = a.length;
      for (;;) {
        var l = k * 2 + 1, r = l + 1, m = k;
        if (l < n && a[l].f < a[m].f) m = l;
        if (r < n && a[r].f < a[m].f) m = r;
        if (m === k) break;
        var t = a[m]; a[m] = a[k]; a[k] = t;
        k = m;
      }
    }
    return top;
  };
  Heap.prototype.size = function () { return this.items.length; };

  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  /* A* по четырём направлениям. Возвращает массив точек пути без стартовой. */
  Grid.prototype.astar = function (sx, sy, tx, ty, maxNodes) {
    sx = Math.floor(sx); sy = Math.floor(sy);
    tx = Math.floor(tx); ty = Math.floor(ty);
    if (!this.inBounds(tx, ty)) return null;
    if (!this.isWalkable(sx, sy)) {
      var ns = this.nearestWalkable(sx, sy, 4);
      if (!ns) return null;
      sx = ns.x; sy = ns.y;
    }
    if (!this.isWalkable(tx, ty)) {
      var nt = this.nearestWalkable(tx, ty, 6);
      if (!nt) return null;
      tx = nt.x; ty = nt.y;
    }
    if (sx === tx && sy === ty) return [{ x: tx, y: ty }];

    var W = this.w, H = this.h, N = W * H;
    var g = new Float32Array(N);
    g.fill(Infinity);
    var from = new Int32Array(N);
    from.fill(-1);
    var closed = new Uint8Array(N);
    var open = new Heap();
    var start = sy * W + sx;
    var goal = ty * W + tx;
    g[start] = 0;
    open.push(start, Math.abs(tx - sx) + Math.abs(ty - sy));
    var limit = maxNodes || 16000;
    var expanded = 0;

    while (open.size() > 0) {
      var cur = open.pop();
      var ci = cur.i;
      if (closed[ci]) continue;
      closed[ci] = 1;
      if (ci === goal) {
        var path = [];
        var node = ci;
        while (node !== start && node !== -1) {
          path.push({ x: node % W, y: Math.floor(node / W) });
          node = from[node];
        }
        path.reverse();
        return path;
      }
      expanded++;
      if (expanded > limit) return null;
      var cx = ci % W, cy = (ci / W) | 0;
      for (var d = 0; d < 4; d++) {
        var nx = cx + DIRS[d][0], ny = cy + DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        if (!TG.WALKABLE[this.t[ny * W + nx]]) continue;
        var ni = ny * W + nx;
        if (closed[ni]) continue;
        var ng = g[ci] + 1;
        if (ng < g[ni]) {
          g[ni] = ng;
          from[ni] = ci;
          open.push(ni, ng + Math.abs(tx - nx) + Math.abs(ty - ny));
        }
      }
    }
    return null;
  };

  /* Сглаживание пути: убираем промежуточные точки, если между ними прямая видимость. */
  Grid.prototype.smoothPath = function (path, sx, sy, radius) {
    if (!path || path.length < 2) return path;
    var r = radius === undefined ? 0.34 : radius;
    var out = [];
    var px = sx + 0.5, py = sy + 0.5;
    var i = 0;
    while (i < path.length) {
      var far = i;
      for (var j = path.length - 1; j > i; j--) {
        if (this.losWide(px, py, path[j].x + 0.5, path[j].y + 0.5, r)) { far = j; break; }
      }
      out.push(path[far]);
      px = path[far].x + 0.5; py = path[far].y + 0.5;
      i = far + 1;
    }
    return out;
  };

  /* Пройти по всем тайлам в радиусе (для света и шума). */
  Grid.prototype.forEachInRadius = function (cx, cy, r, fn) {
    var x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    var y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        var dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) fn(x, y);
      }
    }
  };

  Grid.prototype.hash = function () {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < this.t.length; i++) {
      h = Math.imul(h ^ this.t[i], 16777619);
    }
    return h >>> 0;
  };

  Grid.prototype.clone = function () {
    var g = new Grid(this.w, this.h);
    g.t.set(this.t);
    return g;
  };

  TG.Grid = Grid;

})(typeof globalThis !== 'undefined' ? globalThis : this);