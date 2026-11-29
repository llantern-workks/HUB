/* КВОТА — детерминированный генератор случайных чисел.
   Один и тот же сид всегда даёт один и тот же город. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStr(str) {
    var h = 2166136261 >>> 0;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    }
    return h >>> 0;
  }

  function hash2(x, y, seed) {
    var h = (seed >>> 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function RNG(seed) {
    if (typeof seed === 'string') seed = hashStr(seed);
    seed = (seed >>> 0) || 0x9e3779b9;
    this.seed = seed;
    this._next = mulberry32(seed);
    this._count = 0;
  }

  RNG.prototype.next = function () {
    this._count++;
    return this._next();
  };

  RNG.prototype.range = function (a, b) {
    return a + this.next() * (b - a);
  };

  RNG.prototype.int = function (a, b) {
    if (b < a) { var t = a; a = b; b = t; }
    return a + Math.floor(this.next() * (b - a + 1));
  };

  RNG.prototype.chance = function (p) {
    return this.next() < p;
  };

  RNG.prototype.pick = function (arr) {
    return arr[Math.floor(this.next() * arr.length)];
  };

  RNG.prototype.weighted = function (pairs) {
    var total = 0, i;
    for (i = 0; i < pairs.length; i++) total += pairs[i][1];
    var r = this.next() * total;
    for (i = 0; i < pairs.length; i++) {
      r -= pairs[i][1];
      if (r <= 0) return pairs[i][0];
    }
    return pairs[pairs.length - 1][0];
  };

  RNG.prototype.shuffle = function (arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(this.next() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };

  /* Дочерний поток, не зависящий от того, сколько чисел уже съел родитель. */
  RNG.prototype.fork = function (salt) {
    return new RNG(hash2(this.seed, (salt | 0) + this._count * 7919, 0x51ed270b));
  };

  TG.RNG = RNG;
  TG.mulberry32 = mulberry32;
  TG.hashStr = hashStr;
  TG.hash2 = hash2;

})(typeof globalThis !== 'undefined' ? globalThis : this);