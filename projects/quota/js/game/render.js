/* КВОТА — камера и отрисовка: город, интерьеры, люди, свет. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});
  var T = TG.T;

  /* ---------------- палитра ---------------- */

  var PAL = {
    void: '#05070b',
    road: '#161920',
    roadDark: '#12151b',
    roadLine: '#333a45',
    sidewalk: '#252932',
    sidewalkAlt: '#292e38',
    curb: '#39404d',
    grass: '#162019',
    grassAlt: '#19251c',
    alley: '#191b21',
    wall: '#313844',
    wallTop: '#414a59',
    wallSide: '#232935',
    wallDark: '#1d222b',
    floor: '#3c342c',
    floorAlt: '#342d26',
    plank: '#463c31',
    door: '#6b4a2c',
    doorLight: '#9a6a3c',
    stairs: '#5b4a35',
    stairsLight: '#8a6f4c',
    window: '#6f88a8',
    prop: '#4a4038'
  };

  var COLORS = {};
  COLORS[T.VOID] = PAL.void;
  COLORS[T.ROAD] = PAL.road;
  COLORS[T.SIDEWALK] = PAL.sidewalk;
  COLORS[T.GRASS] = PAL.grass;
  COLORS[T.ALLEY] = PAL.alley;
  COLORS[T.WALL] = PAL.wall;
  COLORS[T.WINDOW] = PAL.window;
  COLORS[T.FLOOR] = PAL.floor;
  COLORS[T.DOOR] = PAL.door;
  COLORS[T.PROP] = PAL.prop;
  COLORS[T.STAIRS] = PAL.stairs;

  /* Детерминированный шум по координатам: без него картинка «пластиковая». */
  function hash2(x, y) {
    var h = (x | 0) * 374761393 + (y | 0) * 668265263;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }

  /* ---------------- камера ---------------- */

  function Camera(canvas) {
    this.x = 0;
    this.y = 0;
    this.zoom = TG.CAM.street;
    this.shake = 0;
    this.canvas = canvas;
    this.dpr = 1;
    this.w = 0;
    this.h = 0;
  }

  Camera.prototype.resize = function (cssW, cssH, dpr) {
    this.dpr = dpr;
    this.w = cssW;
    this.h = cssH;
    this.canvas.width = Math.floor(cssW * dpr);
    this.canvas.height = Math.floor(cssH * dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.lightCanvas = this.lightCanvas || document.createElement('canvas');
    this.lightCanvas.width = this.canvas.width;
    this.lightCanvas.height = this.canvas.height;
    this.lightCtx = this.lightCanvas.getContext('2d');
  };

  Camera.prototype.snap = function (px, py) {
    this.x = px;
    this.y = py;
  };

  Camera.prototype.follow = function (px, py, dt) {
    var k = Math.min(1, dt * 8.5);
    this.x += (px - this.x) * k;
    this.y += (py - this.y) * k;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3.2);
  };

  Camera.prototype.worldToScreen = function (wx, wy) {
    return {
      x: (wx - this.x) * this.zoom + this.w / 2,
      y: (wy - this.y) * this.zoom + this.h / 2
    };
  };

  Camera.prototype.screenToWorld = function (sx, sy) {
    return {
      x: (sx - this.w / 2) / this.zoom + this.x,
      y: (sy - this.h / 2) / this.zoom + this.y
    };
  };

  Camera.prototype.shakeIt = function (amount) {
    this.shake = Math.min(1.2, this.shake + amount);
  };

  /* ---------------- слой интерьера ---------------- */
  /* Пол, стены и мебель внутри дома не двигаются: рисуем их один раз
     в offscreen-канву и потом просто блитуем. */

  var LAYER_PX = 64;

  function propColors(kind) {
    switch (kind) {
      case 'bed': return { body: '#5d4a5e', top: '#cfc6d8', accent: '#8d7fa0' };
      case 'sofa': return { body: '#4d6058', top: '#688075', accent: '#3b4a43' };
      case 'wardrobe': return { body: '#6b5238', top: '#84663f', accent: '#2b2015' };
      case 'shelf': return { body: '#5b4c38', top: '#745f42', accent: '#2e2619' };
      case 'counter': return { body: '#6a6154', top: '#8a7f6c', accent: '#3b352c' };
      case 'tv': return { body: '#323842', top: '#3d4552', accent: '#7fb6d8' };
      case 'plant': return { body: '#3f5a3c', top: '#4e7a48', accent: '#6b563a' };
      case 'table': case 'desk': return { body: '#6d5437', top: '#87683f', accent: '#3a2c1c' };
      case 'boxes': return { body: '#7a6440', top: '#967c52', accent: '#4d3f27' };
      default: return { body: '#4a4038', top: '#5d5045', accent: '#2b2620' };
    }
  }

  function drawPropPx(c, p, S) {
    var x = p.x * S, y = p.y * S, w = p.w * S, h = p.h * S;
    var col = propColors(p.kind);
    var u = S / 48; /* базовая единица */

    if (p.kind === 'rug') {
      c.fillStyle = 'rgba(122,72,56,0.55)';
      c.fillRect(x + 2 * u, y + 2 * u, w - 4 * u, h - 4 * u);
      c.strokeStyle = 'rgba(198,152,112,0.45)';
      c.lineWidth = 1.5 * u;
      c.strokeRect(x + 6 * u, y + 6 * u, w - 12 * u, h - 12 * u);
      c.strokeStyle = 'rgba(198,152,112,0.22)';
      c.strokeRect(x + 11 * u, y + 11 * u, w - 22 * u, h - 22 * u);
      return;
    }

    /* тень на полу */
    c.fillStyle = 'rgba(0,0,0,0.42)';
    c.fillRect(x + 3 * u, y + 5 * u, w, h);

    if (p.kind === 'bed') {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x + 2 * u, y + 2 * u, w - 4 * u, h * 0.42);
      c.fillStyle = 'rgba(255,255,255,0.22)';
      c.fillRect(x + 4 * u, y + 4 * u, w * 0.36, h * 0.22);
      c.fillStyle = col.accent;
      c.fillRect(x + 2 * u, y + h * 0.46, w - 4 * u, h * 0.5);
      c.fillStyle = 'rgba(0,0,0,0.18)';
      c.fillRect(x + 2 * u, y + h * 0.46, w - 4 * u, 1.5 * u);
    } else if (p.kind === 'sofa') {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x + 3 * u, y + h * 0.25, w - 6 * u, h * 0.7);
      c.fillStyle = col.accent;
      c.fillRect(x, y, 6 * u, h);
      c.fillRect(x + w - 6 * u, y, 6 * u, h);
      c.fillStyle = 'rgba(0,0,0,0.18)';
      c.fillRect(x + w / 2 - 1 * u, y + h * 0.3, 2 * u, h * 0.6);
    } else if (p.kind === 'shelf') {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x, y, w, 3 * u);
      c.fillRect(x, y + h - 3 * u, w, 3 * u);
      var rows = 3;
      for (var r = 0; r < rows; r++) {
        var sy = y + 5 * u + r * ((h - 8 * u) / rows);
        c.fillStyle = col.accent;
        c.fillRect(x + 1 * u, sy + (h - 8 * u) / rows - 2 * u, w - 2 * u, 2 * u);
        var bx = x + 3 * u;
        while (bx < x + w - 4 * u) {
          var bw = 2 * u + hash2(bx | 0, r | 0) * 2.5 * u;
          var bh = (h - 8 * u) / rows - 4 * u;
          var tint = hash2(r | 0, bx | 0);
          c.fillStyle = tint > 0.66 ? '#8a4a42' : (tint > 0.33 ? '#3f5f7a' : '#6a5a34');
          c.fillRect(bx, sy, bw, bh);
          bx += bw + 1 * u;
        }
      }
    } else if (p.kind === 'wardrobe') {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x, y, w, 2.5 * u);
      c.fillStyle = col.accent;
      c.fillRect(x + w / 2 - 0.8 * u, y + 4 * u, 1.6 * u, h - 8 * u);
      c.fillStyle = '#d8c08a';
      c.fillRect(x + w / 2 - 5 * u, y + h / 2 - 1 * u, 3 * u, 2 * u);
      c.fillRect(x + w / 2 + 2 * u, y + h / 2 - 1 * u, 3 * u, 2 * u);
    } else if (p.kind === 'counter') {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x, y, w, 4 * u);
      c.fillStyle = 'rgba(0,0,0,0.22)';
      c.fillRect(x, y + h * 0.55, w, 2 * u);
      /* касса */
      c.fillStyle = '#2f333c';
      c.fillRect(x + w * 0.62, y + h * 0.3, w * 0.26, h * 0.35);
      c.fillStyle = '#9fb6c8';
      c.fillRect(x + w * 0.64, y + h * 0.33, w * 0.22, h * 0.14);
    } else if (p.kind === 'desk' || p.kind === 'table') {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x, y, w, h * 0.55);
      c.fillStyle = 'rgba(255,255,255,0.10)';
      c.fillRect(x, y, w, 1.5 * u);
      c.fillStyle = col.accent;
      c.fillRect(x + 2 * u, y + h * 0.55, 3 * u, h * 0.4);
      c.fillRect(x + w - 5 * u, y + h * 0.55, 3 * u, h * 0.4);
      if (p.kind === 'desk') {
        c.fillStyle = '#d9d2c0';
        c.fillRect(x + 4 * u, y + 3 * u, w * 0.34, h * 0.3);
      }
    } else if (p.kind === 'tv') {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x + 2 * u, y + 2 * u, w - 4 * u, h - 6 * u);
      c.fillStyle = col.accent;
      c.fillRect(x + 3 * u, y + 3 * u, w - 6 * u, h - 8 * u);
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.fillRect(x + 3 * u, y + 3 * u, (w - 6 * u) * 0.4, 2 * u);
    } else if (p.kind === 'plant') {
      c.fillStyle = col.accent;
      c.fillRect(x + w * 0.28, y + h * 0.55, w * 0.44, h * 0.4);
      c.fillStyle = col.top;
      c.beginPath();
      c.arc(x + w / 2, y + h * 0.42, Math.min(w, h) * 0.38, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.beginPath();
      c.arc(x + w * 0.42, y + h * 0.34, Math.min(w, h) * 0.18, 0, Math.PI * 2);
      c.fill();
    } else if (p.kind === 'boxes') {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x, y, w, h * 0.5);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(x + w * 0.44, y, w * 0.12, h * 0.5);
      c.strokeStyle = 'rgba(0,0,0,0.35)';
      c.lineWidth = 1 * u;
      c.strokeRect(x + 0.5 * u, y + 0.5 * u, w - 1 * u, h - 1 * u);
    } else {
      c.fillStyle = col.body;
      c.fillRect(x, y, w, h);
      c.fillStyle = col.top;
      c.fillRect(x, y, w, 3 * u);
    }
  }

  function buildIndoorLayer(scene, props) {
    var grid = scene.grid;
    var S = LAYER_PX;
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, grid.w * S);
    cv.height = Math.max(1, grid.h * S);
    var c = cv.getContext('2d');

    /* фон */
    c.fillStyle = PAL.void;
    c.fillRect(0, 0, cv.width, cv.height);

    for (var y = 0; y < grid.h; y++) {
      for (var x = 0; x < grid.w; x++) {
        var t = grid.get(x, y);
        if (t === T.VOID) continue;
        var px = x * S, py = y * S;

        if (t === T.FLOOR) {
          /* доски: полоса 1x2 с засечками */
          var plankRow = Math.floor(y / 2);
          var shade = hash2(plankRow, x) > 0.5 ? PAL.floor : PAL.floorAlt;
          c.fillStyle = shade;
          c.fillRect(px, py, S, S);
          c.fillStyle = 'rgba(0,0,0,0.16)';
          c.fillRect(px, py + S - 1.5, S, 1.5);
          c.fillRect(px + (y % 2 === 0 ? S * 0.62 : S * 0.3), py, 1.2, S);
          c.fillStyle = 'rgba(255,235,200,0.035)';
          for (var gx = 0; gx < 3; gx++) {
            var gy = Math.floor(hash2(x * 7 + gx, y * 13) * S);
            c.fillRect(px + hash2(x + gx, y) * S * 0.8, py + gy, S * 0.16, 1);
          }
        } else if (t === T.WALL) {
          /* стена: тело, верхняя грань, тень у пола */
          c.fillStyle = PAL.wall;
          c.fillRect(px, py, S, S);
          c.fillStyle = PAL.wallTop;
          c.fillRect(px, py, S, S * 0.22);
          c.fillStyle = 'rgba(255,255,255,0.06)';
          c.fillRect(px, py, S * 0.16, S);
          c.fillStyle = PAL.wallDark;
          c.fillRect(px, py + S * 0.78, S, S * 0.22);
          /* кирпичная кладка */
          c.fillStyle = 'rgba(0,0,0,0.14)';
          c.fillRect(px, py + S * 0.55, S, 1.2);
          c.fillRect(px + S * 0.5, py + S * 0.28, 1.2, S * 0.27);
          c.fillRect(px + S * 0.22, py + S * 0.55, 1.2, S * 0.23);
        } else if (t === T.WINDOW) {
          c.fillStyle = PAL.wall;
          c.fillRect(px, py, S, S);
          c.fillStyle = 'rgba(20,28,42,0.9)';
          c.fillRect(px + S * 0.14, py + S * 0.14, S * 0.72, S * 0.72);
          c.fillStyle = 'rgba(126,166,214,0.55)';
          c.fillRect(px + S * 0.18, py + S * 0.18, S * 0.64, S * 0.64);
          c.fillStyle = 'rgba(206,228,255,0.5)';
          c.fillRect(px + S * 0.18, py + S * 0.18, S * 0.64, S * 0.2);
          c.fillStyle = PAL.wallSide;
          c.fillRect(px + S * 0.47, py + S * 0.14, S * 0.06, S * 0.72);
          c.fillRect(px + S * 0.14, py + S * 0.47, S * 0.72, S * 0.06);
        } else if (t === T.DOOR) {
          c.fillStyle = PAL.floorAlt;
          c.fillRect(px, py, S, S);
          c.fillStyle = PAL.door;
          c.fillRect(px + S * 0.1, py + S * 0.08, S * 0.8, S * 0.84);
          c.fillStyle = PAL.doorLight;
          c.fillRect(px + S * 0.1, py + S * 0.08, S * 0.8, S * 0.1);
          c.fillStyle = '#d8c07a';
          c.fillRect(px + S * 0.72, py + S * 0.46, S * 0.09, S * 0.09);
        } else if (t === T.PROP) {
          /* под мебелью всё равно будет пол — рисуем основу, чтобы не было дыр */
          c.fillStyle = PAL.floorAlt;
          c.fillRect(px, py, S, S);
        }
      }
    }

    /* мебель поверх пола */
    var list = props || [];
    for (var i = 0; i < list.length; i++) drawPropPx(c, list[i], S);

    return cv;
  }

  function indoorLayer(scene, props) {
    var sig = (scene.level || 0) + '|' + ((props && props.length) || 0);
    if (scene._layer && scene._layerSig === sig) return scene._layer;
    scene._layer = buildIndoorLayer(scene, props);
    scene._layerSig = sig;
    return scene._layer;
  }

  /* ---------------- отрисовка ---------------- */

  var Render = {
    particles: [],

    spawnParticles: function (x, y, color, count, spread) {
      for (var i = 0; i < count; i++) {
        var a = Math.random() * Math.PI * 2;
        var s = 0.5 + Math.random() * (spread || 2);
        this.particles.push({
          x: x, y: y,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.4 + Math.random() * 0.5,
          max: 0.9,
          color: color,
          size: 1 + Math.random() * 1.6
        });
      }
    },

    updateParticles: function (dt) {
      for (var i = this.particles.length - 1; i >= 0; i--) {
        var p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
    },

    draw: function (run, cam) {
      var ctx = cam.ctx;
      run._cam = cam;
      var z = cam.zoom;
      var ox = (cam.shake > 0) ? (Math.random() - 0.5) * cam.shake * 10 : 0;
      var oy = (cam.shake > 0) ? (Math.random() - 0.5) * cam.shake * 10 : 0;

      ctx.setTransform(cam.dpr, 0, 0, cam.dpr, ox, oy);
      ctx.fillStyle = run.scene.isIndoor() ? '#080a0d' : '#070910';
      ctx.fillRect(0, 0, cam.w, cam.h);

      ctx.save();
      ctx.translate(cam.w / 2 - cam.x * z, cam.h / 2 - cam.y * z);
      ctx.scale(z, z);

      var left = cam.x - cam.w / (2 * z) - 1;
      var top = cam.y - cam.h / (2 * z) - 1;
      var right = cam.x + cam.w / (2 * z) + 1;
      var bottom = cam.y + cam.h / (2 * z) + 1;

      if (run.scene.isIndoor()) {
        this.drawIndoor(ctx, run, cam);
      } else {
        this.drawStreet(ctx, run, left, top, right, bottom);
        this.drawBuildings(ctx, run, left, top, right, bottom);
      }

      this.drawSmoke(ctx, run);
      this.drawLoot(ctx, run);
      this.drawNoise(ctx, run);
      this.drawNpcs(ctx, run);
      this.drawPlayer(ctx, run);
      this.drawParticles(ctx);
      this.drawAim(ctx, run);
      ctx.restore();

      this.drawVisionCones(ctx, run, cam);
      this.drawLightOverlay(ctx, run, cam);
      this.drawLootGlints(ctx, run, cam);
      this.drawGrade(ctx, cam);
      this.drawVignette(ctx, cam);
      this.drawHomeHint(ctx, run, cam);
    },

    /* ---------------- улица ---------------- */

    drawStreet: function (ctx, run, left, top, right, bottom) {
      var g = run.scene.grid;
      var x0 = Math.max(0, Math.floor(left));
      var y0 = Math.max(0, Math.floor(top));
      var x1 = Math.min(g.w - 1, Math.ceil(right));
      var y1 = Math.min(g.h - 1, Math.ceil(bottom));

      for (var y = y0; y <= y1; y++) {
        for (var x = x0; x <= x1; x++) {
          var t = g.get(x, y);
          if (t === T.VOID) continue;
          /* дома рисуются поверх отдельным слоем */
          if (t === T.WALL || t === T.DOOR || t === T.WINDOW) continue;

          if (t === T.ROAD) {
            ctx.fillStyle = PAL.road;
            ctx.fillRect(x, y, 1.02, 1.02);
            /* разметка по осевой */
            if (x % 12 === 6 && y % 2 === 0) {
              ctx.fillStyle = PAL.roadLine;
              ctx.fillRect(x + 0.12, y + 0.38, 0.76, 0.11);
            } else if (y % 12 === 6 && x % 2 === 0) {
              ctx.fillStyle = PAL.roadLine;
              ctx.fillRect(x + 0.38, y + 0.12, 0.11, 0.76);
            }
            var h = hash2(x, y);
            if (h > 0.93) {
              ctx.fillStyle = 'rgba(0,0,0,0.3)';
              ctx.fillRect(x + 0.22 + h * 0.3, y + 0.25, 0.3, 0.22);
            } else if (h < 0.05) {
              ctx.fillStyle = 'rgba(255,255,255,0.03)';
              ctx.fillRect(x + 0.2, y + 0.2, 0.6, 0.6);
            }
          } else if (t === T.SIDEWALK) {
            ctx.fillStyle = ((x + y) % 2 === 0) ? PAL.sidewalk : PAL.sidewalkAlt;
            ctx.fillRect(x, y, 1.02, 1.02);
            /* швы плитки */
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            ctx.fillRect(x, y, 1.02, 0.05);
            ctx.fillRect(x, y, 0.05, 1.02);
            /* бордюр у дороги */
            var nearRoad = g.get(x, y - 1) === T.ROAD || g.get(x, y + 1) === T.ROAD ||
              g.get(x - 1, y) === T.ROAD || g.get(x + 1, y) === T.ROAD;
            if (nearRoad) {
              ctx.fillStyle = PAL.curb;
              ctx.fillRect(x, y, 1.02, 0.1);
            }
            var hs = hash2(x + 31, y + 17);
            if (hs > 0.96) {
              ctx.fillStyle = 'rgba(0,0,0,0.25)';
              ctx.fillRect(x + 0.3, y + 0.3, 0.4, 0.4);
            }
          } else if (t === T.GRASS) {
            ctx.fillStyle = ((x + y) % 3 === 0) ? PAL.grassAlt : PAL.grass;
            ctx.fillRect(x, y, 1.02, 1.02);
            var hg = hash2(x + 7, y + 3);
            if (hg > 0.55) {
              ctx.fillStyle = 'rgba(86,132,84,0.35)';
              ctx.fillRect(x + 0.2 + hg * 0.5, y + 0.35, 0.08, 0.32);
              ctx.fillRect(x + 0.45, y + 0.2 + hg * 0.4, 0.08, 0.28);
            }
          } else if (t === T.ALLEY) {
            ctx.fillStyle = PAL.alley;
            ctx.fillRect(x, y, 1.02, 1.02);
            ctx.fillStyle = 'rgba(255,255,255,0.025)';
            ctx.fillRect(x + hash2(x, y) * 0.6, y + hash2(y, x) * 0.6, 0.18, 0.18);
          } else {
            ctx.fillStyle = COLORS[t] || '#111';
            ctx.fillRect(x, y, 1.02, 1.02);
          }
        }
      }
    },

    /* Дома сверху: крыша, вентиляция, окна, вывеска, дверь со светом. */
    drawBuildings: function (ctx, run, left, top, right, bottom) {
      var list = run.city.buildings;
      var t = performance.now() / 1000;
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (b.x + b.w < left || b.x > right || b.y + b.h < top || b.y > bottom) continue;

        var roof = b.isShelter ? '#3b3326' : (b.type === 'shop' ? '#2f3644' : (b.type === 'house' ? '#3a3230' : '#31343d'));
        var roofEdge = b.isShelter ? '#5c4c31' : (b.type === 'shop' ? '#404a5c' : (b.type === 'house' ? '#4a403c' : '#3e434e'));

        /* тень от дома */
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(b.x + 0.3, b.y + 0.4, b.w, b.h);

        /* крыша */
        ctx.fillStyle = roof;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = roofEdge;
        ctx.fillRect(b.x, b.y, b.w, 0.12);
        ctx.fillRect(b.x, b.y, 0.12, b.h);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(b.x, b.y + b.h - 0.12, b.w, 0.12);
        ctx.fillRect(b.x + b.w - 0.12, b.y, 0.12, b.h);

        /* черепица/панели */
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        for (var yy = b.y + 1; yy < b.y + b.h - 1; yy += 2) {
          ctx.fillRect(b.x + 0.2, yy, b.w - 0.4, 0.5);
        }

        /* трубы и вентиляция */
        var hv = hash2(b.id * 7, b.id * 13);
        ctx.fillStyle = 'rgba(20,22,28,0.85)';
        ctx.fillRect(b.x + 0.6 + hv * (b.w - 1.6), b.y + 0.6 + hv * 0.8, 0.45, 0.45);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(b.x + 0.6 + hv * (b.w - 1.6), b.y + 0.6 + hv * 0.8, 0.45, 0.1);
        if (b.w > 8 && b.h > 6) {
          ctx.fillStyle = 'rgba(16,18,24,0.8)';
          ctx.fillRect(b.x + b.w - 2.4, b.y + b.h - 2.2, 1.1, 0.8);
        }

        /* окна */
        var wmap = (run.windows && run.windows[b.id]) || {};
        for (var k = 0; k < b.windows.length; k++) {
          var w = b.windows[k];
          var lx = w.x - b.x, ly = w.y - b.y;
          var wx = b.x + lx, wy = b.y + ly;
          var broken = !!wmap[k];
          var lit = !broken && hash2(w.x * 3, w.y * 5) > 0.45;
          ctx.fillStyle = broken ? '#141a26' : (lit ? '#d8ab5e' : '#2b3344');
          ctx.fillRect(wx + 0.14, wy + 0.14, 0.72, 0.72);
          if (!broken && lit) {
            ctx.fillStyle = 'rgba(232,180,96,0.22)';
            ctx.fillRect(wx - 0.06, wy - 0.06, 1.12, 1.12);
          }
          ctx.fillStyle = 'rgba(10,12,16,0.75)';
          ctx.fillRect(wx + 0.48, wy + 0.14, 0.06, 0.72);
          ctx.fillRect(wx + 0.14, wy + 0.48, 0.72, 0.06);
          if (broken) {
            ctx.fillStyle = 'rgba(180,205,235,0.35)';
            ctx.fillRect(wx + 0.22, wy + 0.3, 0.2, 0.05);
            ctx.fillRect(wx + 0.55, wy + 0.52, 0.18, 0.05);
          }
        }

        /* дверь */
        var dx = b.door.x - b.x, dy = b.door.y - b.y;
        ctx.fillStyle = '#15181f';
        ctx.fillRect(b.x + dx + 0.08, b.y + dy + 0.08, 0.84, 0.84);
        ctx.fillStyle = b.locked ? '#5a3f2a' : PAL.door;
        ctx.fillRect(b.x + dx + 0.14, b.y + dy + 0.14, 0.72, 0.72);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(b.x + dx + 0.14, b.y + dy + 0.72, 0.72, 0.14);
        ctx.fillStyle = '#d8c07a';
        ctx.fillRect(b.x + dx + 0.68, b.y + dy + 0.46, 0.08, 0.08);

        /* фонарь над дверью */
        var flick = 0.82 + 0.18 * Math.sin(t * 3.1 + b.id);
        ctx.fillStyle = 'rgba(255,206,130,' + (0.5 * flick) + ')';
        ctx.fillRect(b.x + dx + 0.42, b.y + dy - 0.18, 0.16, 0.14);
        ctx.fillStyle = 'rgba(255,196,110,' + (0.14 * flick) + ')';
        ctx.beginPath();
        ctx.arc(b.x + dx + 0.5, b.y + dy - 0.1, 0.85, 0, Math.PI * 2);
        ctx.fill();

        /* убежище и магазин */
        if (b.isShelter) {
          ctx.fillStyle = 'rgba(232,163,61,0.22)';
          ctx.fillRect(b.x + 0.2, b.y + 0.2, b.w - 0.4, b.h - 0.4);
          ctx.strokeStyle = 'rgba(232,163,61,0.65)';
          ctx.lineWidth = 0.08;
          ctx.strokeRect(b.x + 0.14, b.y + 0.14, b.w - 0.28, b.h - 0.28);
        } else if (b.type === 'shop') {
          /* вывеска */
          var sx = b.side === 'E' ? b.x + b.w - 0.34 : b.side === 'W' ? b.x + 0.16 : b.door.x - 0.65;
          var sy = b.side === 'S' ? b.y + b.h - 0.36 : b.side === 'N' ? b.y + 0.16 : b.door.y - 0.65;
          var sw = (b.side === 'N' || b.side === 'S') ? 1.3 : 0.18;
          var sh = (b.side === 'N' || b.side === 'S') ? 0.18 : 1.3;
          ctx.fillStyle = 'rgba(16,18,24,0.9)';
          ctx.fillRect(sx - 0.06, sy - 0.06, sw + 0.12, sh + 0.12);
          ctx.fillStyle = 'rgba(232,163,61,' + (0.55 + 0.2 * Math.sin(t * 2 + b.id)) + ')';
          ctx.fillRect(sx, sy, sw, sh);
          /* козырёк */
          ctx.fillStyle = 'rgba(90,134,200,0.18)';
          if (b.side === 'N' || b.side === 'S') ctx.fillRect(sx - 0.1, sy + (b.side === 'N' ? sh : -0.35), sw + 0.2, 0.35);
          else ctx.fillRect(sx + (b.side === 'W' ? sw : -0.35), sy - 0.1, 0.35, sh + 0.2);
        }
      }
    },

    /* ---------------- интерьер ---------------- */

    drawIndoor: function (ctx, run, cam) {
      var scene = run.scene;
      var inter = scene.meta && scene.meta.interior;
      var layer = indoorLayer(scene, (inter && inter.props) || scene.props);
      if (layer) {
        ctx.drawImage(layer, 0, 0, layer.width, layer.height, 0, 0, scene.grid.w, scene.grid.h);
      }
      /* рама стен */
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 0.1;
      ctx.strokeRect(0.05, 0.05, scene.grid.w - 0.1, scene.grid.h - 0.1);
      this.drawStairs(ctx, run);
    },

    /* Лестница: ступени, стрелки вверх/вниз и номер этажа. */
    drawStairs: function (ctx, run) {
      var inter = run.scene.meta && run.scene.meta.interior;
      if (!inter || !inter.stairs) return;
      var st = inter.stairs;
      var x = st.x, y = st.y;
      var up = inter.current < inter.levels.length - 1;
      var down = inter.current > 0;
      var pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);

      ctx.fillStyle = PAL.stairs;
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(x, y + 0.86, 1, 0.14);
      /* ступени */
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      for (var s = 1; s <= 3; s++) ctx.fillRect(x + 0.08, y + s * 0.22, 0.84, 0.07);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 0.05;
      ctx.strokeRect(x + 0.04, y + 0.04, 0.92, 0.92);

      /* подсветка, если игрок стоит на лестнице */
      var p = run.player;
      var near = Math.abs(p.x - (x + 0.5)) < 0.9 && Math.abs(p.y - (y + 0.5)) < 0.9;
      if (near) {
        ctx.strokeStyle = 'rgba(232,163,61,' + (0.45 + pulse * 0.35) + ')';
        ctx.lineWidth = 0.07;
        ctx.strokeRect(x + 0.02, y + 0.02, 0.96, 0.96);
      }

      /* стрелки */
      ctx.fillStyle = 'rgba(232,163,61,0.85)';
      ctx.font = 'bold 0.46px monospace';
      ctx.textAlign = 'center';
      var label = '';
      if (up) label += '▲';
      if (down) label += '▼';
      if (label) {
        ctx.fillText(label, x + 0.5, y + (up ? 0.34 : 0.72));
      }
      ctx.font = '0.34px monospace';
      ctx.fillStyle = 'rgba(255,225,180,0.75)';
      ctx.fillText((inter.current + 1) + '→' + (inter.current + 2), x + 0.5, y + 0.94);
      ctx.textAlign = 'left';
    },

    /* ---------------- добыча ---------------- */

    drawLoot: function (ctx, run) {
      if (!run.scene.isIndoor()) return;
      var loot = run.scene.meta.interior.loot;
      var pulse = 0.5 + 0.5 * Math.sin(performance.now() / 320);
      for (var i = 0; i < loot.length; i++) {
        var l = loot[i];
        if (l.taken) continue;
        var cx = l.x + 0.5, cy = l.y + 0.5;
        var s = 0.3;
        ctx.save();
        ctx.translate(cx, cy);
        if (l.item.value >= 100) {
          ctx.strokeStyle = 'rgba(232,163,61,' + (0.22 + pulse * 0.2) + ')';
          ctx.lineWidth = 0.05;
          ctx.beginPath();
          ctx.arc(0, 0, 0.44 + pulse * 0.1, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawLootIcon(ctx, l.item, s, pulse);
        ctx.restore();
      }
    },

    /* Блики добычи поверх тьмы: иначе в тёмной комнате ничего не найти. */
    drawLootGlints: function (ctx, run, cam) {
      if (!run.scene.isIndoor()) return;
      var loot = run.scene.meta.interior.loot;
      var p = run.player;
      var t = performance.now() / 420;
      for (var i = 0; i < loot.length; i++) {
        var l = loot[i];
        if (l.taken) continue;
        var d = Math.hypot(l.x + 0.5 - p.x, l.y + 0.5 - p.y);
        if (d > 11) continue;
        var s = cam.worldToScreen(l.x + 0.5, l.y + 0.5);
        var a = (0.24 + 0.26 * (0.5 + 0.5 * Math.sin(t + i))) * Math.max(0.25, 1 - d / 12);
        var r = 3 + 2 * (0.5 + 0.5 * Math.sin(t * 1.3 + i));
        var g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 3);
        g.addColorStop(0, 'rgba(255,205,120,' + a + ')');
        g.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },

    /* ---------------- люди ---------------- */

    drawNpcs: function (ctx, run) {
      var list = run.scene.npcs;
      var cam = run._cam || TG.app.camera;
      var lvl = run.scene.level || 0;
      var pad = 3;
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        if ((a.level || 0) !== lvl) continue;
        if (a.x < cam.x - cam.w / (2 * cam.zoom) - pad || a.x > cam.x + cam.w / (2 * cam.zoom) + pad) continue;
        if (a.y < cam.y - cam.h / (2 * cam.zoom) - pad || a.y > cam.y + cam.h / (2 * cam.zoom) + pad) continue;

        if (a.down) {
          ctx.fillStyle = 'rgba(70,74,84,0.85)';
          ctx.beginPath();
          ctx.ellipse(a.x, a.y + 0.1, 0.36, 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.beginPath();
          ctx.ellipse(a.x, a.y + 0.18, 0.42, 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        if (a.state === 'sleep') {
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.beginPath();
          ctx.ellipse(a.x, a.y + 0.1, 0.44, 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#c3b8cf';
          ctx.beginPath();
          ctx.ellipse(a.x, a.y, 0.42, 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          ctx.font = '0.34px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('z', a.x + 0.44, a.y - 0.18);
          ctx.textAlign = 'left';
          continue;
        }

        var look = a.dir || { x: 0, y: 1 };
        var body = a.type === 'cop' ? '#3f5a86' : (a.type === 'resident' ? '#8a6a45' : (a.type === 'clerk' ? '#4d6b5a' : '#5a6070'));
        var head = a.type === 'cop' ? '#cbb49a' : (a.type === 'resident' ? '#d2b391' : '#b9b2a8');
        if (a.state === 'flee' || a.state === 'chase') body = a.type === 'cop' ? '#6fa0e8' : '#d9a06a';

        /* тень */
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(a.x, a.y + 0.16, 0.32, 0.15, 0, 0, Math.PI * 2);
        ctx.fill();

        /* ноги/плащ */
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(a.x, a.y + 0.02, 0.27, 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(a.x - look.x * 0.06, a.y + 0.05, 0.2, 0.17, 0, 0, Math.PI * 2);
        ctx.fill();

        /* голова */
        ctx.fillStyle = head;
        ctx.beginPath();
        ctx.arc(a.x + look.x * 0.04, a.y - 0.12, 0.17, 0, Math.PI * 2);
        ctx.fill();
        /* глаза/нос — показывают направление взгляда */
        ctx.fillStyle = 'rgba(12,14,18,0.85)';
        ctx.beginPath();
        ctx.arc(a.x + look.x * 0.17, a.y - 0.12 + look.y * 0.06, 0.055, 0, Math.PI * 2);
        ctx.fill();

        if (a.type === 'cop') {
          /* фуражка */
          ctx.fillStyle = '#2a3c5c';
          ctx.beginPath();
          ctx.arc(a.x + look.x * 0.04, a.y - 0.16, 0.17, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = '#e8c46a';
          ctx.fillRect(a.x - 0.05, a.y - 0.19, 0.1, 0.05);
          /* жетон */
          ctx.fillStyle = 'rgba(232,196,106,0.9)';
          ctx.fillRect(a.x + 0.08, a.y - 0.02, 0.07, 0.07);
        } else if (a.type === 'clerk') {
          /* фартук */
          ctx.fillStyle = 'rgba(96,130,104,0.85)';
          ctx.fillRect(a.x - 0.13, a.y - 0.06, 0.26, 0.22);
        }

        /* индикатор подозрения */
        if (a.suspicion > 0.05 && a.state !== 'chase') {
          var w = 0.72;
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(a.x - w / 2, a.y - 0.66, w, 0.09);
          ctx.fillStyle = a.suspicion > 0.7 ? '#d2453a' : '#e8a33d';
          ctx.fillRect(a.x - w / 2, a.y - 0.66, w * Math.min(1, a.suspicion), 0.09);
        }
        if (a.state === 'chase') {
          ctx.fillStyle = '#d2453a';
          ctx.font = 'bold 0.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('!', a.x, a.y - 0.56);
          ctx.textAlign = 'left';
        }
      }
    },

    drawPlayer: function (ctx, run) {
      var p = run.player;
      var bob = p.sprinting ? Math.sin((p.walkPhase || 0) * 1.6) * 0.04 : 0;
      var crouch = p.crouch;

      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 0.17, crouch ? 0.28 : 0.32, crouch ? 0.13 : 0.15, 0, 0, Math.PI * 2);
      ctx.fill();

      var bodyR = crouch ? 0.23 : 0.27;
      /* плащ */
      ctx.fillStyle = '#2c3646';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + bob, bodyR, bodyR * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      /* капюшон */
      ctx.fillStyle = '#39475c';
      ctx.beginPath();
      ctx.arc(p.x - p.facing.x * 0.03, p.y - 0.09 + bob, bodyR * 0.78, 0, Math.PI * 2);
      ctx.fill();
      /* лицо в тени капюшона */
      ctx.fillStyle = 'rgba(18,20,26,0.85)';
      ctx.beginPath();
      ctx.arc(p.x + p.facing.x * 0.1, p.y - 0.09 + bob, bodyR * 0.45, 0, Math.PI * 2);
      ctx.fill();
      /* шарф */
      ctx.fillStyle = 'rgba(232,163,61,0.9)';
      ctx.beginPath();
      ctx.arc(p.x, p.y + 0.02 + bob, bodyR * 0.82, 0.15, Math.PI - 0.15);
      ctx.fill();

      /* мешок */
      if (p.carryValue > 0) {
        ctx.fillStyle = '#4a4033';
        ctx.beginPath();
        ctx.ellipse(p.x - p.facing.x * 0.2, p.y + 0.12 + bob, 0.19, 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(232,163,61,0.7)';
        ctx.fillRect(p.x - p.facing.x * 0.28, p.y + 0.06 + bob, 0.07, 0.07);
      }

      ctx.strokeStyle = p.crouch ? 'rgba(232,163,61,0.45)' : 'rgba(232,163,61,0.8)';
      ctx.lineWidth = 0.055;
      ctx.beginPath();
      ctx.arc(p.x, p.y + bob, bodyR + 0.06, 0, Math.PI * 2);
      ctx.stroke();
    },

    drawParticles: function (ctx) {
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i];
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size * 0.14, p.size * 0.14);
      }
      ctx.globalAlpha = 1;
    },

    /* ---------------- эффекты ---------------- */

    drawSmoke: function (ctx, run) {
      if (!run.smoke) return;
      var t = Math.max(0, run.smoke.t / 4);
      var r = 3.6 * (1.25 - t * 0.25);
      var g = ctx.createRadialGradient(run.smoke.x, run.smoke.y, 0, run.smoke.x, run.smoke.y, r);
      g.addColorStop(0, 'rgba(190,195,205,' + (0.42 * t) + ')');
      g.addColorStop(0.6, 'rgba(150,155,165,' + (0.24 * t) + ')');
      g.addColorStop(1, 'rgba(140,145,155,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(run.smoke.x, run.smoke.y, r, 0, Math.PI * 2);
      ctx.fill();
    },

    drawAim: function (ctx, run) {
      var t = run.target;
      if (!t) return;
      var any = t.loot ? { x: t.loot.x + 0.5, y: t.loot.y + 0.5 }
        : t.npc ? { x: t.npc.x, y: t.npc.y }
          : t.window ? { x: t.window.x, y: t.window.y }
            : t.building ? { x: t.building.out.x + 0.5, y: t.building.out.y + 0.5 }
              : null;
      if (!any) {
        if (t.kind === 'exit') any = run.player;
        else if (t.kind === 'stairs' && t.stairs) any = { x: t.stairs.x + 0.5, y: t.stairs.y + 0.5 };
        else return;
      }
      var pulse = 0.6 + 0.4 * Math.sin(performance.now() / 220);
      ctx.strokeStyle = 'rgba(255,235,180,' + (0.35 + pulse * 0.3) + ')';
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.arc(any.x, any.y, 0.52 + pulse * 0.08, 0, Math.PI * 2);
      ctx.stroke();
    },

    drawNoise: function (ctx, run) {
      for (var i = 0; i < run.noiseEvents.length; i++) {
        var e = run.noiseEvents[i];
        if (e.scene !== run.scene) continue;
        if (e.level !== undefined && e.level !== (run.scene.level || 0)) continue;
        if (!e.maxLife) continue;
        var prog = 1 - e.life / e.maxLife;
        ctx.strokeStyle = 'rgba(255,220,150,' + (0.35 * (1 - prog)) + ')';
        ctx.lineWidth = 0.08;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 0.3 + prog * e.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    },

    /* Конусы зрения полиции: рейкаст по стенам, геометрия пересчитывается через кадр. */
    drawVisionCones: function (ctx, run, cam) {
      var list = run.scene.npcs;
      var lvl = run.scene.level || 0;
      var frame = (run._frame = (run._frame || 0) + 1);
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        if (a.type !== 'cop' && a.type !== 'resident') continue;
        if (a.down || a.state === 'sleep' || (a.level || 0) !== lvl) continue;
        if (a.x < cam.x - cam.w / cam.zoom - 4 || a.x > cam.x + cam.w / cam.zoom + 4) continue;
        if (a.y < cam.y - cam.h / cam.zoom - 4 || a.y > cam.y + cam.h / cam.zoom + 4) continue;

        var alert = a.state === 'chase';
        var alpha = alert ? 0.16 : (a.suspicion > 0.3 ? 0.10 : 0.05);
        var range = (a.type === 'cop' ? TG.VIEW.copRange : TG.VIEW.range) * (alert ? 1.1 : 1);
        var rays = 16;

        if (!a._cone || frame % 3 === 0) {
          var base = Math.atan2(a.dir.y, a.dir.x);
          var pts = [];
          for (var k = 0; k <= rays; k++) {
            var ang = base - TG.VIEW.halfAngle + (k / rays) * TG.VIEW.halfAngle * 2;
            var dx = Math.cos(ang), dy = Math.sin(ang);
            var dist = 0.4;
            while (dist < range) {
              var tx = a.x + dx * dist, ty = a.y + dy * dist;
              if (a.grid.isOpaque(Math.floor(tx), Math.floor(ty))) break;
              dist += 0.34;
            }
            pts.push([a.x + dx * dist, a.y + dy * dist]);
          }
          a._cone = { pts: pts, x: a.x, y: a.y };
        }

        ctx.beginPath();
        var s = cam.worldToScreen(a._cone.x, a._cone.y);
        ctx.moveTo(s.x, s.y);
        for (var j = 0; j < a._cone.pts.length; j++) {
          var pt = cam.worldToScreen(a._cone.pts[j][0], a._cone.pts[j][1]);
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        ctx.fillStyle = alert ? 'rgba(210,69,58,' + alpha + ')' : 'rgba(210,120,90,' + alpha + ')';
        ctx.fill();
      }
    },

    /* ---------------- свет ---------------- */

    drawLightOverlay: function (ctx, run, cam) {
      var lc = cam.lightCtx;
      if (!lc) return;
      var w = cam.canvas.width, h = cam.canvas.height;
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.clearRect(0, 0, w, h);
      var indoor = run.scene.isIndoor();
      var darkness = indoor ? 0.60 : 0.74;
      lc.fillStyle = indoor ? 'rgba(6,5,9,' + darkness + ')' : 'rgba(5,8,17,' + darkness + ')';
      lc.fillRect(0, 0, w, h);

      lc.globalCompositeOperation = 'destination-out';
      var lamps = run.scene.lamps;
      var dpr = cam.dpr, z = cam.zoom;
      var t = performance.now() / 1000;
      for (var i = 0; i < lamps.length; i++) {
        var lamp = lamps[i];
        var sp = cam.worldToScreen(lamp.x, lamp.y);
        var flick = 1;
        if (!indoor) flick = 0.93 + 0.07 * Math.sin(t * 5 + lamp.x * 3.1);
        var r = lamp.r * z * flick;
        if (sp.x + r < 0 || sp.y + r < 0 || sp.x - r > cam.w || sp.y - r > cam.h) continue;
        var grad = lc.createRadialGradient(sp.x * dpr, sp.y * dpr, 0, sp.x * dpr, sp.y * dpr, r * dpr);
        grad.addColorStop(0, 'rgba(255,255,255,0.92)');
        grad.addColorStop(0.45, 'rgba(255,255,255,0.62)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        lc.fillStyle = grad;
        lc.beginPath();
        lc.arc(sp.x * dpr, sp.y * dpr, r * dpr, 0, Math.PI * 2);
        lc.fill();
      }

      /* окна внутри дома дают холодный свет */
      if (indoor) {
        var wins = run.scene.meta.interior.windows || [];
        for (var wi = 0; wi < wins.length; wi++) {
          var wn = wins[wi];
          var wsp = cam.worldToScreen(wn.x + 0.5, wn.y + 0.5);
          var wr = 2.6 * z;
          if (wsp.x + wr < 0 || wsp.y + wr < 0 || wsp.x - wr > cam.w || wsp.y - wr > cam.h) continue;
          var wg = lc.createRadialGradient(wsp.x * dpr, wsp.y * dpr, 0, wsp.x * dpr, wsp.y * dpr, wr * dpr);
          wg.addColorStop(0, 'rgba(255,255,255,0.5)');
          wg.addColorStop(1, 'rgba(255,255,255,0)');
          lc.fillStyle = wg;
          lc.beginPath();
          lc.arc(wsp.x * dpr, wsp.y * dpr, wr * dpr, 0, Math.PI * 2);
          lc.fill();
        }
      }

      /* вокруг игрока всегда немного света — иначе в темноте не видно себя */
      var ps = cam.worldToScreen(run.player.x, run.player.y);
      var pr = (indoor ? 3.2 : 2.6) * z;
      var pg = lc.createRadialGradient(ps.x * dpr, ps.y * dpr, 0, ps.x * dpr, ps.y * dpr, pr * dpr);
      pg.addColorStop(0, 'rgba(255,255,255,0.55)');
      pg.addColorStop(0.6, 'rgba(255,255,255,0.22)');
      pg.addColorStop(1, 'rgba(255,255,255,0)');
      lc.fillStyle = pg;
      lc.beginPath();
      lc.arc(ps.x * dpr, ps.y * dpr, pr * dpr, 0, Math.PI * 2);
      lc.fill();
      lc.globalCompositeOperation = 'source-over';

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(cam.lightCanvas, 0, 0);

      /* тёплые пятна поверх тьмы */
      ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      for (var j = 0; j < lamps.length; j++) {
        var lp = lamps[j];
        var p2 = cam.worldToScreen(lp.x, lp.y);
        var rr = lp.r * z * 0.8;
        if (p2.x + rr < 0 || p2.y + rr < 0 || p2.x - rr > cam.w || p2.y - rr > cam.h) continue;
        var g2 = ctx.createRadialGradient(p2.x, p2.y, 0, p2.x, p2.y, rr);
        g2.addColorStop(0, indoor ? 'rgba(255,196,110,0.16)' : 'rgba(255,186,96,0.20)');
        g2.addColorStop(0.6, 'rgba(255,170,80,0.05)');
        g2.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, rr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },

    /* Ночная цветокоррекция: холодные тени, тёплые источники. */
    drawGrade: function (ctx, cam) {
      ctx.save();
      ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
      var g = ctx.createLinearGradient(0, 0, 0, cam.h);
      g.addColorStop(0, 'rgba(26,38,72,0.16)');
      g.addColorStop(0.55, 'rgba(10,14,26,0.04)');
      g.addColorStop(1, 'rgba(4,6,12,0.26)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cam.w, cam.h);
      ctx.restore();
    },

    drawVignette: function (ctx, cam) {
      var g = ctx.createRadialGradient(cam.w / 2, cam.h / 2, Math.min(cam.w, cam.h) * 0.32,
        cam.w / 2, cam.h / 2, Math.max(cam.w, cam.h) * 0.76);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.66)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cam.w, cam.h);
    },

    drawHomeHint: function (ctx, run, cam) {
      if (run.scene.isIndoor() || run.player.carryValue <= 0) return;
      var sh = run.city.shelter.out;
      var s = cam.worldToScreen(sh.x + 0.5, sh.y + 0.5);
      if (s.x > 60 && s.x < cam.w - 60 && s.y > 60 && s.y < cam.h - 60) return;
      var cx = cam.w / 2, cy = cam.h / 2;
      var a = Math.atan2(s.y - cy, s.x - cx);
      var px = cx + Math.cos(a) * (cam.w / 2 - 54);
      var py = cy + Math.sin(a) * (cam.h / 2 - 54);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(232,163,61,0.85)';
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(232,163,61,0.85)';
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('домой', px, py + 28);
      ctx.textAlign = 'left';
    }
  };

  /* ---------------- иконки добычи ---------------- */

  function drawLootIcon(ctx, item, s, pulse) {
    var kind = item.kind;
    if (item.isCode) {
      ctx.fillStyle = 'rgba(206,226,248,0.92)';
      ctx.fillRect(-s * 0.8, -s, s * 1.6, s * 2);
      ctx.fillStyle = 'rgba(70,110,160,0.8)';
      for (var l = 0; l < 3; l++) ctx.fillRect(-s * 0.5, -s * 0.55 + l * s * 0.5, s, s * 0.2);
      ctx.strokeStyle = 'rgba(140,200,255,' + (0.5 + pulse * 0.4) + ')';
      ctx.lineWidth = 0.04;
      ctx.strokeRect(-s * 0.8, -s, s * 1.6, s * 2);
      return;
    }
    switch (kind) {
      case 'wallet':
        ctx.fillStyle = '#8a5a34';
        ctx.fillRect(-s, -s * 0.7, s * 2, s * 1.4);
        ctx.fillStyle = '#5f3c22';
        ctx.fillRect(-s, s * 0.2, s * 2, s * 0.5);
        ctx.fillStyle = '#e8c46a';
        ctx.fillRect(s * 0.2, -s * 0.2, s * 0.35, s * 0.35);
        break;
      case 'phone':
        ctx.fillStyle = '#20242c';
        ctx.fillRect(-s * 0.55, -s, s * 1.1, s * 2);
        ctx.fillStyle = 'rgba(120,190,235,' + (0.65 + pulse * 0.3) + ')';
        ctx.fillRect(-s * 0.4, -s * 0.75, s * 0.8, s * 1.5);
        break;
      case 'watch':
        ctx.fillStyle = '#3a3f48';
        ctx.fillRect(-s * 0.25, -s, s * 0.5, s * 2);
        ctx.fillStyle = '#e8c46a';
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a2e36';
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'cash':
        ctx.fillStyle = '#5f8a52';
        ctx.fillRect(-s, -s * 0.6, s * 2, s * 0.5);
        ctx.fillStyle = '#74a564';
        ctx.fillRect(-s * 0.85, -s * 0.05, s * 1.7, s * 0.5);
        ctx.fillStyle = '#3d5f36';
        ctx.fillRect(-s * 0.5, s * 0.1, s, s * 0.2);
        break;
      case 'silver':
        ctx.fillStyle = '#b9c2cc';
        ctx.beginPath();
        ctx.ellipse(-s * 0.35, -s * 0.3, s * 0.35, s * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-s * 0.2, 0, s * 0.22, s * 0.9);
        ctx.fillStyle = '#98a2ae';
        ctx.beginPath();
        ctx.ellipse(s * 0.4, -s * 0.35, s * 0.32, s * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'tv':
        ctx.fillStyle = '#2b3038';
        ctx.fillRect(-s, -s * 0.8, s * 2, s * 1.4);
        ctx.fillStyle = 'rgba(110,170,210,0.75)';
        ctx.fillRect(-s * 0.8, -s * 0.6, s * 1.6, s * 1);
        break;
      case 'goods':
        ctx.fillStyle = '#8a6c45';
        ctx.fillRect(-s * 0.8, -s * 0.7, s * 1.6, s * 1.4);
        ctx.fillStyle = '#a98757';
        ctx.fillRect(-s * 0.8, -s * 0.7, s * 1.6, s * 0.35);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(-s * 0.12, -s * 0.7, s * 0.24, s * 1.4);
        break;
      case 'register':
        ctx.fillStyle = '#3b4049';
        ctx.fillRect(-s, -s * 0.8, s * 2, s * 1.5);
        ctx.fillStyle = '#d8c07a';
        ctx.fillRect(-s * 0.7, -s * 0.6, s * 1.4, s * 0.45);
        ctx.fillStyle = '#25292f';
        ctx.fillRect(-s * 0.7, s * 0.1, s * 1.4, s * 0.45);
        break;
      case 'safe':
        ctx.fillStyle = '#31363f';
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.fillStyle = '#4d5560';
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8c46a';
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#171a20';
        ctx.fillRect(-s * 0.06, -s * 0.7, s * 0.12, s * 0.3);
        break;
      case 'art':
        ctx.fillStyle = '#7a5a34';
        ctx.fillRect(-s * 0.9, -s * 0.75, s * 1.8, s * 1.5);
        ctx.fillStyle = '#b46a58';
        ctx.fillRect(-s * 0.65, -s * 0.5, s * 1.3, s * 1);
        ctx.fillStyle = 'rgba(255,240,210,0.5)';
        ctx.fillRect(-s * 0.4, -s * 0.3, s * 0.5, s * 0.5);
        break;
      case 'jewel':
        ctx.fillStyle = 'rgba(110,220,235,' + (0.75 + pulse * 0.25) + ')';
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.8, -s * 0.2);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.8, -s * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(-s * 0.2, -s * 0.6, s * 0.35, s * 0.35);
        break;
      default:
        ctx.fillStyle = 'rgba(232,163,61,' + (0.6 + pulse * 0.35) + ')';
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s, 0);
        ctx.closePath();
        ctx.fill();
    }
  }

  TG.Camera = Camera;
  TG.Render = Render;
  TG.COLORS = COLORS;

})(typeof globalThis !== 'undefined' ? globalThis : this);
