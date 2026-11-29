/* КВОТА — все числа игры в одном месте. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  TG.TILE = 32;

  /* Масштаб камеры в пикселях на тайл. 1 тайл мира = 1 единица отрисовки,
     поэтому zoom обязан быть порядка TILE, иначе в кадр влезает весь город. */
  TG.CAM = {
    street: TG.TILE,
    indoor: Math.round(TG.TILE * 1.3),
    /* Внутри дома камера подстраивается под размер комнаты: маленькие
       квартиры приближаем, большие магазины показываем целиком. */
    indoorMin: Math.round(TG.TILE * 1.30),
    indoorMax: TG.TILE * 2.6
  };

  /* Типы тайлов */
  TG.T = {
    VOID: 0,
    ROAD: 1,
    SIDEWALK: 2,
    GRASS: 3,
    ALLEY: 4,
    WALL: 5,
    WINDOW: 6,
    FLOOR: 7,
    DOOR: 8,
    PROP: 9,
    STAIRS: 10
  };

  TG.WALKABLE = {};
  TG.WALKABLE[TG.T.ROAD] = true;
  TG.WALKABLE[TG.T.SIDEWALK] = true;
  TG.WALKABLE[TG.T.GRASS] = true;
  TG.WALKABLE[TG.T.ALLEY] = true;
  TG.WALKABLE[TG.T.FLOOR] = true;
  TG.WALKABLE[TG.T.DOOR] = true;
  TG.WALKABLE[TG.T.STAIRS] = true;

  TG.SOLID = {};
  TG.SOLID[TG.T.VOID] = true;
  TG.SOLID[TG.T.WALL] = true;
  TG.SOLID[TG.T.WINDOW] = true;
  TG.SOLID[TG.T.PROP] = true;

  TG.OPAQUE = {};
  TG.OPAQUE[TG.T.VOID] = true;
  TG.OPAQUE[TG.T.WALL] = true;
  TG.OPAQUE[TG.T.PROP] = true;

  /* Ночи: тир, квота, время в секундах, копы, магазины рядом с убежищем */
  TG.NIGHTS = [
    { tier: 1, quota: 1500, time: 480, cops: 2, shops: 3, lootMul: 1.0, label: 'первая ночь' },
    { tier: 2, quota: 4000, time: 540, cops: 4, shops: 4, lootMul: 2.6, label: 'город просыпается' },
    { tier: 3, quota: 9500, time: 600, cops: 6, shops: 5, lootMul: 6.5, label: 'последняя ночь' }
  ];

  TG.CITY = { size: 105, road: 6, block: 27, sidewalk: 2, center: 52 };

  TG.PLAYER = {
    walk: 3.2,
    crouch: 1.5,
    sprint: 5.4,
    radius: 0.3,
    capacity: 12,
    weightPenalty: 0.02,
    weightFloor: 0.65,
    stamina: 100,
    sprintDrain: 18,
    staminaRegen: 22,
    staminaDelay: 0.7,
    interactRange: 1.1,
    lightRadius: 3.0
  };

  TG.NPC = {
    walk: 1.55,
    copPatrol: 2.3,
    copChase: 3.6,
    resident: 1.5,
    flee: 3.6,
    radius: 0.28,
    catchRadius: 0.5,
    repath: 0.45,
    stuckTime: 2.0
  };

  TG.SUSP = {
    fill: 1.7,
    decay: 0.36,
    loseSight: 2.0,
    searchTime: 6.0,
    searchRadius: 4.5,
    dangerSusp: 0.55
  };

  TG.VIEW = {
    range: 8.5,
    halfAngle: 0.62,
    indoorRange: 7.2,
    copRange: 9.5
  };

  TG.NOISE = {
    crouch: 1.1,
    walk: 3.2,
    sprint: 6.5,
    door: 2.6,
    lockpick: 1.6,
    glass: 10,
    scream: 9,
    mug: 5,
    takedown: 1.4,
    quiet: 0.6
  };

  TG.VIS = {
    stand: 1.0,
    crouch: 0.58,
    sprint: 1.12,
    dark: 0.55,
    hiding: 0
  };

  TG.LIGHT = {
    bright: 1.0,
    dim: 0.7,
    dark: 0.32,
    lampRadius: 7.4,
    streetLampRadius: 7.0,
    playerGlow: 2.5
  };

  /* Сколько НПС на улице и как часто их пересчитывать (производительность). */
  TG.PERF = {
    pedestrians: 30,
    pedHz: 15,
    copHz: 30,
    cullTiles: 52
  };

  /* Рутины жильцов */
  TG.ROUTINE = {
    sitChance: 0.45,
    sitTime: [8, 22],
    sleepChance: 0.5,
    sleepTime: [30, 75],
    wakeChance: 0.35
  };

  TG.HEAT = {
    max: 100,
    decay: 3.0,
    decayDelay: 5.0,
    stars: [22, 45, 70, 100],
    pick: 3,
    failPick: 18,
    mug: 10,
    witness: 8,
    alarm: 18,
    takedown: 4,
    window: 14,
    lock: 2,
    seenByCop: 14
  };

  TG.CRIME = {
    pickRange: 1.05,
    pickTime: 1.15,
    pickCrouchBonus: 0.85,
    failChance: 0.12,
    failChanceCrouch: 0.05,
    mugRange: 1.85,
    mugTime: 0.85,
    witnessRange: 7.5,
    callDelay: 2.2
  };

  TG.LOOT = {
    walletMin: 8,
    walletMax: 55,
    kinds: {
      wallet:  { name: 'Кошелёк', weight: 0.5, base: [12, 45] },
      phone:   { name: 'Телефон', weight: 0.5, base: [20, 50] },
      watch:   { name: 'Часы', weight: 0.3, base: [35, 90] },
      cash:    { name: 'Наличные', weight: 1, base: [40, 100] },
      silver:  { name: 'Серебро', weight: 1.5, base: [35, 80] },
      tv:      { name: 'Техника', weight: 3, base: [50, 100] },
      goods:   { name: 'Товар', weight: 2, base: [28, 70] },
      register:{ name: 'Касса', weight: 2, base: [80, 170] },
      safe:    { name: 'Сейф', weight: 4, base: [300, 520] },
      art:     { name: 'Картина', weight: 2.5, base: [100, 200] },
      jewel:   { name: 'Драгоценности', weight: 0.6, base: [140, 260] }
    }
  };

  TG.UPGRADES = [
    { id: 'boots', name: 'Сапоги', desc: '+6% скорости ходьбы за уровень', max: 3, cost: [900, 1800, 3200] },
    { id: 'cloak', name: 'Плащ', desc: '−8% заметности за уровень', max: 3, cost: [800, 1600, 3000] },
    { id: 'bag', name: 'Сумка', desc: '+4 к переносимому весу за уровень', max: 3, cost: [1000, 2000, 3800] },
    { id: 'picks', name: 'Отмычки', desc: '−20% времени взлома за уровень', max: 2, cost: [1200, 2400] },
    { id: 'crowbar', name: 'Лом', desc: 'Двери и окна вскрываются заметно быстрее', max: 1, cost: [1500] },
    { id: 'smoke', name: 'Дымовая шашка', desc: 'F — дым, сбивает погоню и зрение на 4 с', max: 1, cost: [2500] },
    { id: 'coins', name: 'Монеты-приманки', desc: '+2 монеты к стартовому запасу за уровень', max: 2, cost: [500, 1200] },
    { id: 'informant', name: 'Информатор', desc: 'На карте помечаются здания с деньгами', max: 1, cost: [2000] }
  ];

  /* Производные характеристики игрока от купленных улучшений */
  TG.derive = function (up) {
    up = up || {};
    var lv = function (id) { return up[id] | 0; };
    var P = TG.PLAYER;
    return {
      walkSpeed: P.walk * (1 + 0.06 * lv('boots')),
      visibility: Math.max(0.4, 1 - 0.08 * lv('cloak')),
      capacity: P.capacity + 4 * lv('bag'),
      pickMul: Math.max(0.35, 1 - 0.2 * lv('picks')),
      crowbar: lv('crowbar') > 0,
      smoke: lv('smoke') > 0 ? 1 : 0,
      coins: 1 + 2 * lv('coins'),
      informant: lv('informant') > 0
    };
  };

  TG.night = function (tier) {
    var t = Math.max(1, Math.min(3, tier | 0)) - 1;
    return TG.NIGHTS[t];
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);