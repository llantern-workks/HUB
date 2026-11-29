/* КВОТА — освещённость тайлов. Считается один раз на карту. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  function compute(grid, lamps, ambient) {
    ambient = ambient === undefined ? 0.22 : ambient;
    var arr = new Float32Array(grid.w * grid.h);
    arr.fill(ambient);
    for (var i = 0; i < lamps.length; i++) {
      var lamp = lamps[i];
      var r = lamp.r;
      var rr = r * r;
      var L = lamp.intensity === undefined ? 1 : lamp.intensity;
      grid.forEachInRadius(lamp.x, lamp.y, r, function (x, y) {
        var dx = x + 0.5 - lamp.x;
        var dy = y + 0.5 - lamp.y;
        var d2 = dx * dx + dy * dy;
        if (d2 > rr) return;
        var f = 1 - Math.sqrt(d2) / r;
        f = f * f;
        var v = ambient + (1 - ambient) * f * L;
        var idx = y * grid.w + x;
        if (v > arr[idx]) arr[idx] = v;
      });
    }
    return arr;
  }

  function at(lights, grid, x, y) {
    var ix = Math.floor(x), iy = Math.floor(y);
    if (!grid.inBounds(ix, iy)) return 0.1;
    return lights[iy * grid.w + ix];
  }

  /* 0 — темнота, 1 — яркий свет */
  function factor(v) {
    if (v >= 0.72) return TG.LIGHT.bright;
    if (v >= 0.42) return TG.LIGHT.dim;
    return TG.LIGHT.dark;
  }

  TG.Light = { compute: compute, at: at, factor: factor };

})(typeof globalThis !== 'undefined' ? globalThis : this);