/* ============================================================
   ENTITIES v9 — PIXEL ART rendering
   Квадратные частицы, чанковые контуры, без градиентов
   ============================================================ */

function Particle(x, y, vx, vy, life, color, size) {
  this.x = x; this.y = y; this.vx = vx; this.vy = vy;
  this.life = life; this.maxLife = life;
  this.color = color; this.size = size || 3; this.dead = false;
  this.drag = 0.94;
  this.additive = false;
}
Particle.prototype.update = function (dt) {
  this.x += this.vx * dt; this.y += this.vy * dt;
  var d = Math.pow(this.drag, dt * 60);
  this.vx *= d; this.vy *= d;
  this.life -= dt;
  if (this.life <= 0) this.dead = true;
};
Particle.prototype.draw = function (c) {
  var a = this.life / this.maxLife;
  if (a > 1) a = 1;
  c.globalAlpha = a;
  if (this.additive) c.globalCompositeOperation = 'lighter';
  c.fillStyle = this.color;
  // PIXEL ART: квадратные частицы
  var s = Math.max(2, Math.ceil(this.size * (0.5 + a * 0.5)));
  c.fillRect(Math.floor(this.x - s/2), Math.floor(this.y - s/2), s, s);
  if (this.additive) c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
};

function RingParticle(x, y, maxR, life, color, width) {
  this.x = x; this.y = y; this.r = 4; this.maxR = maxR;
  this.life = life; this.maxLife = life;
  this.color = color; this.width = width || 3; this.dead = false;
  this.additive = false;
}
RingParticle.prototype.update = function (dt) {
  this.life -= dt;
  var t = 1 - this.life / this.maxLife;
  this.r = this.maxR * (1 - Math.pow(1 - t, 3));
  if (this.life <= 0) this.dead = true;
};
RingParticle.prototype.draw = function (c) {
  var a = this.life / this.maxLife;
  if (a > 1) a = 1;
  c.globalAlpha = a * 0.85;
  if (this.additive) c.globalCompositeOperation = 'lighter';
  c.strokeStyle = this.color;
  c.lineWidth = Math.max(1, Math.floor(this.width * a + 0.5));
  c.beginPath(); c.arc(this.x, this.y, this.r, 0, 6.2832); c.stroke();
  if (this.additive) c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
};

function Projectile(x, y, angle, speed, damage, opts) {
  opts = opts || {};
  this.x = x; this.y = y;
  this.vx = Math.cos(angle) * speed;
  this.vy = Math.sin(angle) * speed;
  this.speed = speed;
  this.damage = damage;
  this.life = opts.life || 1.5;
  this.radius = opts.radius || 5;
  this.color = opts.color || '#8ad4ff';
  this.pierce = opts.pierce || 0;
  this.hitSet = [];
  this.knockback = opts.knockback || 0;
  this.burn = opts.burn || 0;
  this.shock = opts.shock || 0;
  this.slowFactor = opts.slowFactor || 0;
  this.slowDuration = opts.slowDuration || 0;
  this.dead = false;
  this._trailTimer = 0;
  this.isFireball = false;
  this.target = null;
  this.homing = 0;
  this.pulse = 0;
  this.isFrost = false;
}
Projectile.prototype.update = function (dt) {
  if (this.homing > 0 && this.target && !this.target.dead) {
    var desired = Math.atan2(this.target.y - this.y, this.target.x - this.x);
    var current = Math.atan2(this.vy, this.vx);
    var diff = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
    var maxTurn = this.homing * dt;
    var turn = diff < -maxTurn ? -maxTurn : (diff > maxTurn ? maxTurn : diff);
    var newAngle = current + turn;
    this.vx = Math.cos(newAngle) * this.speed;
    this.vy = Math.sin(newAngle) * this.speed;
  }
  this.x += this.vx * dt; this.y += this.vy * dt;
  this.life -= dt;
  this.pulse += dt * 12;
  if (this.life <= 0) this.dead = true;
};
Projectile.prototype.hasHit = function (e) {
  for (var i = 0; i < this.hitSet.length; i++) if (this.hitSet[i] === e) return true;
  return false;
};
Projectile.prototype.draw = function (c) {
  if (this.isFireball) {
    var s = this.radius;
    // PIXEL ART: свечение из кеша + квадратное ядро
    c.save();
    c.globalCompositeOperation = 'lighter';
    Sprites.drawGlow(c, this.x, this.y, this.radius * 3, '#ff7a3c', 0.6);
    c.globalCompositeOperation = 'source-over';
    // Квадратное ядро с чёрным контуром
    var outer = s + 2;
    c.fillStyle = '#000';
    c.fillRect(Math.floor(this.x - outer), Math.floor(this.y - outer), outer * 2, outer * 2);
    c.fillStyle = '#ffd166';
    c.fillRect(Math.floor(this.x - s), Math.floor(this.y - s), s * 2, s * 2);
    c.fillStyle = '#fff7e0';
    c.fillRect(Math.floor(this.x - s/2), Math.floor(this.y - s/2), s, s);
    c.restore();
    return;
  }
  if (this.isFrost) {
    var sf = this.radius;
    c.save();
    c.globalCompositeOperation = 'lighter';
    Sprites.drawGlow(c, this.x, this.y, this.radius * 2.4, '#a0e0ff', 0.6);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000';
    c.fillRect(Math.floor(this.x - sf - 1), Math.floor(this.y - sf - 1), sf * 2 + 2, sf * 2 + 2);
    c.fillStyle = '#a0e0ff';
    c.fillRect(Math.floor(this.x - sf), Math.floor(this.y - sf), sf * 2, sf * 2);
    c.fillStyle = '#e0f4ff';
    c.fillRect(Math.floor(this.x - sf/2), Math.floor(this.y - sf/2), sf, sf);
    c.restore();
    return;
  }
  // Обычный снаряд — маленький квадрат
  var ss = this.radius;
  c.save();
  c.globalCompositeOperation = 'lighter';
  Sprites.drawGlow(c, this.x, this.y, this.radius * 2.2, this.color, 0.5);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  c.fillRect(Math.floor(this.x - ss - 1), Math.floor(this.y - ss - 1), ss * 2 + 2, ss * 2 + 2);
  c.fillStyle = this.color;
  c.fillRect(Math.floor(this.x - ss), Math.floor(this.y - ss), ss * 2, ss * 2);
  c.fillStyle = '#fff';
  c.fillRect(Math.floor(this.x - ss/2), Math.floor(this.y - ss/2), ss, ss);
  c.restore();
};

function EnemyProjectile(x, y, vx, vy, damage, opts) {
  opts = opts || {};
  this.x = x; this.y = y;
  this.vx = vx; this.vy = vy;
  this.damage = damage;
  this.life = opts.life || 3;
  this.radius = opts.radius || 7;
  this.color = opts.color || '#ff3355';
  this.dead = false;
  this.pulse = 0;
  /* Визуальный стиль снаряда: square (по умолчанию), orb, shard */
  this.style = opts.style || 'square';
  /* Наведение на цель (для медленных шаров боссов) */
  this.homing = opts.homing || 0;
  this.target = opts.target || null;
}
EnemyProjectile.prototype.update = function (dt) {
  if (this.homing > 0 && this.target && !this.target.dead) {
    var speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    var desired = Math.atan2(this.target.y - this.y, this.target.x - this.x);
    var current = Math.atan2(this.vy, this.vx);
    var diff = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
    var maxTurn = this.homing * dt;
    var turn = diff < -maxTurn ? -maxTurn : (diff > maxTurn ? maxTurn : diff);
    var na = current + turn;
    this.vx = Math.cos(na) * speed;
    this.vy = Math.sin(na) * speed;
  }
  this.x += this.vx * dt; this.y += this.vy * dt;
  this.life -= dt; this.pulse += dt * 10;
  if (this.life <= 0) this.dead = true;
};
EnemyProjectile.prototype.draw = function (c) {
  var s = this.radius * (1 + Math.sin(this.pulse) * 0.07);
  c.save();
  c.globalCompositeOperation = 'lighter';
  Sprites.drawGlow(c, this.x, this.y, this.radius * 2.8, this.color, 0.55);
  c.globalCompositeOperation = 'source-over';

  if (this.style === 'orb') {
    c.fillStyle = '#000';
    c.beginPath(); c.arc(this.x, this.y, s + 1.5, 0, 6.2832); c.fill();
    c.fillStyle = this.color;
    c.beginPath(); c.arc(this.x, this.y, s, 0, 6.2832); c.fill();
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(this.x - s * 0.28, this.y - s * 0.28, Math.max(1.5, s * 0.4), 0, 6.2832); c.fill();
  } else if (this.style === 'shard') {
    c.translate(this.x, this.y);
    c.rotate(Math.atan2(this.vy, this.vx) + Math.PI / 4);
    c.fillStyle = '#000';
    c.fillRect(Math.floor(-s - 1), Math.floor(-s - 1), s * 2 + 2, s * 2 + 2);
    c.fillStyle = this.color;
    c.fillRect(Math.floor(-s), Math.floor(-s), s * 2, s * 2);
    c.fillStyle = '#fff';
    c.fillRect(Math.floor(-s * 0.45), Math.floor(-s * 0.45), s * 0.9, s * 0.9);
  } else {
    c.fillStyle = '#000';
    c.fillRect(Math.floor(this.x - s - 1), Math.floor(this.y - s - 1), s * 2 + 2, s * 2 + 2);
    c.fillStyle = this.color;
    c.fillRect(Math.floor(this.x - s), Math.floor(this.y - s), s * 2, s * 2);
    c.fillStyle = '#fff';
    c.fillRect(Math.floor(this.x - s/2), Math.floor(this.y - s/2), s, s);
  }
  c.restore();
};

/* ================= ЗОНЫ ОПАСНОСТИ АРЕНЫ =================
   Лужи, кольца, стены огня и рунные круги. В отличие от снарядов,
   они меняют саму арену: стоять на месте больше нельзя. */
function HazardZone(x, y, opts) {
  opts = opts || {};
  this.x = x; this.y = y;
  this.kind = opts.kind || 'pool';       /* pool | ring | wall | rune */
  this.radius = opts.radius || 90;
  this.innerRadius = opts.innerRadius || 0;
  this.angle = opts.angle || 0;
  this.length = opts.length || 0;
  this.width = opts.width || 30;
  this.dps = opts.dps || 0;
  this.life = opts.life || 3.5;
  this.maxLife = this.life;
  this.warn = opts.warn || 0.8;
  this.maxWarn = this.warn > 0 ? this.warn : 1;
  this.color = opts.color || '#ff3355';
  this.colorDark = opts.colorDark || '#5a1020';
  this.name = opts.name || 'Опасная зона';
  this.icon = opts.icon || '☠';
  this.tick = 0.15;
  this.t = 0;
  this.dead = false;
}
HazardZone.prototype.contains = function (px, py, pr) {
  pr = pr || 0;
  var dx = px - this.x, dy = py - this.y;
  if (this.kind === 'wall') {
    var ca = Math.cos(this.angle), sa = Math.sin(this.angle);
    var along = dx * ca + dy * sa;
    var half = this.length / 2;
    if (along < -half - pr || along > half + pr) return false;
    var perp = Math.abs(dx * sa - dy * ca);
    return perp < this.width / 2 + pr * 0.7;
  }
  var d = Math.sqrt(dx * dx + dy * dy);
  if (this.innerRadius > 0) {
    return d > this.innerRadius - pr * 0.5 && d < this.radius + pr * 0.7;
  }
  return d < this.radius + pr * 0.7;
};
HazardZone.prototype.update = function (dt, p) {
  this.t += dt;
  this.life -= dt;
  if (this.life <= 0) { this.dead = true; return 0; }
  if (this.warn > 0) { this.warn -= dt; return 0; }
  if (this.dps <= 0 || !p || p.dead) return 0;
  this.tick -= dt;
  if (this.tick > 0) return 0;
  this.tick = 0.4;
  if (!this.contains(p.x, p.y, p.radius)) return 0;
  var before = p.hp;
  p.hurt(this.dps * 0.4);
  var dealt = before - p.hp;
  return dealt > 0 ? dealt : 0;
};
HazardZone.prototype.draw = function (c) {
  var a = Utils.clamp(this.life / Math.min(0.8, this.maxLife), 0, 1);
  var alpha = a * (this.warn > 0 ? 0.30 : 0.42);
  var pulse = 0.75 + Math.sin(this.t * 5) * 0.25;
  c.save();

  if (this.warn > 0) {
    /* Телеграф: контур растёт и мигает — есть время уйти */
    var wf = 1 - this.warn / this.maxWarn;
    c.globalAlpha = 0.35 + Math.sin(this.t * 22) * 0.2 + wf * 0.2;
    c.strokeStyle = this.color;
    c.lineWidth = 2;
    c.setLineDash([9, 7]);
    c.beginPath();
    if (this.kind === 'wall') {
      c.save();
      c.translate(this.x, this.y);
      c.rotate(this.angle);
      c.rect(-this.length / 2, -this.width / 2, this.length, this.width);
      c.restore();
    } else {
      c.arc(this.x, this.y, this.radius * (0.35 + wf * 0.65), 0, 6.2832);
    }
    c.stroke();
    c.setLineDash([]);
    /* Тонкий превью-контур реального размера */
    c.globalAlpha = 0.16;
    c.beginPath();
    if (this.kind === 'wall') {
      c.save(); c.translate(this.x, this.y); c.rotate(this.angle);
      c.rect(-this.length / 2, -this.width / 2, this.length, this.width);
      c.restore();
    } else {
      c.arc(this.x, this.y, this.radius, 0, 6.2832);
    }
    c.fillStyle = this.color;
    c.fill();
    c.restore();
    return;
  }

  c.globalAlpha = alpha * pulse;
  c.fillStyle = this.color;
  c.beginPath();
  if (this.kind === 'wall') {
    c.save(); c.translate(this.x, this.y); c.rotate(this.angle);
    c.rect(-this.length / 2, -this.width / 2, this.length, this.width);
    c.restore();
  } else if (this.kind === 'ring') {
    c.arc(this.x, this.y, this.radius, 0, 6.2832);
    if (this.innerRadius > 0) c.arc(this.x, this.y, this.innerRadius, 0, 6.2832, true);
  } else {
    c.arc(this.x, this.y, this.radius, 0, 6.2832);
  }
  c.fill();

  c.globalAlpha = Math.min(1, alpha * 2.2);
  c.strokeStyle = this.color;
  c.lineWidth = 2;
  c.beginPath();
  if (this.kind === 'wall') {
    c.save(); c.translate(this.x, this.y); c.rotate(this.angle);
    c.rect(-this.length / 2, -this.width / 2, this.length, this.width);
    c.restore();
  } else if (this.kind === 'ring') {
    c.arc(this.x, this.y, this.radius, 0, 6.2832);
    if (this.innerRadius > 0) c.arc(this.x, this.y, this.innerRadius, 0, 6.2832, true);
  } else {
    c.arc(this.x, this.y, this.radius, 0, 6.2832);
  }
  c.stroke();

  /* Рунный круг: вращающиеся знаки по периметру */
  if (this.kind === 'rune') {
    c.globalAlpha = Math.min(1, alpha * 2.6);
    c.fillStyle = this.color;
    c.font = 'bold 11px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    var glyphs = ['✦', '✧', '◆', '◇'];
    for (var i = 0; i < 6; i++) {
      var ga = this.t * 0.9 + (i / 6) * 6.2832;
      c.fillText(glyphs[i % glyphs.length],
        this.x + Math.cos(ga) * this.radius * 0.82,
        this.y + Math.sin(ga) * this.radius * 0.82);
    }
  }
  c.restore();
};

function Pickup(x, y, type, value) {
  this.x = x; this.y = y; this.type = type; this.value = value || 1;
  this.r = 7; this.dead = false;
  this.t = Math.random() * 6.28; this.life = 14;
}
Pickup.prototype.update = function (dt, p) {
  this.t += dt * 3; this.life -= dt;
  if (this.life <= 0) this.dead = true;
  var d = Math.sqrt((this.x - p.x) * (this.x - p.x) + (this.y - p.y) * (this.y - p.y));
  if (d < 110) {
    var a = Math.atan2(p.y - this.y, p.x - this.x);
    var pull = 420 * dt * (1 - d / 110);
    this.x += Math.cos(a) * pull;
    this.y += Math.sin(a) * pull;
  }
  if (d < p.radius + this.r) { this.dead = true; return true; }
  return false;
};
Pickup.prototype.draw = function (c) {
  var bob = Math.floor(Math.sin(this.t) * 2);
  var col, sym;
  if (this.type === 'hp') { col = '#4ce39a'; sym = '♥'; }
  else if (this.type === 'mana') { col = '#4d9dff'; sym = '✦'; }
  else { col = '#ffc857'; sym = '◆'; }
  c.save();
  c.globalAlpha = this.life < 2 ? (0.3 + 0.7 * Math.abs(Math.sin(this.life * 10))) : 1;
  // PIXEL: свечение + квадрат
  c.globalCompositeOperation = 'lighter';
  Sprites.drawGlow(c, this.x, this.y + bob, this.r * 2.4, col, 0.35);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  c.fillRect(Math.floor(this.x - this.r - 1), Math.floor(this.y + bob - this.r - 1), this.r * 2 + 2, this.r * 2 + 2);
  c.fillStyle = col;
  c.fillRect(Math.floor(this.x - this.r), Math.floor(this.y + bob - this.r), this.r * 2, this.r * 2);
  c.fillStyle = '#0a0714';
  c.font = 'bold 10px sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(sym, this.x, this.y + bob + 0.5);
  c.restore();
};

/* ================= ВРАГИ ================= */
function Enemy(x, y, typeKey, wave, isElite) {
  var base = ENEMY_TYPES[typeKey];
  this.type = typeKey; this.base = base;
  this.role = base.role || 'chaser';

  /* Кривая: до 20-й волны линейная, дальше экспоненциальная — иначе
     мультипликативный билд игрока обгоняет врагов и забег провисает. */
  var hpScale = (wave <= 20)
    ? 1 + (wave - 1) * 0.26
    : (1 + 19 * 0.26) * Math.pow(1.15, wave - 20);
  var spScale = 1 + (wave - 1) * 0.045;

  this.maxHp = Math.round(base.hp * hpScale);
  this.speed = base.speed * Math.min(spScale, 1.9);
  this.damage = base.damage * (1 + (wave - 1) * 0.13);
  this.radius = base.radius;
  this.xp = base.xp;
  this.wave = wave;
  this.isElite = !!isElite;
  this.affix = null;
  if (this.isElite) {
    this.maxHp = Math.round(this.maxHp * 2.8);
    this.damage *= 1.7;
    this.xp = Math.round(this.xp * 4);
    this.radius *= 1.18;
    /* Аффикс элиты: стабильный выбор из пула */
    var keys = ['shield', 'venom', 'berserk', 'swift'];
    this.affix = keys[Math.floor(Math.random() * keys.length)];
    if (this.affix === 'shield') this.maxHp = Math.round(this.maxHp * 1.6);
    if (this.affix === 'swift') this.speed *= 1.45;
  }
  this.hp = this.maxHp;
  this.x = x; this.y = y;
  this.dead = false;
  this.isBoss = false;

  /* Поведение по роли */
  this.aiTimer = 0.5 + Math.random() * 1.5;
  this.chargeState = 0;
  this.chargeAngle = 0;
  this.chargeCd = 3 + Math.random() * 2;
  this.teleportCd = 4 + Math.random() * 2;
  this.auraTimer = 0;

  this.slowTimer = 0; this.slowFactor = 1;
  this.burnTimer = 0; this.burnDps = 0;
  this.poisonTimer = 0; this.poisonDps = 0;
  this.shockTimer = 0; this.shockDps = 0;
  this.vulnTimer = 0; this.vulnMul = 1;
  this.auraShield = 0;
  this.stunTimer = 0;
  this.reactCd = 0;
  this.hitFlash = 0;
  this.knockVx = 0; this.knockVy = 0;
  this.wobble = Math.random() * 6.28; this.t = 0;
  this._touchCd = 0;
  this._emitTimer = 0;
}
Enemy.prototype.applySlow = function (f, d) {
  var react = this._react('ice');
  if (f < this.slowFactor || this.slowTimer <= 0) this.slowFactor = f;
  this.slowTimer = Math.max(this.slowTimer, d);
  if (react) this._resolve(react);
};
Enemy.prototype.applyBurn = function (dps, d) {
  var react = this._react('fire');
  this.burnDps = Math.max(this.burnDps, dps);
  this.burnTimer = Math.max(this.burnTimer, d);
  if (react) this._resolve(react);
};
Enemy.prototype.applyPoison = function (dps, d) {
  var react = this._react('poison');
  this.poisonDps = Math.max(this.poisonDps, dps);
  this.poisonTimer = Math.max(this.poisonTimer, d);
  if (react) this._resolve(react);
};
Enemy.prototype.applyShock = function (dps, d) {
  var react = this._react('shock');
  this.shockDps = Math.max(this.shockDps, dps);
  this.shockTimer = Math.max(this.shockTimer, d);
  if (react) this._resolve(react);
};
Enemy.prototype.applyFragile = function (mul, dur) {
  this.vulnMul = Math.max(this.vulnMul, mul);
  this.vulnTimer = Math.max(this.vulnTimer, dur);
};
Enemy.prototype.incomingMul = function () {
  return this.vulnTimer > 0 ? this.vulnMul : 1;
};

/* Аура акол ита: союзники в 130px получают +30% брони (входящий урон ×0.7) */
Enemy.prototype._applyAura = function (enemies) {
  if (!enemies) return;
  for (var i = 0; i < enemies.length; i++) {
    var o = enemies[i];
    if (o === this || o.dead) continue;
    var dx = o.x - this.x, dy = o.y - this.y;
    if (dx * dx + dy * dy < 130 * 130) {
      o.auraShield = 1.0;
    }
  }
};

/* Тернии реликвии: враг получает урон при касании игрока */
Enemy.prototype.contactDamage = function (p) {
  if (!p) return 0;
  var dmg = 0;
  if (p.relicThorn) dmg += p.relicThorn;
  if (this.affix === 'venom' && p.poisonResist !== true) {
    this.applyPoison(this.damage * 0.2, 2.5);
  }
  return dmg;
};

/* Какой статус реагирует на приходящий элемент. null — реакции нет. */
Enemy.prototype._react = function (el) {
  if (this.reactCd > 0) return null;
  var fire = this.burnTimer > 0, ice = this.slowTimer > 0;
  var poison = this.poisonTimer > 0;
  if (el === 'ice' && fire) return 'steam';
  if (el === 'fire' && ice) return 'shatter';
  if (el === 'fire' && poison) return 'toxic';
  if (el === 'poison' && fire) return 'toxic';
  if (el === 'shock' && ice) return 'fragile';
  if (el === 'shock' && fire) return 'plasma';
  return null;
};

Enemy.prototype._resolve = function (kind) {
  this.reactCd = 0.35;
  var wave = this.wave || 1;
  var dmg = 0, radius = 0;
  if (kind === 'shatter') {
    dmg = 15 + wave * 3;
    this.slowTimer = 0; this.slowFactor = 1;
  } else if (kind === 'steam') {
    dmg = 18 + wave * 3;
    radius = 70;
    this.burnTimer = 0; this.burnDps = 0;
  } else if (kind === 'toxic') {
    dmg = 14 + wave * 2;
    radius = 90;
    this.burnTimer = 0; this.burnDps = 0;
    this.poisonTimer = 0; this.poisonDps = 0;
  } else if (kind === 'fragile') {
    this.applyFragile(1.4, 3);
  } else if (kind === 'plasma') {
    dmg = 22 + wave * 4;
    this.burnTimer = 0; this.burnDps = 0;
  }
  if (typeof Game !== 'undefined' && Game.onReaction) {
    Game.onReaction(this, kind, dmg, radius);
  }
};

Enemy.prototype.knockback = function (angle, force) {
  if (this.isBoss) force *= 0.3;
  else if (this.isElite) force *= 0.6;
  this.knockVx += Math.cos(angle) * force;
  this.knockVy += Math.sin(angle) * force;
};
Enemy.prototype.hurt = function (dmg) {
  dmg *= this.incomingMul();
  if (this.auraShield > 0) dmg *= 0.7;
  this.hp -= dmg;
  this.hitFlash = 0.12;
  if (this.hp <= 0) {
    this.dead = true;
    this._killedByHit = true;
  }
  return dmg;
};

/* Криомант: замедлённый враг ниже порога разбивается насмерть.
   Порог даёт шанс «добить» танка, не тратя ещё десять секунд DPS. */
Enemy.prototype.freezeExecute = function (threshold) {
  if (this.dead || this.isBoss) return false;
  if (this.slowTimer <= 0) return false;
  if (this.hp / this.maxHp > threshold) return false;
  var overkill = this.hp;
  this.hp = 0;
  this.dead = true;
  this._killedByHit = true;
  return overkill;
};
Enemy.prototype.update = function (dt, p, enemies) {
  this.t += dt; this.wobble += dt * 6;
  if (this.slowTimer > 0) { this.slowTimer -= dt; if (this.slowTimer <= 0) this.slowFactor = 1; }
  if (this.burnTimer > 0) {
    this.burnTimer -= dt;
    this.hp -= this.burnDps * dt;
    if (this.burnTimer <= 0) this.burnDps = 0;
    if (this.hp <= 0) { this.dead = true; return; }
  }
  if (this.poisonTimer > 0) {
    this.poisonTimer -= dt;
    this.hp -= this.poisonDps * dt;
    if (this.poisonTimer <= 0) this.poisonDps = 0;
    if (this.hp <= 0) { this.dead = true; return; }
  }
  if (this.shockTimer > 0) {
    this.shockTimer -= dt;
    this.hp -= this.shockDps * dt;
    if (this.shockTimer <= 0) this.shockDps = 0;
    if (this.hp <= 0) { this.dead = true; return; }
  }
  if (this.vulnTimer > 0) {
    this.vulnTimer -= dt;
    if (this.vulnTimer <= 0) this.vulnMul = 1;
  }
  if (this.reactCd > 0) this.reactCd -= dt;
  if (this.stunTimer > 0) {
    this.stunTimer -= dt;
    if (this.stunTimer <= 0) this.stunTimer = 0;
  }
  if (this.auraShield > 0) {
    this.auraShield -= dt;
    if (this.auraShield <= 0) this.auraShield = 0;
  }
  if (this.hitFlash > 0) this.hitFlash -= dt;

  var ang = Math.atan2(p.y - this.y, p.x - this.x);
  var distToPlayer = Math.sqrt((p.x - this.x) * (p.x - this.x) + (p.y - this.y) * (p.y - this.y));
  var spd = this.speed * this.slowFactor;
  var mvx = 0, mvy = 0;

  /* ---------- ПОВЕДЕНИЕ ПО РОЛИ ---------- */
  if (this.role === 'caster') {
    /* Держит дистанцию и стреляет залпами */
    mvx = Math.cos(ang) * spd * (distToPlayer < 200 ? -0.7 : (distToPlayer > 300 ? 0.8 : 0));
    mvy = Math.sin(ang) * spd * (distToPlayer < 200 ? -0.7 : (distToPlayer > 300 ? 0.8 : 0));
    this.aiTimer -= dt;
    if (this.aiTimer <= 0 && distToPlayer < 460) {
      this.aiTimer = 2.4 - Math.min(1.0, this.wave * 0.03);
      var barrage = 3;
      for (var bi = 0; bi < barrage; bi++) {
        var ba = ang + (bi - 1) * 0.22;
        Game.enemyProjectiles.push(new EnemyProjectile(
          this.x, this.y, Math.cos(ba) * 210, Math.sin(ba) * 210,
          this.damage * 0.55, { radius: 6, color: this.base.color, life: 3 }));
      }
    }
  } else if (this.role === 'charger') {
    /* Телеграф → рывок. Фаза 0 — копит, 1 — летит, 2 — откат */
    if (this.chargeState === 0) {
      this.chargeCd -= dt;
      mvx = Math.cos(ang) * spd;
      mvy = Math.sin(ang) * spd;
      if (this.chargeCd <= 0 && distToPlayer < 420) {
        this.chargeState = 1;
        this.chargeAngle = ang;
        this.chargeCd = 5.5;
        this.chargeTime = 0.55;
      }
    } else if (this.chargeState === 1) {
      this.chargeTime -= dt;
      if (this.chargeTime > 0) {
        /* Стоит и целится — даём игроку время среагировать */
        mvx = 0; mvy = 0;
      } else {
        this.chargeState = 2;
        this.chargeTime = 0.42;
      }
    } else {
      this.chargeTime -= dt;
      mvx = Math.cos(this.chargeAngle) * 620;
      mvy = Math.sin(this.chargeAngle) * 620;
      if (this.chargeTime <= 0) this.chargeState = 0;
    }
  } else if (this.role === 'phaser') {
    /* Телепорт-рывок сквозь игрока */
    mvx = Math.cos(ang) * spd;
    mvy = Math.sin(ang) * spd;
    this.teleportCd -= dt;
    if (this.teleportCd <= 0 && distToPlayer > 140) {
      this.teleportCd = 5 + Math.random() * 2;
      if (typeof Game !== 'undefined' && !Game.performanceMode) {
        Game.particles.push(new RingParticle(this.x, this.y, 34, 0.3, this.base.color, 2));
      }
      this.x = p.x - Math.cos(ang) * 110;
      this.y = p.y - Math.sin(ang) * 110;
      if (typeof Game !== 'undefined' && !Game.performanceMode) {
        Game.particles.push(new RingParticle(this.x, this.y, 34, 0.3, this.base.color, 2));
      }
    }
  } else if (this.role === 'support') {
    /* Держится позади, усиливает союзников аурой */
    mvx = Math.cos(ang) * spd * (distToPlayer < 260 ? -0.6 : 0.5);
    mvy = Math.sin(ang) * spd * (distToPlayer < 260 ? -0.6 : 0.5);
    this.auraTimer -= dt;
    if (this.auraTimer <= 0) {
      this.auraTimer = 1.0;
      this._applyAura(enemies);
    }
  } else {
    /* Базовый преследователь + бомбер для элиты-импа */
    mvx = Math.cos(ang) * spd;
    mvy = Math.sin(ang) * spd;
  }

  /* Берсерк-аффикс: чем меньше HP, тем быстрее */
  if (this.affix === 'berserk' && this.maxHp > 0) {
    var missing = 1 - this.hp / this.maxHp;
    if (missing > 0) { mvx *= 1 + missing * 0.8; mvy *= 1 + missing * 0.8; }
  }

  /* Оглушение от «Грозы» полностью останавливает врага */
  if (this.stunTimer > 0) { mvx = 0; mvy = 0; }

  var perfMode = (typeof Game !== 'undefined' && Game.performanceMode);
  if (!perfMode) {
    var sx = 0, sy = 0;
    for (var i = 0; i < enemies.length; i++) {
      var o = enemies[i];
      if (o === this || o.dead || o.isBoss) continue;
      var dx = this.x - o.x, dy = this.y - o.y;
      var d2 = dx * dx + dy * dy;
      var minD = this.radius + o.radius;
      if (d2 < minD * minD && d2 > 0.01) {
        var d = Math.sqrt(d2);
        var push = (minD - d) / minD;
        sx += (dx / d) * push * 90;
        sy += (dy / d) * push * 90;
      }
    }
    this.x += sx * dt;
    this.y += sy * dt;
  }

  this.knockVx *= Math.pow(0.86, dt * 60);
  this.knockVy *= Math.pow(0.86, dt * 60);

  this.x += (mvx + this.knockVx) * dt;
  this.y += (mvy + this.knockVy) * dt;

  if ((this.slowTimer > 0 || this.burnTimer > 0 || this.poisonTimer > 0 || this.shockTimer > 0) && !perfMode) {
    this._emitTimer -= dt;
    if (this._emitTimer <= 0) {
      this._emitTimer = 0.18;
      var parr = Game.particles;
      if (parr.length < 140) {
        if (this.slowTimer > 0) {
          parr.push(new Particle(
            this.x + (Math.random() - 0.5) * this.radius * 1.6,
            this.y + (Math.random() - 0.5) * this.radius * 1.6,
            (Math.random() - 0.5) * 20, -10 - Math.random() * 20,
            0.5, '#7fdcff', 2));
        }
        if (this.burnTimer > 0) {
          parr.push(new Particle(
            this.x + (Math.random() - 0.5) * this.radius * 1.4,
            this.y + (Math.random() - 0.5) * this.radius * 1.4,
            (Math.random() - 0.5) * 30, -20 - Math.random() * 20,
            0.45, Math.random() < 0.5 ? '#ffb066' : '#ff7a3c', 2.5));
        }
        if (this.poisonTimer > 0) {
          parr.push(new Particle(
            this.x + (Math.random() - 0.5) * this.radius * 1.4,
            this.y + (Math.random() - 0.5) * this.radius * 1.4,
            (Math.random() - 0.5) * 25, -15 - Math.random() * 15,
            0.5, Math.random() < 0.5 ? '#8aff4d' : '#4dcc30', 2.5));
        }
        if (this.shockTimer > 0) {
          parr.push(new Particle(
            this.x + (Math.random() - 0.5) * this.radius * 1.8,
            this.y + (Math.random() - 0.5) * this.radius * 1.8,
            (Math.random() - 0.5) * 90, (Math.random() - 0.5) * 90,
            0.16, Math.random() < 0.5 ? '#e8b3ff' : '#ffffff', 2));
        }
      }
    }
  }
};
Enemy.prototype.draw = function (c) {
  var r = this.radius, b = this.base;
  var perfMode = (typeof Game !== 'undefined' && Game.performanceMode);

  /* Телеграф рывка: красная линия направления, пока brute копит замах */
  if (this.role === 'charger' && this.chargeState === 1 && this.chargeTime > 0) {
    var tg = 1 - this.chargeTime / 0.55;
    c.save();
    c.globalAlpha = 0.25 + tg * 0.55;
    c.strokeStyle = '#ff5b6e';
    c.lineWidth = 3;
    c.setLineDash([12, 8]);
    c.beginPath();
    c.moveTo(this.x, this.y);
    c.lineTo(this.x + Math.cos(this.chargeAngle) * 260, this.y + Math.sin(this.chargeAngle) * 260);
    c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  /* Аура акол ита */
  if (this.role === 'support') {
    c.save();
    c.globalAlpha = 0.16 + Math.sin(this.t * 3) * 0.05;
    c.strokeStyle = b.color;
    c.lineWidth = 2;
    c.beginPath(); c.arc(this.x, this.y, 130, 0, 6.2832); c.stroke();
    c.restore();
  }

  /* Берсерк-аффикс — красное свечение */
  if (this.affix === 'berserk' && !perfMode) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    Sprites.drawGlow(c, this.x, this.y, r * 2.4, '#ff5b6e', 0.35);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  if (this.isElite && !perfMode) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    var pulse = 0.85 + Math.sin(this.t * 4) * 0.15;
    Sprites.drawGlow(c, this.x, this.y, r * 2.1 * pulse, '#ffc857', 0.3);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  c.save();
  c.translate(this.x, this.y);

  if (this.slowTimer > 0) {
    c.globalAlpha = 0.5;
    c.strokeStyle = '#7fdcff'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r + 4, 0, 6.2832); c.stroke();
    c.globalAlpha = 1;
  }

  if (this.vulnTimer > 0) {
    c.globalAlpha = 0.55 + Math.sin(this.t * 14) * 0.25;
    c.strokeStyle = '#9ee8ff'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r + 7, 0, 6.2832); c.stroke();
    c.globalAlpha = 1;
  }

  if ((this.burnTimer > 0 || this.poisonTimer > 0) && !perfMode) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    var auraCol = this.poisonTimer > 0 ? '#4dcc30' : '#ff7a3c';
    Sprites.drawGlow(c, 0, 0, r * 1.9, auraCol, 0.35);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  var flash = this.hitFlash > 0;
  c.fillStyle = flash ? '#ffffff' : b.colorDark;
  c.beginPath();

  if (b.glyph === 'wraith') {
    c.moveTo(0, -r);
    c.quadraticCurveTo(r, -r * 0.2, r * 0.7, r * 0.7);
    c.quadraticCurveTo(0, r * 1.25, -r * 0.7, r * 0.7);
    c.quadraticCurveTo(-r, -r * 0.2, 0, -r);
  } else if (b.glyph === 'brute') {
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * 6.2832 - Math.PI / 2;
      var px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
  } else if (b.glyph === 'shade') {
    c.moveTo(0, -r * 1.1);
    c.lineTo(r * 0.85, 0);
    c.lineTo(0, r * 1.1);
    c.lineTo(-r * 0.85, 0);
    c.closePath();
  } else if (b.glyph === 'acolyte') {
    /* Ромбовидный силуэт с надстройкой-капюшоном */
    c.moveTo(0, -r * 1.15);
    c.lineTo(r * 0.9, -r * 0.1);
    c.lineTo(0, r * 1.15);
    c.lineTo(-r * 0.9, -r * 0.1);
    c.closePath();
  } else {
    c.arc(0, 0, r, 0, 6.2832);
  }
  c.fill();
  // PIXEL ART: чёрный контур
  c.strokeStyle = '#000';
  c.lineWidth = 2;
  c.stroke();

  c.fillStyle = flash ? '#ffffff' : (this.isElite ? '#ffc857' : b.color);
  c.globalAlpha = 0.9;
  c.beginPath(); c.arc(0, 0, r * 0.45, 0, 6.2832); c.fill();
  c.globalAlpha = 1;

  c.fillStyle = '#0a0714';
  var wob = Math.sin(this.wobble) * 1.4;
  var er = Math.max(1.5, r * 0.14);
  c.fillRect(Math.floor(-r * 0.28 - er), Math.floor(-r * 0.12 + wob - er), er * 2, er * 2);
  c.fillRect(Math.floor(r * 0.28 - er), Math.floor(-r * 0.12 + wob - er), er * 2, er * 2);

  if (b.glyph === 'imp') {
    c.strokeStyle = flash ? '#fff' : '#000';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-r * 0.55, -r * 0.75); c.lineTo(-r * 0.85, -r * 1.35);
    c.moveTo(r * 0.55, -r * 0.75); c.lineTo(r * 0.85, -r * 1.35);
    c.stroke();
  }

  if (this.isElite) {
    c.strokeStyle = '#ffc857';
    c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r + 3, 0, 6.2832); c.stroke();
  }

  /* Метка аффикса элиты — цветное кольцо снаружи */
  if (this.affix && ELITE_AFFIXES[this.affix]) {
    c.strokeStyle = ELITE_AFFIXES[this.affix].color;
    c.globalAlpha = 0.85;
    c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r + 7, 0, 6.2832); c.stroke();
    c.globalAlpha = 1;
  }

  c.restore();

  if (this.hp < this.maxHp && !this.isBoss) {
    var w = r * 2.1;
    var hx = this.x - w / 2, hy = this.y - r - 10;
    c.fillStyle = '#000';
    c.fillRect(hx - 1, hy - 1, w + 2, 5);
    var f = this.hp / this.maxHp;
    if (f > 1) f = 1;
    c.fillStyle = f > 0.5 ? '#4ce39a' : (f > 0.22 ? '#ffc857' : '#ff5b6e');
    c.fillRect(hx, hy, w * f, 3.5);
  }
};

/* ================= БОССЫ ================= */
function Boss(x, y, wave, bossType) {
  Enemy.call(this, x, y, 'brute', wave);
  this.isBoss = true;
  this.bossType = bossType.id;
  this.bossName = bossType.name;
  this.bossColor = bossType.color;
  this.bossColorDark = bossType.colorDark;
  this.bossShape = bossType.shape;
  this.bossLevel = Math.max(1, Math.floor(wave / 5));

  /* Кривая боссов повторяет кривую врагов из Enemy: линейно до 20-й волны
     и экспоненциально после. Иначе тонкий HUD-босс к 40-й волне оказывался
     слабее обычного импа (22 hp × 1.15^n), потому что рос квадратично. */
  var lvl = this.bossLevel;
  var hpScale = (wave <= 20)
    ? 1 + (wave - 1) * 0.26
    : (1 + 19 * 0.26) * Math.pow(1.15, wave - 20);
  this.maxHp = Math.round(620 * hpScale);
  this.speed = 40;
  this.radius = 38;
  this.damage = 30 + lvl * 10;
  this.xp = 46 + lvl * 16;
  this.damageReduction = 0.10;
  this.attackFlash = 0;
  this.vortexTime = 0;
  this.vortexCd = 0;
  this.slamCharge = 0;
  this.slamCd = 0;
  this.spiralAngle = 0;
  this.shiftFlash = 0;
  this.chargeAim = 0;

  if (this.bossType === 'titan') {
    this.maxHp = Math.round(this.maxHp * 1.75);
    this.speed = 27;
    this.radius = 54;
    this.damage = 46 + lvl * 13;
    this.xp = Math.round(this.xp * 1.5);
    this.damageReduction = 0.22;
  } else if (this.bossType === 'summoner') {
    this.maxHp = Math.round(this.maxHp * 0.92);
    this.speed = 30;
    this.radius = 35;
    this.damageReduction = 0.12;
  } else if (this.bossType === 'mage') {
    this.maxHp = Math.round(this.maxHp * 0.84);
    this.speed = 50;
    this.radius = 33;
    this.damageReduction = 0.08;
  } else {
    this.maxHp = Math.round(this.maxHp * 1.08);
    this.speed = 44;
  }

  this.hp = this.maxHp;
  this.phase = 1;
  this.attackTimer = 2.2;
  this.chargeTimer = 5.5;
  this.chargeTime = 0;
  this.chargeWindup = 0;
  this.spawnTimer = 4.5;
  this.teleportTimer = 3;
  this.chargeDir = { x: 0, y: 0 };
  this._rgbaCache = {};
  /* Окно уязвимости: босс «открывается» после тяжёлой атаки.
     Контр-игра: рискни подойти — получишь двойной урон. */
  this.exposed = 0;
  this.exposedMax = 1;
}
Boss.prototype = Object.create(Enemy.prototype);
Boss.prototype.constructor = Boss;

/* Открыть окно уязвимости. Вызывается после слэма/рывка/телепорта. */
Boss.prototype.openVulnerable = function (seconds) {
  this.exposed = Math.max(this.exposed, seconds);
  this.exposedMax = Math.max(0.1, seconds);
  if (typeof Game !== 'undefined' && Game.player) {
    Game.spawnReactionLabel(this.x, this.y - this.radius - 26, 'УЯЗВИМ ×2', '#ffd166');
    if (!Game.performanceMode) {
      Game.particles.push(new RingParticle(this.x, this.y, this.radius * 2.4, 0.45, '#ffd166', 4));
    }
  }
};

/* Залп босса с уважением к лимиту снарядов на экране */
Boss.prototype.shoot = function (proj) {
  if (Game.enemyProjectiles.length >= Game.maxEnemyProjectiles) return;
  Game.enemyProjectiles.push(proj);
};

Boss.prototype.hexToRgba = function (hex, a) {
  var key = hex + '_' + a;
  if (this._rgbaCache[key]) return this._rgbaCache[key];
  var n = parseInt(hex.replace('#', ''), 16);
  var res = 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  this._rgbaCache[key] = res;
  return res;
};

/* Босс держит броню и не разваливается от вульнов так легко, как мобы.
   Окно exposed — двойной урон: награда за агрессию после тяжёлой атаки. */
Boss.prototype.hurt = function (dmg) {
  dmg *= this.incomingMul();
  if (this.auraShield > 0) dmg *= 0.7;
  dmg *= (1 - this.damageReduction);
  if (this.exposed > 0) dmg *= 2;
  this.hp -= dmg;
  this.hitFlash = 0.12;
  if (this.hp <= 0) {
    this.dead = true;
    this._killedByHit = true;
  }
  return dmg;
};

/* Смена фазы: волна отталкивания + телеграф, чтобы игрок перестроился */
Boss.prototype.onPhaseShift = function () {
  this.shiftFlash = 0.6;
  this.attackTimer = Math.min(this.attackTimer, 0.5);
  if (!Game.performanceMode) {
    Game.particles.push(new RingParticle(this.x, this.y, this.radius * 4.2, 0.7, this.bossColor, 6));
    Game.particles.push(new RingParticle(this.x, this.y, this.radius * 2.4, 0.45, '#ffffff', 3));
  }
  Game.shake(14);
  Game.screenFlash = 0.25;
  Game.screenFlashColor = this.hexToRgba(this.bossColor, 0.4);
  Utils.vibrate(90);
  /* Радиальный залп на смене фазы — награда за внимательность */
  var n = 10 + this.phase * 4;
  var spd = 200 + this.bossLevel * 12;
  for (var i = 0; i < n; i++) {
    var a = (i / n) * 6.2832;
    this.shoot(new EnemyProjectile(
      this.x, this.y, Math.cos(a) * spd, Math.sin(a) * spd,
      14 + this.bossLevel * 4, { radius: 7, color: this.bossColor, life: 3.2, style: 'orb' }));
  }
};

Boss.prototype.update = function (dt, p, enemies) {
  this.t += dt;
  this.wobble += dt * 3;
  if (this.attackFlash > 0) this.attackFlash -= dt;
  if (this.shiftFlash > 0) this.shiftFlash -= dt;

  var hpFrac = this.hp / this.maxHp;
  var nextPhase = hpFrac <= 0.32 ? 3 : (hpFrac <= 0.62 ? 2 : 1);
  if (nextPhase > this.phase) {
    this.phase = nextPhase;
    this.onPhaseShift();
  }

  if (this.slowTimer > 0) { this.slowTimer -= dt; if (this.slowTimer <= 0) this.slowFactor = 1; }
  if (this.burnTimer > 0) {
    this.burnTimer -= dt;
    this.hp -= this.burnDps * dt;
    if (this.burnTimer <= 0) this.burnDps = 0;
    if (this.hp <= 0) { this.dead = true; return; }
  }
  if (this.poisonTimer > 0) {
    this.poisonTimer -= dt;
    this.hp -= this.poisonDps * dt;
    if (this.poisonTimer <= 0) this.poisonDps = 0;
    if (this.hp <= 0) { this.dead = true; return; }
  }
  if (this.shockTimer > 0) {
    this.shockTimer -= dt;
    this.hp -= this.shockDps * dt;
    if (this.shockTimer <= 0) this.shockDps = 0;
    if (this.hp <= 0) { this.dead = true; return; }
  }
  if (this.vulnTimer > 0) {
    this.vulnTimer -= dt;
    if (this.vulnTimer <= 0) this.vulnMul = 1;
  }
  if (this.reactCd > 0) this.reactCd -= dt;
  if (this.hitFlash > 0) this.hitFlash -= dt;
  if (this.exposed > 0) this.exposed = Math.max(0, this.exposed - dt);

  if (this.bossType === 'devourer') this.updateDevourer(dt, p);
  else if (this.bossType === 'summoner') this.updateSummoner(dt, p);
  else if (this.bossType === 'mage') this.updateMage(dt, p);
  else if (this.bossType === 'titan') this.updateTitan(dt, p);

  this.knockVx *= Math.pow(0.86, dt * 60);
  this.knockVy *= Math.pow(0.86, dt * 60);
  this.x += this.knockVx * dt;
  this.y += this.knockVy * dt;
};

/* ---------- Пожиратель Бездны: веер, рывок, вихрь притяжения ---------- */
Boss.prototype.updateDevourer = function (dt, p) {
  if (this.chargeTime > 0) {
    this.chargeTime -= dt;
    this.x += this.chargeDir.x * 720 * dt;
    this.y += this.chargeDir.y * 720 * dt;
    if (!Game.performanceMode && Math.random() < 0.6) {
      Game.particles.push(new Particle(this.x, this.y,
        (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 0.3, this.bossColor, 4));
    }
  } else if (this.chargeWindup > 0) {
    this.chargeWindup -= dt;
    /* Стоит и целится — окно реакции. Направление фиксируется в начале
       замаха, чтобы телеграф на экране совпадал с реальным рывком. */
    if (this.chargeWindup <= 0) {
      this.chargeDir = { x: Math.cos(this.chargeAim), y: Math.sin(this.chargeAim) };
      this.chargeTime = 0.55;
      Game.shake(6);
    }
  } else {
    var ang = Math.atan2(p.y - this.y, p.x - this.x);
    var spd = this.speed * this.slowFactor * (this.phase >= 3 ? 1.65 : (this.phase >= 2 ? 1.25 : 1));
    this.x += Math.cos(ang) * spd * dt;
    this.y += Math.sin(ang) * spd * dt;
  }

  /* Веер снарядов */
  this.attackTimer -= dt;
  if (this.attackTimer <= 0) {
    this.attackTimer = this.phase >= 3 ? 1.05 : (this.phase >= 2 ? 1.5 : 2.1);
    var baseAngle = Math.atan2(p.y - this.y, p.x - this.x);
    var count = this.phase >= 3 ? 7 : (this.phase >= 2 ? 5 : 3);
    var speed = 250 + this.bossLevel * 22;
    var spread = 0.19;
    for (var i = 0; i < count; i++) {
      var a = baseAngle + (i - (count - 1) / 2) * spread;
      this.shoot(new EnemyProjectile(
        this.x, this.y, Math.cos(a) * speed, Math.sin(a) * speed,
        17 + this.bossLevel * 5, { radius: 8, color: this.bossColor, life: 3, style: 'shard' }));
    }
    this.attackFlash = 0.2;
    Audio2.enemyHit();
  }

  /* Рывок */
  this.chargeTimer -= dt;
  if (this.chargeTimer <= 0 && this.chargeTime <= 0 && this.chargeWindup <= 0) {
    this.chargeTimer = this.phase >= 3 ? 4.2 : (this.phase >= 2 ? 5.4 : 7);
    this.chargeWindup = 0.6;
    this.chargeAim = Math.atan2(p.y - this.y, p.x - this.x);
    this.attackFlash = 0.3;
  }

  /* Вихрь Бездны: тянет игрока к боссу, пока тот живёт */
  if (this.phase >= 2) {
    this.vortexCd -= dt;
    if (this.vortexTime > 0) {
      this.vortexTime -= dt;
      var dx = this.x - p.x, dy = this.y - p.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > this.radius + 20) {
        var pull = (this.phase >= 3 ? 330 : 240) * dt;
        p.x += (dx / d) * pull;
        p.y += (dy / d) * pull;
      }
      if (!Game.performanceMode) {
        Game.particles.push(new RingParticle(this.x, this.y, this.radius * 2.6, 0.5, this.bossColor, 2));
      }
    } else if (this.vortexCd <= 0) {
      this.vortexCd = this.phase >= 3 ? 7 : 9;
      this.vortexTime = 1.7;
      this.attackFlash = 0.4;
      Audio2.poison();
    }
  }

  /* Разломы пустоты: лужи, которые сужают арену между рывками */
  this.hazardCd = (this.hazardCd || 0) - dt;
  if (this.hazardCd <= 0) {
    this.hazardCd = this.phase >= 3 ? 3.4 : (this.phase >= 2 ? 4.6 : 6.5);
    var poolCount = this.phase >= 3 ? 3 : (this.phase >= 2 ? 2 : 1);
    for (var hi = 0; hi < poolCount; hi++) {
      var hx, hy;
      if (hi === 0 && Math.random() < 0.55) {
        hx = p.x + (Math.random() - 0.5) * 220;
        hy = p.y + (Math.random() - 0.5) * 220;
      } else {
        var ha = Math.random() * 6.2832;
        var hr = 90 + Math.random() * (this.phase >= 3 ? 230 : 160);
        hx = this.x + Math.cos(ha) * hr;
        hy = this.y + Math.sin(ha) * hr;
      }
      spawnBossHazard(this, null, {
        kind: 'pool', x: hx, y: hy,
        radius: 92 + this.bossLevel * 6,
        dps: 9 + this.bossLevel * 3.5, life: 4.5 + Math.random() * 1.5, warn: 1.0,
        color: this.bossColor, colorDark: this.bossColorDark,
        name: 'Разлом Бездны', icon: '🌀'
      });
    }
    this.attackFlash = 0.2;
  }
};

/* ---------- Архилич: дистанция, стаи, проклятые сферы ---------- */
Boss.prototype.updateSummoner = function (dt, p) {
  var dx = p.x - this.x, dy = p.y - this.y;
  var d = Math.sqrt(dx * dx + dy * dy);
  var targetDist = 300;
  var strafe = Math.sin(this.t * 0.9) * 0.75;
  if (d > 0.01) {
    var towards = 0;
    if (d < targetDist - 50) towards = -1;
    else if (d > targetDist + 50) towards = 1;
    var spd = this.speed * this.slowFactor * (this.phase >= 3 ? 1.45 : 1);
    var nx = dx / d, ny = dy / d;
    this.x += (nx * towards + (-ny) * strafe) * spd * dt;
    this.y += (ny * towards + nx * strafe) * spd * dt;
  }

  /* Отскок телепортом, если игрок слишком близко */
  this.teleportTimer -= dt;
  if (this.teleportTimer <= 0 && d < 210) {
    this.teleportTimer = 4.5;
    if (!Game.performanceMode) {
      Game.particles.push(new RingParticle(this.x, this.y, 60, 0.4, this.bossColor, 3));
    }
    var ta = Math.random() * 6.2832;
    this.x = p.x + Math.cos(ta) * 340;
    this.y = p.y + Math.sin(ta) * 340;
    this._teleportedThisTick = true;
    if (!Game.performanceMode) {
      Game.particles.push(new RingParticle(this.x, this.y, 70, 0.45, this.bossColor, 3));
    }
  }

  /* Залп проклятых сфер — медленные, но наводятся */
  this.attackTimer -= dt;
  if (this.attackTimer <= 0) {
    this.attackTimer = this.phase >= 3 ? 1.5 : (this.phase >= 2 ? 2.0 : 2.6);
    var baseAngle = Math.atan2(p.y - this.y, p.x - this.x);
    var orbs = this.phase >= 3 ? 4 : (this.phase >= 2 ? 3 : 2);
    var speed = 170 + this.bossLevel * 14;
    for (var i = 0; i < orbs; i++) {
      var a = baseAngle + (i - (orbs - 1) / 2) * 0.3;
      var pr = new EnemyProjectile(
        this.x, this.y, Math.cos(a) * speed, Math.sin(a) * speed,
        15 + this.bossLevel * 5,
        { radius: 11, color: this.bossColor, life: 5, style: 'orb', homing: 0.45, target: p });
      this.shoot(pr);
    }
    this.attackFlash = 0.22;
  }

  /* Стая: 2 / 3 / 4 + шанс на элиту в 3-й фазе */
  this.spawnTimer -= dt;
  if (this.spawnTimer <= 0) {
    this.spawnTimer = this.phase >= 3 ? 4.2 : (this.phase >= 2 ? 5.6 : 7.2);
    var minionCount = this.phase >= 3 ? 4 : (this.phase >= 2 ? 3 : 2);
    var types = ['imp', 'wraith', 'shade'];
    for (var m = 0; m < minionCount; m++) {
      if (Game.enemies.length >= Game.getMaxEnemiesForCurrentWave() + 10) break;
      var sa = (m / minionCount) * 6.2832 + this.t;
      var sx = this.x + Math.cos(sa) * 70;
      var sy = this.y + Math.sin(sa) * 70;
      var mt = types[Math.floor(Math.random() * types.length)];
      var elite = this.phase >= 3 && Math.random() < 0.3;
      Game.enemies.push(new Enemy(sx, sy, mt, this.bossLevel * 5, elite));
      if (!Game.performanceMode) Game.particles.push(new RingParticle(sx, sy, 44, 0.4, this.bossColor, 2));
    }
    this.attackFlash = 0.25;
  }

  /* Проклятая земля: кольцо, из которого надо выйти */
  this.hazardCd = (this.hazardCd || 0) - dt;
  if (this.hazardCd <= 0) {
    this.hazardCd = this.phase >= 3 ? 5.0 : (this.phase >= 2 ? 6.8 : 9.0);
    spawnBossHazard(this, 'x', {
      kind: 'ring', radius: 170 + this.bossLevel * 8,
      innerRadius: 62, dps: 8 + this.bossLevel * 3,
      life: 4.0, warn: 0.9,
      color: this.bossColor, colorDark: this.bossColorDark,
      name: 'Проклятая земля', icon: '☠'
    });
  }

  /* Телепорт — окно: босс после прыжка открыт 1.6с */
  if (this._teleportedThisTick) {
    this._teleportedThisTick = false;
    this.openVulnerable(1.6);
  }
};

/* ---------- Безумный Маг: телепорты, спираль, самонаводящиеся ядра ---------- */
Boss.prototype.updateMage = function (dt, p) {
  this.teleportTimer -= dt;
  if (this.teleportTimer <= 0) {
    this.teleportTimer = this.phase >= 3 ? 1.8 : (this.phase >= 2 ? 2.4 : 3.0);
    if (!Game.performanceMode) {
      Game.particles.push(new RingParticle(this.x, this.y, 64, 0.5, this.bossColor, 3));
    }
    var a = Math.random() * 6.2832;
    var r = 210 + Math.random() * 130;
    this.x = p.x + Math.cos(a) * r;
    this.y = p.y + Math.sin(a) * r;
    if (!Game.performanceMode) {
      Game.particles.push(new RingParticle(this.x, this.y, 84, 0.55, this.bossColor, 4));
    }
    Audio2.teleport();
  } else {
    var ang = Math.atan2(p.y - this.y, p.x - this.x);
    var spd = this.speed * this.slowFactor * 0.55;
    this.x += Math.cos(ang) * spd * dt;
    this.y += Math.sin(ang) * spd * dt;
  }

  this.attackTimer -= dt;
  if (this.attackTimer <= 0) {
    this.attackTimer = this.phase >= 3 ? 1.1 : (this.phase >= 2 ? 1.6 : 2.2);
    var speed = 190 + this.bossLevel * 14;
    if (this.phase >= 2) {
      /* Спираль: угол шагает, снаряды идут кольцом по кругу */
      this.spiralAngle += 0.42;
      var shots = this.phase >= 3 ? 3 : 2;
      for (var s = 0; s < shots; s++) {
        var sa = this.spiralAngle + (s / shots) * 6.2832;
        this.shoot(new EnemyProjectile(
          this.x, this.y, Math.cos(sa) * speed, Math.sin(sa) * speed,
          16 + this.bossLevel * 5, { radius: 9, color: this.bossColor, life: 3.6, style: 'orb' }));
      }
    } else {
      var baseAngle = Math.atan2(p.y - this.y, p.x - this.x);
      var balls = 3;
      for (var i = 0; i < balls; i++) {
        var ba = baseAngle + (i - (balls - 1) / 2) * 0.32;
        this.shoot(new EnemyProjectile(
          this.x, this.y, Math.cos(ba) * speed, Math.sin(ba) * speed,
          19 + this.bossLevel * 6, { radius: 12, color: this.bossColor, life: 4, style: 'orb' }));
      }
    }
    this.attackFlash = 0.2;
  }

  /* Тяжёлые самонаводящиеся ядра в 3-й фазе */
  if (this.phase >= 3 && this.chargeTimer > 0) {
    this.chargeTimer -= dt;
    if (this.chargeTimer <= 0) {
      this.chargeTimer = 6;
      for (var h = 0; h < 2; h++) {
        var ha = Math.atan2(p.y - this.y, p.x - this.x) + (h === 0 ? -0.5 : 0.5);
        this.shoot(new EnemyProjectile(
          this.x, this.y, Math.cos(ha) * 150, Math.sin(ha) * 150,
          24 + this.bossLevel * 6,
          { radius: 15, color: '#ffffff', life: 6, style: 'orb', homing: 0.7, target: p }));
      }
      this.attackFlash = 0.3;
    }
  }

  /* Рунные круги: телепорт оставляет взрывную печать на месте прыжка и
     в точке приземления. Арена перестаёт быть безопасной. */
  this.hazardCd = (this.hazardCd || 0) - dt;
  if (this.hazardCd <= 0) {
    this.hazardCd = this.phase >= 3 ? 4.2 : (this.phase >= 2 ? 5.6 : 7.5);
    spawnBossHazard(this, 'x', {
      kind: 'rune', radius: 118 + this.bossLevel * 6,
      dps: 7 + this.bossLevel * 3, life: 3.4, warn: 1.1,
      color: this.bossColor, colorDark: this.bossColorDark,
      name: 'Рунный круг', icon: '✦'
    });
    if (this.phase >= 2) {
      spawnBossHazard(this, null, {
        kind: 'rune', x: p.x + (Math.random() - 0.5) * 160,
        y: p.y + (Math.random() - 0.5) * 160,
        radius: 100 + this.bossLevel * 5,
        dps: 6 + this.bossLevel * 2.5, life: 3.0, warn: 1.2,
        color: '#7a5bff', colorDark: this.bossColorDark,
        name: 'Печать мага', icon: '✧'
      });
    }
  }
};

/* ---------- Вечный Страж: слэм с ударной волной, кольца, рывок ---------- */
Boss.prototype.updateTitan = function (dt, p) {
  var dx = p.x - this.x, dy = p.y - this.y;
  var d = Math.sqrt(dx * dx + dy * dy);
  var ang = Math.atan2(dy, dx);

  if (this.chargeTime > 0) {
    this.chargeTime -= dt;
    this.x += this.chargeDir.x * 480 * dt;
    this.y += this.chargeDir.y * 480 * dt;
    if (this.chargeTime <= 0) this._chargeJustEnded = true;
  } else if (this.slamCharge > 0) {
    this.slamCharge -= dt;
    if (this.slamCharge <= 0) {
      /* Удар по земле: урон в радиусе + кольца */
      var radius = this.radius + 120;
      if (d < radius) {
        var dealt = p.hurt(this.damage * 1.45, { name: this.bossName, icon: '👹', kind: 'boss' });
        if (dealt > 0) {
          Audio2.playerHurt(); Utils.vibrate(90);
          Game.spawnDamageText(p.x, p.y - p.radius - 6, dealt, false, '#ff9a3c');
          Game.onPlayerDamaged({ name: this.bossName, icon: '👹', kind: 'boss' });
          if (p.dead) { Game.gameOver(); return; }
        }
      }
      Game.shake(16);
      if (!Game.performanceMode) {
        Game.particles.push(new RingParticle(this.x, this.y, radius, 0.5, this.bossColor, 6));
        Game.particles.push(new RingParticle(this.x, this.y, radius * 1.25, 0.7, '#ffe8a8', 3));
      }
      for (var i = 0; i < 8; i++) {
        var sa = (i / 8) * 6.2832 + this.t * 0.4;
        this.shoot(new EnemyProjectile(
          this.x, this.y, Math.cos(sa) * 170, Math.sin(sa) * 170,
          15 + this.bossLevel * 4, { radius: 9, color: this.bossColor, life: 3, style: 'shard' }));
      }
      this.attackFlash = 0.35;
      this.slamCd = this.phase >= 3 ? 2.4 : (this.phase >= 2 ? 3.2 : 4);
      /* Слэм оставляет горящий разлом поперёк арены */
      spawnBossHazard(this, 'x', {
        kind: 'wall', radius: this.radius + 110,
        length: (this.radius + 150) * 2.6, width: 46 + this.bossLevel * 6,
        angle: Math.atan2(p.y - this.y, p.x - this.x) + Math.PI / 2,
        dps: 10 + this.bossLevel * 4, life: 4.2, warn: 0.55,
        color: '#ff9a3c', colorDark: '#5a3010', name: 'Разлом Стража', icon: '🔥'
      });
      if (this.phase >= 2) {
        spawnBossHazard(this, 'x', {
          kind: 'pool',
          radius: this.radius + 90,
          dps: 8 + this.bossLevel * 3, life: 3.6, warn: 0.4,
          color: '#ff7a3c', colorDark: '#5a3010', name: 'Огненная лужа', icon: '☄'
        });
      }
      /* После слэма 2 секунды двойного урона — окно контр-игры */
      this.openVulnerable(2.0);
    }
  } else {
    var spd = this.speed * this.slowFactor * (this.phase >= 3 ? 1.5 : (this.phase >= 2 ? 1.2 : 1));
    this.x += Math.cos(ang) * spd * dt;
    this.y += Math.sin(ang) * spd * dt;
  }

  this.slamCd -= dt;
  if (this.slamCd <= 0 && this.slamCharge <= 0 && this.chargeTime <= 0) {
    if (d < this.radius + 210) {
      this.slamCharge = 0.55;
      this.attackFlash = 0.4;
    } else {
      this.slamCd = 0.6;
    }
  }

  /* Рывок в 2-3 фазе — добивает убегающих */
  if (this.phase >= 2) {
    this.chargeTimer -= dt;
    if (this.chargeTimer <= 0 && this.chargeTime <= 0 && this.slamCharge <= 0) {
      this.chargeTimer = this.phase >= 3 ? 6 : 8;
      this.chargeDir = { x: Math.cos(ang), y: Math.sin(ang) };
      this.chargeTime = 0.5;
      Game.shake(8);
    }
  }

  /* Дальний залп, чтобы нельзя было просто кайтить */
  if (this.phase >= 2 && d > 300) {
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase >= 3 ? 1.5 : 2.1;
      for (var k = 0; k < 3; k++) {
        var ka = ang + (k - 1) * 0.26;
        this.shoot(new EnemyProjectile(
          this.x, this.y, Math.cos(ka) * 210, Math.sin(ka) * 210,
          16 + this.bossLevel * 4, { radius: 10, color: this.bossColor, life: 3, style: 'square' }));
      }
    }
  }

  /* Рывок Стража оставляет два огненных разлома по флангам */
  if (this._chargeJustEnded) {
    this._chargeJustEnded = false;
    for (var f = -1; f <= 1; f += 2) {
      spawnBossHazard(this, null, {
        kind: 'pool',
        x: this.x + Math.cos(ang + Math.PI / 2) * 86 * f,
        y: this.y + Math.sin(ang + Math.PI / 2) * 86 * f,
        radius: 78 + this.bossLevel * 4,
        dps: 7 + this.bossLevel * 3, life: 4.0, warn: 0.6,
        color: '#ff9a3c', colorDark: '#5a3010', name: 'Разлом', icon: '🔥'
      });
    }
    this.openVulnerable(1.4);
  }
};

/* Хелпер: босс кладёт зону на арену через Game (лимит общий) */
function spawnBossHazard(boss, anchor, opts) {
  if (typeof Game === 'undefined' || !Game.spawnHazard) return null;
  return Game.spawnHazardFor(boss, anchor, opts);
}

/* ================= ОТРИСОВКА БОССА ================= */Boss.prototype.draw = function (c) {
  var r = this.radius;
  var t = this.t;
  var perfMode = (typeof Game !== 'undefined' && Game.performanceMode);
  var flash = this.hitFlash > 0;
  var col = flash ? '#ffffff' : this.bossColor;
  var dark = flash ? '#ffffff' : this.bossColorDark;
  var phase = this.phase;

  c.save();
  c.translate(this.x, this.y);

  /* 1. Тень */
  c.globalAlpha = 0.34;
  c.fillStyle = '#000';
  c.beginPath();
  c.ellipse(0, r * 0.98, r * 1.05, r * 0.3, 0, 0, 6.2832);
  c.fill();
  c.globalAlpha = 1;

  /* 2. Аура */
  if (!perfMode) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    var pulse = 1 + Math.sin(t * (2.2 + phase * 0.7)) * 0.09;
    Sprites.drawGlow(c, 0, 0, r * 3.2 * pulse, this.bossColor, 0.2 + phase * 0.07);
    if (phase >= 3) Sprites.drawGlow(c, 0, 0, r * 1.9, '#ffffff', 0.18);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  /* 3. Кольцо руны — вращается, по фазе ускоряется и полнеет */
  this.drawRuneRing(c, r, perfMode);

  /* 4. Телеграфы атак */
  this.drawTelegraph(c, r);

  /* 5. Орбитальные осколки/души */
  if (!perfMode) this.drawOrbiters(c, r);

  /* 6. Тело по типу */
  if (this.bossType === 'summoner') this.drawSummonerBody(c, r, col, dark, flash);
  else if (this.bossType === 'mage') this.drawMageBody(c, r, col, dark, flash);
  else if (this.bossType === 'titan') this.drawTitanBody(c, r, col, dark, flash);
  else this.drawDevourerBody(c, r, col, dark, flash);

  /* 7. Трещины/перегрузка на поздних фазах */
  if (phase >= 2 && !perfMode) {
    c.save();
    c.globalAlpha = 0.35 + Math.sin(t * 5) * 0.15;
    c.strokeStyle = phase >= 3 ? '#ffe8a8' : col;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-r * 0.7, -r * 0.1);
    c.lineTo(-r * 0.25, r * 0.05);
    c.lineTo(-r * 0.05, -r * 0.3);
    c.moveTo(r * 0.72, r * 0.18);
    c.lineTo(r * 0.3, r * 0.02);
    c.lineTo(r * 0.08, r * 0.36);
    c.stroke();
    c.restore();
  }

  /* 8. Вспышка смены фазы */
  if (this.shiftFlash > 0) {
    c.globalAlpha = Utils.clamp(this.shiftFlash * 1.4, 0, 0.6);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, r * (1.4 + (0.6 - this.shiftFlash) * 3), 0, 6.2832); c.stroke();
    c.globalAlpha = 1;
  }

  /* 9. Статусы */
  if (this.slowTimer > 0) {
    c.globalAlpha = 0.45;
    c.strokeStyle = '#7fdcff'; c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, r + 12, 0, 6.2832); c.stroke();
    c.globalAlpha = 1;
  }
  if (this.vulnTimer > 0) {
    c.globalAlpha = 0.5 + Math.sin(t * 14) * 0.2;
    c.strokeStyle = '#9ee8ff'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r + 18, 0, 6.2832); c.stroke();
    c.globalAlpha = 1;
  }
  /* Окно уязвимости: пульсирующий золотой контур — бей сейчас */
  if (this.exposed > 0) {
    var ef = this.exposed / this.exposedMax;
    c.globalAlpha = 0.45 + Math.sin(t * 20) * 0.3;
    c.strokeStyle = '#ffd166';
    c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, r + 8 + (1 - ef) * 10, 0, 6.2832); c.stroke();
    c.globalAlpha = 0.18 + Math.sin(t * 20) * 0.1;
    c.fillStyle = '#ffd166';
    c.beginPath(); c.arc(0, 0, r * 1.15, 0, 6.2832); c.fill();
    c.globalAlpha = 1;
  }

  c.restore();
};

Boss.prototype.drawRuneRing = function (c, r, perfMode) {
  var t = this.t;
  var phase = this.phase;
  var spin = t * (0.5 + phase * 0.28);
  var R = r * 1.55 + Math.sin(t * 2) * 2;
  var segs = 6;
  c.save();
  c.globalAlpha = perfMode ? 0.25 : (0.35 + phase * 0.1);
  c.strokeStyle = this.bossColor;
  c.lineWidth = 2;
  for (var i = 0; i < segs; i++) {
    var a0 = spin + (i / segs) * 6.2832;
    var a1 = a0 + 6.2832 / segs * 0.55;
    c.beginPath();
    c.arc(0, 0, R, a0, a1);
    c.stroke();
  }
  /* Внешние тики */
  c.lineWidth = 2;
  c.globalAlpha = perfMode ? 0.16 : 0.3;
  for (var k = 0; k < 4; k++) {
    var ka = -spin * 0.7 + (k / 4) * 6.2832;
    var kx = Math.cos(ka) * (R + 7);
    var ky = Math.sin(ka) * (R + 7);
    c.beginPath();
    c.moveTo(kx, ky);
    c.lineTo(kx + Math.cos(ka) * 6, ky + Math.sin(ka) * 6);
    c.stroke();
  }
  c.restore();
};

Boss.prototype.drawTelegraph = function (c, r) {
  var t = this.t;
  /* Рывок Пожирателя/Стража — линия и сектор */
  if (this.chargeWindup > 0) {
    var frac = 1 - this.chargeWindup / 0.6;
    var a = this.chargeAim;
    c.save();
    c.globalAlpha = 0.2 + frac * 0.5;
    c.strokeStyle = '#ff5b6e';
    c.lineWidth = 3;
    c.setLineDash([14, 9]);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * 420, Math.sin(a) * 420);
    c.stroke();
    c.setLineDash([]);
    c.restore();
  }
  /* Слэм Стража — расширяющийся контур удара */
  if (this.slamCharge > 0) {
    var sf = 1 - this.slamCharge / 0.55;
    var rr = (this.radius + 120) * (0.35 + sf * 0.65);
    c.save();
    c.globalAlpha = 0.25 + sf * 0.5;
    c.strokeStyle = '#ff9a3c';
    c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, rr, 0, 6.2832); c.stroke();
    c.globalAlpha *= 0.6;
    c.beginPath(); c.arc(0, 0, rr * 0.62, 0, 6.2832); c.stroke();
    c.restore();
  }
  /* Вихрь Бездны — всасывающие дуги */
  if (this.vortexTime > 0) {
    c.save();
    c.globalAlpha = 0.4;
    c.strokeStyle = this.bossColor;
    c.lineWidth = 2;
    for (var i = 0; i < 3; i++) {
      var sa = -t * 5 + i * 2.09;
      c.beginPath();
      c.arc(0, 0, r * (1.7 + i * 0.55), sa, sa + 1.5);
      c.stroke();
    }
    c.restore();
  }
};

Boss.prototype.drawOrbiters = function (c, r) {
  var n = this.phase >= 3 ? 5 : 3;
  var t = this.t;
  for (var i = 0; i < n; i++) {
    var a = t * (1.1 + this.phase * 0.15) + (i / n) * 6.2832;
    var rad = r * 1.9;
    var ox = Math.cos(a) * rad;
    var oy = Math.sin(a) * rad * 0.85;
    var sz = Math.max(3, Math.floor(r * 0.12));
    c.save();
    c.globalCompositeOperation = 'lighter';
    Sprites.drawGlow(c, ox, oy, sz * 4, this.bossColor, 0.5);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000';
    c.fillRect(Math.floor(ox - sz - 1), Math.floor(oy - sz - 1), sz * 2 + 2, sz * 2 + 2);
    c.fillStyle = this.phase >= 3 ? '#ffe8a8' : this.bossColor;
    c.fillRect(Math.floor(ox - sz), Math.floor(oy - sz), sz * 2, sz * 2);
    c.restore();
  }
};

/* --- Пожиратель Бездны: бронированный восьмиугольник с пастью --- */
Boss.prototype.drawDevourerBody = function (c, r, col, dark, flash) {
  var t = this.t;
  /* Щупальца */
  c.save();
  c.strokeStyle = '#000';
  c.lineWidth = 9;
  c.lineCap = 'round';
  for (var s = -1; s <= 1; s += 2) {
    c.beginPath();
    c.moveTo(s * r * 0.8, r * 0.15);
    c.quadraticCurveTo(s * r * 1.45, r * 0.1 + Math.sin(t * 2 + s) * r * 0.2,
      s * r * 1.7, r * 0.5 + Math.sin(t * 2.4 + s) * r * 0.3);
    c.stroke();
  }
  c.strokeStyle = dark === '#ffffff' ? '#ffffff' : this.bossColorDark;
  c.lineWidth = 5;
  for (var s2 = -1; s2 <= 1; s2 += 2) {
    c.beginPath();
    c.moveTo(s2 * r * 0.8, r * 0.15);
    c.quadraticCurveTo(s2 * r * 1.45, r * 0.1 + Math.sin(t * 2 + s2) * r * 0.2,
      s2 * r * 1.7, r * 0.5 + Math.sin(t * 2.4 + s2) * r * 0.3);
    c.stroke();
  }
  c.restore();

  /* Панцирь-восьмиугольник */
  c.fillStyle = dark;
  c.beginPath();
  for (var i = 0; i < 8; i++) {
    var a = (i / 8) * 6.2832 - Math.PI / 2;
    var px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 4; c.stroke();
  c.strokeStyle = col; c.lineWidth = 2; c.stroke();

  /* Рёбра панциря */
  c.save();
  c.globalAlpha = 0.28;
  c.strokeStyle = col;
  c.lineWidth = 2;
  for (var e = 0; e < 8; e++) {
    var ea = (e / 8) * 6.2832 - Math.PI / 2;
    c.beginPath();
    c.moveTo(Math.cos(ea) * r * 0.55, Math.sin(ea) * r * 0.55);
    c.lineTo(Math.cos(ea) * r * 0.92, Math.sin(ea) * r * 0.92);
    c.stroke();
  }
  c.restore();

  /* Пасть */
  var open = 0.55 + Math.sin(t * 3.4) * 0.16 + (this.phase >= 2 ? 0.1 : 0);
  c.fillStyle = '#05030b';
  c.beginPath();
  c.ellipse(0, r * 0.06, r * 0.44, r * 0.5 * open + r * 0.12, 0, 0, 6.2832);
  c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke();

  /* Зубы */
  c.fillStyle = flash ? '#ffffff' : '#ffe8d0';
  var teeth = 5;
  var mw = r * 0.42;
  var mh = r * 0.5 * open + r * 0.12;
  for (var tk = 0; tk < teeth; tk++) {
    var tx = -mw + (tk / (teeth - 1)) * mw * 2;
    var th = r * 0.12;
    c.beginPath();
    c.moveTo(tx - r * 0.045, r * 0.06 - mh);
    c.lineTo(tx + r * 0.045, r * 0.06 - mh);
    c.lineTo(tx, r * 0.06 - mh + th);
    c.closePath(); c.fill();
    c.beginPath();
    c.moveTo(tx - r * 0.045, r * 0.06 + mh);
    c.lineTo(tx + r * 0.045, r * 0.06 + mh);
    c.lineTo(tx, r * 0.06 + mh - th);
    c.closePath(); c.fill();
  }

  /* Три глаза */
  var glowCol = this.phase >= 3 ? '#fff6c8' : '#ffd166';
  var eyes = [[-r * 0.42, -r * 0.52], [r * 0.42, -r * 0.52], [0, -r * 0.76]];
  for (var ey = 0; ey < eyes.length; ey++) {
    var ex = eyes[ey][0], eyv = eyes[ey][1];
    var es = Math.max(3, Math.floor(r * 0.13));
    c.fillStyle = '#000';
    c.fillRect(Math.floor(ex - es), Math.floor(eyv - es), es * 2, es * 2);
    c.fillStyle = glowCol;
    c.fillRect(Math.floor(ex - es * 0.55), Math.floor(eyv - es * 0.55), Math.floor(es * 1.1), Math.floor(es * 1.1));
  }

  /* Рога */
  c.strokeStyle = '#000';
  c.lineWidth = 8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-r * 0.55, -r * 0.85); c.lineTo(-r * 0.8, -r * 1.45);
  c.moveTo(r * 0.55, -r * 0.85); c.lineTo(r * 0.8, -r * 1.45);
  c.moveTo(-r * 0.18, -r * 0.95); c.lineTo(0, -r * 1.6);
  c.moveTo(r * 0.18, -r * 0.95); c.lineTo(0, -r * 1.6);
  c.stroke();
  c.strokeStyle = flash ? '#ffffff' : col;
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(-r * 0.55, -r * 0.85); c.lineTo(-r * 0.8, -r * 1.45);
  c.moveTo(r * 0.55, -r * 0.85); c.lineTo(r * 0.8, -r * 1.45);
  c.moveTo(-r * 0.18, -r * 0.95); c.lineTo(0, -r * 1.6);
  c.moveTo(r * 0.18, -r * 0.95); c.lineTo(0, -r * 1.6);
  c.stroke();
};

/* --- Архилич: мантия, капюшон-пустота, корона, посох --- */
Boss.prototype.drawSummonerBody = function (c, r, col, dark, flash) {
  var t = this.t;

  /* Посох слева */
  c.strokeStyle = '#000';
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-r * 1.05, r * 0.95);
  c.lineTo(-r * 1.15, -r * 0.9);
  c.stroke();
  c.strokeStyle = '#6b4a2a';
  c.lineWidth = 3.5;
  c.stroke();
  /* Кристалл на посохе */
  var cg = Math.max(4, Math.floor(r * 0.16));
  c.fillStyle = '#000';
  c.fillRect(Math.floor(-r * 1.15 - cg), Math.floor(-r * 0.95 - cg), cg * 2, cg * 2);
  c.fillStyle = flash ? '#fff' : col;
  c.fillRect(Math.floor(-r * 1.15 - cg * 0.6), Math.floor(-r * 0.95 - cg * 0.6), Math.floor(cg * 1.2), Math.floor(cg * 1.2));

  /* Мантия — зубчатый звёздчатый силуэт */
  c.fillStyle = dark;
  c.beginPath();
  var pts = 20;
  for (var i = 0; i < pts; i++) {
    var a = (i / pts) * 6.2832 - Math.PI / 2;
    var rr = (i % 2 === 0) ? r : r * 0.74;
    var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 4; c.stroke();
  c.strokeStyle = col; c.lineWidth = 2; c.stroke();

  /* Капюшон */
  c.fillStyle = flash ? '#ffffff' : '#120a24';
  c.beginPath();
  c.moveTo(0, -r * 1.12);
  c.quadraticCurveTo(r * 0.78, -r * 0.62, r * 0.6, r * 0.28);
  c.quadraticCurveTo(0, r * 0.62, -r * 0.6, r * 0.28);
  c.quadraticCurveTo(-r * 0.78, -r * 0.62, 0, -r * 1.12);
  c.closePath();
  c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke();

  /* Лицо-пустота */
  c.fillStyle = '#05030b';
  c.beginPath();
  c.ellipse(0, -r * 0.18, r * 0.36, r * 0.42, 0, 0, 6.2832);
  c.fill();

  /* Глаза — вертикальные щели */
  var eyeCol = this.phase >= 3 ? '#ffffff' : col;
  c.fillStyle = eyeCol;
  var ew = Math.max(3, Math.floor(r * 0.09));
  var eh = Math.max(6, Math.floor(r * 0.2));
  c.fillRect(Math.floor(-r * 0.2 - ew / 2), Math.floor(-r * 0.3 - eh / 2), ew, eh);
  c.fillRect(Math.floor(r * 0.2 - ew / 2), Math.floor(-r * 0.3 - eh / 2), ew, eh);

  /* Корона */
  c.strokeStyle = '#000';
  c.lineWidth = 7;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-r * 0.62, -r * 0.78);
  c.lineTo(-r * 0.45, -r * 1.5);
  c.lineTo(-r * 0.18, -r * 0.95);
  c.lineTo(0, -r * 1.62);
  c.lineTo(r * 0.18, -r * 0.95);
  c.lineTo(r * 0.45, -r * 1.5);
  c.lineTo(r * 0.62, -r * 0.78);
  c.stroke();
  c.strokeStyle = flash ? '#ffffff' : '#c9a24a';
  c.lineWidth = 3;
  c.stroke();

  /* Камни короны */
  c.fillStyle = flash ? '#ffffff' : col;
  var gems = [[-r * 0.45, -r * 1.42], [0, -r * 1.54], [r * 0.45, -r * 1.42]];
  for (var g = 0; g < gems.length; g++) {
    var gs = Math.max(2, Math.floor(r * 0.07));
    c.fillRect(Math.floor(gems[g][0] - gs), Math.floor(gems[g][1] - gs), gs * 2, gs * 2);
  }
};

/* --- Безумный Маг: мантия, шляпа, третий глаз, кристаллы --- */
Boss.prototype.drawMageBody = function (c, r, col, dark, flash) {
  var t = this.t;

  /* Мантия */
  c.fillStyle = flash ? '#ffffff' : dark;
  c.beginPath();
  c.moveTo(0, -r * 0.5);
  c.quadraticCurveTo(r * 0.85, r * 0.1, r * 1.02, r * 1.05);
  c.lineTo(-r * 1.02, r * 1.05);
  c.quadraticCurveTo(-r * 0.85, r * 0.1, 0, -r * 0.5);
  c.closePath();
  c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 4; c.stroke();

  /* Подол мантии — зубцы */
  c.fillStyle = flash ? '#ffffff' : '#08182f';
  for (var i = -2; i <= 2; i++) {
    c.beginPath();
    c.moveTo(i * r * 0.38 - r * 0.1, r * 1.02);
    c.lineTo(i * r * 0.38 + r * 0.1, r * 1.02);
    c.lineTo(i * r * 0.38, r * 1.22);
    c.closePath(); c.fill();
  }

  /* Голова */
  c.fillStyle = '#0a0714';
  c.beginPath(); c.arc(0, -r * 0.52, r * 0.4, 0, 6.2832); c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke();

  /* Два глаза */
  var eyeCol = this.phase >= 3 ? '#ffffff' : col;
  var es = Math.max(3, Math.floor(r * 0.1));
  c.fillStyle = eyeCol;
  c.fillRect(Math.floor(-r * 0.18 - es / 2), Math.floor(-r * 0.58 - es / 2), es, es);
  c.fillRect(Math.floor(r * 0.18 - es / 2), Math.floor(-r * 0.58 - es / 2), es, es);

  /* Третий глаз — ромб на лбу */
  var te = r * 0.11;
  c.fillStyle = this.phase >= 2 ? '#ffe8a8' : col;
  c.beginPath();
  c.moveTo(0, -r * 0.82 - te);
  c.lineTo(te, -r * 0.82);
  c.lineTo(0, -r * 0.82 + te);
  c.lineTo(-te, -r * 0.82);
  c.closePath(); c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 1.5; c.stroke();

  /* Шляпа */
  c.fillStyle = flash ? '#ffffff' : dark;
  c.beginPath();
  c.moveTo(0, -r * 1.85);
  c.lineTo(r * 0.5, -r * 0.92);
  c.lineTo(-r * 0.5, -r * 0.92);
  c.closePath();
  c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke();
  /* Поля */
  c.beginPath();
  c.ellipse(0, -r * 0.9, r * 0.78, r * 0.16, 0, 0, 6.2832);
  c.fill();
  c.stroke();
  /* Лента и звёзды */
  c.fillStyle = col;
  c.fillRect(Math.floor(-r * 0.5), Math.floor(-r * 1.02), Math.floor(r), Math.max(2, Math.floor(r * 0.07)));
  var stars = [[0, -r * 1.45], [-r * 0.22, -r * 1.2], [r * 0.24, -r * 1.24]];
  for (var s = 0; s < stars.length; s++) {
    var sz = Math.max(2, Math.floor(r * 0.055));
    c.fillRect(Math.floor(stars[s][0] - sz), Math.floor(stars[s][1] - sz), sz * 2, sz * 2);
  }

  /* Кристаллы в руках */
  for (var k = -1; k <= 1; k += 2) {
    var cx = k * r * 0.86;
    var cy = r * 0.42 + Math.sin(t * 2 + k) * r * 0.06;
    var cs = Math.max(4, Math.floor(r * 0.13));
    c.fillStyle = '#000';
    c.fillRect(Math.floor(cx - cs), Math.floor(cy - cs), cs * 2, cs * 2);
    c.fillStyle = flash ? '#ffffff' : col;
    c.fillRect(Math.floor(cx - cs * 0.65), Math.floor(cy - cs * 0.65), Math.floor(cs * 1.3), Math.floor(cs * 1.3));
    c.fillStyle = '#ffffff';
    c.fillRect(Math.floor(cx - cs * 0.25), Math.floor(cy - cs * 0.25), Math.max(1, Math.floor(cs * 0.5)), Math.max(1, Math.floor(cs * 0.5)));
  }
};

/* --- Вечный Страж: плиты, визор, ядро, кулаки --- */
Boss.prototype.drawTitanBody = function (c, r, col, dark, flash) {
  var t = this.t;

  /* Кулаки */
  for (var f = -1; f <= 1; f += 2) {
    var fs = r * 0.34;
    var fx = f * r * 0.88;
    var fy = r * 0.5 + Math.sin(t * 1.8 + f) * r * 0.05;
    c.fillStyle = flash ? '#ffffff' : dark;
    c.fillRect(Math.floor(fx - fs), Math.floor(fy - fs), Math.floor(fs * 2), Math.floor(fs * 2));
    c.strokeStyle = '#000'; c.lineWidth = 3;
    c.strokeRect(Math.floor(fx - fs), Math.floor(fy - fs), Math.floor(fs * 2), Math.floor(fs * 2));
    c.strokeStyle = col; c.lineWidth = 1.5;
    c.strokeRect(Math.floor(fx - fs * 0.65), Math.floor(fy - fs * 0.65), Math.floor(fs * 1.3), Math.floor(fs * 1.3));
  }

  /* Корпус-гексагон */
  c.fillStyle = dark;
  c.beginPath();
  for (var i = 0; i < 6; i++) {
    var a = (i / 6) * 6.2832 - Math.PI / 2;
    var px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 5; c.stroke();
  c.strokeStyle = col; c.lineWidth = 2.5; c.stroke();

  /* Наплечники */
  for (var s = -1; s <= 1; s += 2) {
    var sx = s * r * 0.82;
    var sw = r * 0.46;
    c.fillStyle = flash ? '#ffffff' : '#241408';
    c.beginPath();
    c.moveTo(sx - sw, -r * 0.42);
    c.lineTo(sx + sw, -r * 0.55);
    c.lineTo(sx + sw * 0.8, -r * 0.05);
    c.lineTo(sx - sw * 0.8, -r * 0.05);
    c.closePath();
    c.fill();
    c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke();
    c.strokeStyle = '#ffe8a8'; c.lineWidth = 1.5; c.stroke();
  }

  /* Грудная пластина */
  c.fillStyle = flash ? '#ffffff' : '#3a1e08';
  c.fillRect(Math.floor(-r * 0.5), Math.floor(-r * 0.28), Math.floor(r), Math.floor(r * 0.62));
  c.strokeStyle = '#000'; c.lineWidth = 3;
  c.strokeRect(Math.floor(-r * 0.5), Math.floor(-r * 0.28), Math.floor(r), Math.floor(r * 0.62));

  /* Ядро — вращающийся ромб */
  var corePulse = 1 + Math.sin(t * 4) * 0.12;
  var cs = r * 0.24 * corePulse;
  c.save();
  c.translate(0, r * 0.02);
  c.rotate(t * 0.9);
  c.fillStyle = '#000';
  c.fillRect(Math.floor(-cs - 2), Math.floor(-cs - 2), Math.floor(cs * 2 + 4), Math.floor(cs * 2 + 4));
  c.fillStyle = flash ? '#ffffff' : (this.phase >= 3 ? '#fff3c4' : '#ffd166');
  c.fillRect(Math.floor(-cs), Math.floor(-cs), Math.floor(cs * 2), Math.floor(cs * 2));
  c.fillStyle = '#ffffff';
  c.fillRect(Math.floor(-cs * 0.35), Math.floor(-cs * 0.35), Math.floor(cs * 0.7), Math.floor(cs * 0.7));
  c.restore();

  /* Шлем */
  c.fillStyle = flash ? '#ffffff' : '#241408';
  c.beginPath();
  c.moveTo(-r * 0.62, -r * 0.42);
  c.lineTo(-r * 0.5, -r * 1.06);
  c.lineTo(r * 0.5, -r * 1.06);
  c.lineTo(r * 0.62, -r * 0.42);
  c.closePath();
  c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 4; c.stroke();
  c.strokeStyle = '#ffe8a8'; c.lineWidth = 1.5; c.stroke();

  /* Визор со щелью */
  var visorCol = this.phase >= 3 ? '#ffffff' : (this.attackFlash > 0 ? '#fff6c8' : '#ffb347');
  c.fillStyle = '#05030b';
  c.fillRect(Math.floor(-r * 0.42), Math.floor(-r * 0.82), Math.floor(r * 0.84), Math.floor(r * 0.22));
  c.fillStyle = visorCol;
  var vw = Math.floor(r * 0.3);
  c.fillRect(Math.floor(-r * 0.38), Math.floor(-r * 0.75), vw, Math.max(2, Math.floor(r * 0.06)));
  c.fillRect(Math.floor(r * 0.08), Math.floor(-r * 0.75), vw, Math.max(2, Math.floor(r * 0.06)));

  /* Рога шлема */
  c.strokeStyle = '#000';
  c.lineWidth = 8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-r * 0.44, -r * 1.04); c.lineTo(-r * 0.7, -r * 1.5);
  c.moveTo(r * 0.44, -r * 1.04); c.lineTo(r * 0.7, -r * 1.5);
  c.stroke();
  c.strokeStyle = '#ffe8a8';
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(-r * 0.44, -r * 1.04); c.lineTo(-r * 0.7, -r * 1.5);
  c.moveTo(r * 0.44, -r * 1.04); c.lineTo(r * 0.7, -r * 1.5);
  c.stroke();
};

/* ================= ИГРОК ================= */
function Player(x, y) {
  this.x = x; this.y = y;
  this.vx = 0; this.vy = 0;
  this.radius = 15;
  this.maxHp = 100; this.hp = 100; this.hpRegen = 0;
  this.maxMana = 100; this.mana = 100; this.manaRegen = 7;
  this.speed = 215;
  this.damageMul = 1; this.critChance = 0.05; this.critMul = 2;
  this.cooldownMul = 1;
  this.projectiles = 1; this.lifesteal = 0; this.armor = 0;
  this.boltBurn = 0; this.boltPierce = 0;
  this.level = 1; this.xp = 0; this.xpNext = 8;
  this.cd = [0, 0, 0, 0, 0];
  this.facing = 0; this.bob = 0;
  this.hurtFlash = 0; this.castFlash = 0;
  this.dead = false;
  this.runeAngle = 0;
  this.invulnTimer = 0;
  this.dashTimer = 0;
  this.dashVx = 0; this.dashVy = 0;
  this.maxDashCharges = 2;
  this.dashCharges = 2;
  this.dashRecharge = 0;
  this.metaNovaDmg = 0;
  this.metaFireBurn = 0;
  this.metaChainRange = 0;
  this.metaFireHoming = 0;
  this.spellCostMod = [1, 1, 1, 1, 1];
  this.spellCdMod = [1, 1, 1, 1, 1];
  this.spellDisabled = [false, false, false, false, false];
  this.chainMaxJumps = 4;
  this.upgradeCounts = {};
  this.runeCounts = {};
  this.evolutions = {};
  this.relics = [];
  this.spellCostMul = 1;
  this.dashRechargeBase = 1.2;
  this.berserk = false;
  this.closeRangeBonus = 0;
  this.chainStun = false;
  this.deathExplodeBurn = false;
  this.slowVuln = 1;
  this.relicEcho = false;
  this.relicEmber = false;
  this.relicMirror = false;
  this.relicSoulMul = 1;
  this.relicLumen = false;
  this.relicGrasp = 0;
  this.relicThorn = 0;
  /* Смертельная причина и новые механики классов/рун */
  this.lastHurt = null;
  this.aoeMul = 1;
  this.focusCast = false;
  this.killMana = 0;
  this.stillFocus = false;
  this.stillTimer = 0;
  this.chainKillBonus = 0;
  this.frozenExecute = 0;
  this.exposeBonus = 1;
  this._lastX = x; this._lastY = y;
}
Player.prototype.addXp = function (n) {
  this.xp += n;
  var lv = 0;
  while (this.xp >= this.xpNext) {
    this.xp -= this.xpNext;
    this.level++;
    this.xpNext = Math.round(this.xpNext * 1.42 + 4);
    lv++;
  }
  return lv;
};
Player.prototype.hurt = function (d, src) {
  if (this.invulnTimer > 0) return 0;
  var real = d * (1 - this.armor);
  this.hp -= real;
  this.hurtFlash = 0.25;
  /* Источник последнего урона — из него собирается причина смерти */
  if (src) this.lastHurt = { amount: real, src: src, icon: (src.icon || '☠'), color: src.color || '#ff5b6e' };
  else this.lastHurt = { amount: real, src: { name: 'Неизвестно' }, icon: '☠', color: '#ff5b6e' };
  if (this.hp <= 0) { this.hp = 0; this.dead = true; }
  return real;
};
Player.prototype.heal = function (n) { this.hp = Math.min(this.maxHp, this.hp + n); };

Player.prototype.dash = function (angle) {
  if (this.dashCharges <= 0 || this.dashTimer > 0 || this.dead) return false;
  this.dashCharges--;
  if (this.dashRecharge <= 0) this.dashRecharge = this.dashRechargeBase;
  this.dashTimer = 0.16;
  this.dashVx = Math.cos(angle) * 850;
  this.dashVy = Math.sin(angle) * 850;
  this.facing = angle;
  return true;
};

Player.prototype.update = function (dt, mx, my) {
  var len = Math.sqrt(mx * mx + my * my);
  this._prevX = this.x; this._prevY = this.y;
  if (len > 1) { mx /= len; my /= len; }
  if (this.dashTimer > 0) {
    this.dashTimer -= dt;
    this.x += this.dashVx * dt;
    this.y += this.dashVy * dt;
    this.vx = this.dashVx * 0.4;
    this.vy = this.dashVy * 0.4;
  } else {
    this.vx = Utils.damp(this.vx, mx * this.speed, 22, dt);
    this.vy = Utils.damp(this.vy, my * this.speed, 22, dt);
    this.x += this.vx * dt; this.y += this.vy * dt;
  }
  if (this.dashCharges < this.maxDashCharges) {
    if (this.dashRecharge > 0) this.dashRecharge -= dt;
    if (this.dashRecharge <= 0) {
      this.dashCharges++;
      if (this.dashCharges < this.maxDashCharges) this.dashRecharge = this.dashRechargeBase;
    }
  }
  if (len > 0.05) this.facing = Math.atan2(this.vy, this.vx);
  this.bob += dt * (len > 0.05 ? 11 : 2.5);
  this.runeAngle += dt * 0.7;
  this.mana = Math.min(this.maxMana, this.mana + this.manaRegen * dt);
  if (this.hpRegen > 0) this.heal(this.hpRegen * dt);
  for (var i = 0; i < this.cd.length; i++) if (this.cd[i] > 0) this.cd[i] = Math.max(0, this.cd[i] - dt);
  /* Ключевая руна «Неподвижная печать»: стоя на месте копится фокус */
  if (this.stillFocus) {
    var moved = Utils.dist(this.x, this.y, this._prevX || this.x, this._prevY || this.y);
    if (moved > this.speed * dt * 0.2 + 0.6) this.stillTimer = 0;
    else this.stillTimer = Math.min(2, this.stillTimer + dt);
  }
  if (this.hurtFlash > 0) this.hurtFlash -= dt;
  if (this.castFlash > 0) this.castFlash -= dt;
  if (this.invulnTimer > 0) this.invulnTimer -= dt;
};
Player.prototype.drawRune = function (c) {
  var perfMode = (typeof Game !== 'undefined' && Game.performanceMode);
  c.save();
  c.translate(this.x, this.y);
  if (!perfMode) {
    var pulse = 0.9 + Math.sin(this.runeAngle * 3) * 0.1;
    c.rotate(this.runeAngle);
    c.scale(pulse, pulse);
  }
  c.strokeStyle = 'rgba(181, 107, 255, 0.45)';
  c.lineWidth = 2;
  c.beginPath(); c.arc(0, 0, this.radius + 12, 0, 6.2832); c.stroke();
  c.strokeStyle = 'rgba(181, 107, 255, 0.65)';
  c.lineWidth = 2;
  c.beginPath();
  for (var i = 0; i < 6; i++) {
    var a = (i / 6) * 6.2832;
    var px = Math.cos(a) * (this.radius + 8);
    var py = Math.sin(a) * (this.radius + 8);
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.stroke();
  c.restore();
};
Player.prototype.draw = function (c) {
  var r = this.radius;
  var bobY = Math.floor(Math.sin(this.bob) * 1.5);
  var perfMode = (typeof Game !== 'undefined' && Game.performanceMode);

  if (this.invulnTimer > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    Sprites.drawGlow(c, this.x, this.y, r * 2.5, '#88ddff', 0.35);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 0.55 + Math.sin(performance.now() * 0.015) * 0.25;
    c.strokeStyle = '#88ddff';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(this.x, this.y, r + 14, 0, 6.2832);
    c.stroke();
    c.restore();
  }

  this.drawRune(c);
  c.save();
  c.translate(this.x, this.y + bobY);

  c.globalAlpha = 0.35;
  c.fillStyle = '#000';
  c.beginPath();
  c.ellipse(0, r * 0.9, r * 0.9, r * 0.36, 0, 0, 6.2832);
  c.fill();
  c.globalAlpha = 1;

  if (!perfMode) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    var auraA = 0.25 + Math.sin(this.bob * 0.6) * 0.06;
    Sprites.drawGlow(c, 0, 0, r * 3.1, '#8c6eff', auraA);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  var flash = this.hurtFlash > 0;
  // Мантия
  c.fillStyle = flash ? '#ff8b9a' : '#2a1c52';
  c.beginPath();
  c.moveTo(0, -r * 1.15);
  c.quadraticCurveTo(r * 1.15, -r * 0.1, r * 0.95, r * 1.05);
  c.lineTo(-r * 0.95, r * 1.05);
  c.quadraticCurveTo(-r * 1.15, -r * 0.1, 0, -r * 1.15);
  c.fill();
  // PIXEL ART: чёрный контур
  c.strokeStyle = '#000';
  c.lineWidth = 2;
  c.stroke();

  // Капюшон
  c.fillStyle = flash ? '#ffd0d6' : '#4a2f96';
  c.beginPath();
  c.arc(0, -r * 0.55, r * 0.62, 0, 6.2832);
  c.fill();
  c.strokeStyle = '#000';
  c.lineWidth = 2;
  c.stroke();

  // Лицо
  c.fillStyle = '#0a0714';
  c.beginPath(); c.arc(0, -r * 0.52, r * 0.40, 0, 6.2832); c.fill();

  // Глаза — пиксели
  var eyeSize = 3;
  c.fillStyle = this.castFlash > 0 ? '#ffffff' : '#8ad4ff';
  c.fillRect(Math.floor(-r * 0.16 - 1.5), Math.floor(-r * 0.55 - 1.5), eyeSize, eyeSize);
  c.fillRect(Math.floor(r * 0.16 - 1.5), Math.floor(-r * 0.55 - 1.5), eyeSize, eyeSize);

  // Посох
  c.rotate(this.facing);
  c.strokeStyle = '#000';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(r * 0.6, r * 0.5);
  c.lineTo(r * 1.55, -r * 0.35);
  c.stroke();
  c.strokeStyle = '#6b4a2a';
  c.lineWidth = 2;
  c.stroke();

  // Кристалл
  var cs = this.castFlash > 0 ? 6 : 4;
  c.fillStyle = this.castFlash > 0 ? '#ffffff' : '#8ad4ff';
  c.fillRect(
    Math.floor(r * 1.55 - cs/2),
    Math.floor(-r * 0.35 - cs/2),
    cs, cs
  );
  c.strokeStyle = '#000';
  c.lineWidth = 1.5;
  c.strokeRect(
    Math.floor(r * 1.55 - cs/2),
    Math.floor(-r * 0.35 - cs/2),
    cs, cs
  );

  c.restore();
};
