/* ============================================================
   DATA v8 — усложнение баланса, multi/pierce с maxLevel
   ============================================================ */

var RARITIES = {
  common:    { name: 'Обычное',     label: 'ОБЫЧНОЕ',    mult: 1.0, color: '#9d92c4' },
  rare:      { name: 'Редкое',      label: 'РЕДКОЕ',     mult: 1.6, color: '#4d9dff' },
  epic:      { name: 'Эпическое',   label: 'ЭПИЧЕСКОЕ',  mult: 2.4, color: '#b56bff' },
  legendary: { name: 'Легендарное', label: 'ЛЕГЕНДАРНОЕ',mult: 3.6, color: '#ffc857' }
};

function rollRarity() {
  var r = Math.random() * 100;
  if (r < 3) return 'legendary';
  if (r < 15) return 'epic';
  if (r < 40) return 'rare';
  return 'common';
}

var MAGE_CLASSES = [
  { id: 'pyromancer', icon: '🔥', name: 'Пиромант',
    desc: '+15% урона, поджог базовой атаки +4/сек. Горящий враг при смерти поджигает соседей.',
    color: '#ff7a3c' },
  { id: 'cryomancer', icon: '❄', name: 'Криомант',
    desc: 'Нова +50% урона, замедленные получают +50%. Замедлённый враг ниже 22% HP разбивается насмерть.',
    color: '#7fdcff' },
  { id: 'electromancer', icon: '⚡', name: 'Электромант',
    desc: '+20% крита, цепь по 6 врагам. Каждое убийство в цепи: +1 прыжок и +40px дальности. Мана -20%.',
    color: '#9ee8ff' }
];

var SPELL_DEFS = [
  { id: 'nova', icon: '❄', name: 'Ледяная нова', cost: 28, cooldown: 5.5, unlockedByDefault: true,
    desc: 'Взрыв холода вокруг мага. Замедляет и наносит урон всем в радиусе 175.' },
  { id: 'fireball', icon: '🔥', name: 'Огненный шар', cost: 18, cooldown: 1.5, unlockedByDefault: true,
    desc: 'Самонаводящийся снаряд. Поджигает цель. Мощный одиночный удар.' },
  { id: 'chain', icon: '⚡', name: 'Цепь молний', cost: 32, cooldown: 6.0, unlockedByDefault: true,
    desc: 'Прыгает по 4 врагам в радиусе 220px. Замедляет. Не требует цели.' },
  { id: 'meteor', icon: '☄', name: 'Метеор', cost: 40, cooldown: 12.0, unlockedByDefault: true,
    desc: 'Падает через 1 секунду в точке взгляда. AoE радиус 200, урон 120. Поджигает.' },
  { id: 'shield', icon: '🛡', name: 'Магический щит', cost: 35, cooldown: 10.0, unlockCost: 120,
    desc: '5 секунд неуязвимости. Блокирует весь урон и снаряды.' },
  { id: 'teleport', icon: '🌀', name: 'Телепорт', cost: 20, cooldown: 4.0, unlockCost: 100,
    desc: 'Рывок на 250px в направлении взгляда. 0.3 секунды неуязвимости после.' },
  { id: 'frostbolt', icon: '🧊', name: 'Ледяная стрела', cost: 22, cooldown: 3.5, unlockCost: 90,
    desc: 'Пробивает 3 врагов и сильно замедляет их. Снаряд летит быстро.' },
  { id: 'poison', icon: '☠', name: 'Ядовитое облако', cost: 30, cooldown: 8.0, unlockCost: 150,
    desc: 'Отравляет всех врагов в радиусе 150 в точке взгляда. Урон со временем.' },
  { id: 'heal', icon: '💚', name: 'Исцеление', cost: 40, cooldown: 15.0, unlockCost: 130,
    desc: 'Мгновенно восстанавливает 40% от максимума HP.' },
  { id: 'beam', icon: '💫', name: 'Лазерный луч', cost: 45, cooldown: 9.0, unlockCost: 200,
    desc: 'Прожигает всех врагов в линии 500px. Мощный мгновенный урон.' }
];

var SPELL_SLOT_MAX = 5;
var SPELL_SLOT_5_COST = 300;

var ACHIEVEMENTS = [
  { id: 'first_blood', icon: '🩸', name: 'Первая кровь', desc: 'Убить первого врага', souls: 10,
    check: function (s) { return s.totalKillsAllTime >= 1; } },
  { id: 'novice', icon: '🌟', name: 'Начинающий маг', desc: 'Убить 50 врагов всего', souls: 30,
    check: function (s) { return s.totalKillsAllTime >= 50; } },
  { id: 'serial_killer', icon: '💀', name: 'Серийный убийца', desc: '100 убийств за один забег', souls: 50,
    check: function (s) { return s.runKills >= 100; } },
  { id: 'flawless_5', icon: '✨', name: 'Без единой царапины', desc: '5 волн подряд без урона', souls: 80,
    check: function (s) { return s.flawlessWaves >= 5; } },
  { id: 'crit_streak', icon: '🎯', name: 'Критик', desc: '20 критов подряд', souls: 60,
    check: function (s) { return s.maxCritStreak >= 20; } },
  { id: 'boss_slayer', icon: '👹', name: 'Убийца богов', desc: 'Убить босса', souls: 40,
    check: function (s) { return s.bossesKilled >= 1; } },
  { id: 'blood_moon', icon: '🌑', name: 'Дитя луны', desc: 'Пережить кровавую луну', souls: 70,
    check: function (s) { return s.bloodMoonsSurvived >= 1; } },
  { id: 'collector', icon: '📖', name: 'Коллекционер', desc: 'Открыть 5 заклинаний', souls: 100,
    check: function (s) { return s.spellsUnlocked >= 5; } },
  { id: 'wave_10', icon: '🌊', name: 'Десятая волна', desc: 'Дойти до 10-й волны', souls: 50,
    check: function (s) { return s.maxWave >= 10; } },
  { id: 'wave_25', icon: '🏆', name: 'Четверть сотни', desc: 'Дойти до 25-й волны', souls: 200,
    check: function (s) { return s.maxWave >= 25; } }
];

/* ============================================================
   УЛУЧШЕНИЯ — multi/pierce теперь maxLevel 2, с фильтром
   ============================================================ */
var UPGRADES = [
  { id: 'dmg',     icon: '🗡', name: 'Острый фокус',     base: 0.20,
    desc: function (v) { return '+' + Math.round(v * 100) + '% урона'; },
    apply: function (p, v) { p.damageMul += v; } },
  { id: 'hp',      icon: '❤', name: 'Живучесть',        base: 25,
    desc: function (v) { return '+' + Math.round(v) + ' HP'; },
    apply: function (p, v) { p.maxHp += v; p.hp = p.maxHp; } },
  { id: 'regen',   icon: '✚', name: 'Регенерация',      base: 1.0,
    desc: function (v) { return '+' + v.toFixed(1) + ' HP/с'; },
    apply: function (p, v) { p.hpRegen += v; } },
  { id: 'mana',    icon: '✦', name: 'Поток маны',       base: 3,
    desc: function (v) { return '+' + Math.round(v) + ' маны/с'; },
    apply: function (p, v) { p.manaRegen += v; } },
  { id: 'maxmana', icon: '◇', name: 'Резервуар',        base: 30,
    desc: function (v) { return '+' + Math.round(v) + ' маны'; },
    apply: function (p, v) { p.maxMana += v; p.mana += v; } },
  { id: 'speed',   icon: '💨', name: 'Лёгкий шаг',      base: 0.12,
    desc: function (v) { return '+' + Math.round(v * 100) + '% скорости'; },
    apply: function (p, v) { p.speed *= 1 + v; } },
  { id: 'crit',    icon: '🎯', name: 'Точный глаз',     base: 0.08,
    desc: function (v) { return '+' + Math.round(v * 100) + '% крита'; },
    apply: function (p, v) { p.critChance += v; } },
  { id: 'critdmg', icon: '💥', name: 'Смертельный удар',base: 0.5,
    desc: function (v) { return '+' + v.toFixed(1) + '× крит'; },
    apply: function (p, v) { p.critMul += v; } },
  { id: 'cd',      icon: '⏱', name: 'Быстрые руки',    base: 0.15,
    desc: function (v) { return '-' + Math.round(v * 100) + '% кд'; },
    apply: function (p, v) { p.cooldownMul *= Math.max(0.5, 1 - v); } },

  /* multi — ограничен 2 уровнями, штраф через perShotMul в game.js */
  { id: 'multi',   icon: '✧', name: 'Расщепление',      base: 1, maxLevel: 2,
    desc: function (v) {
      var n = Math.max(1, Math.min(2, Math.round(v)));
      return '+' + n + ' снаряд · каждый -8% урона';
    },
    apply: function (p, v) {
      var n = Math.max(1, Math.min(2, Math.round(v)));
      p.projectiles += n;
    } },

  { id: 'leech',   icon: '🩸', name: 'Вампиризм',      base: 0.04,
    desc: function (v) { return '+' + Math.round(v * 100) + '% вампиризма'; },
    apply: function (p, v) { p.lifesteal += v; } },
  { id: 'armor',   icon: '🛡', name: 'Каменная кожа',   base: 0.06, maxLevel: 8,
    desc: function (v) { return '+' + Math.round(v * 100) + '% брони'; },
    apply: function (p, v) { p.armor = Math.min(0.5, p.armor + v); } },
  { id: 'burn',    icon: '🔥', name: 'Тлеющий посох',   base: 3,
    desc: function (v) { return 'Поджог ' + Math.round(v) + '/с'; },
    apply: function (p, v) { p.boltBurn += v; } },

  /* pierce — ограничен 2 уровнями */
  { id: 'pierce',  icon: '➤', name: 'Пробивание',      base: 1, maxLevel: 2,
    desc: function (v) {
      var n = Math.max(1, Math.min(2, Math.round(v)));
      return 'Пробитие +' + n;
    },
    apply: function (p, v) {
      var n = Math.max(1, Math.min(2, Math.round(v)));
      p.boltPierce += n;
    } }
];

/* ============================================================
   АПГРЕЙДЫ С ЦЕНОЙ — сильный бафф за реальный минус
   offset — то, что карточка отнимает. Показывается в описании.
   ============================================================ */
var TRADEOFF_UPGRADES = [
  { id: 'glass',   icon: '🔮', name: 'Стеклянная пушка', base: 0.45, maxLevel: 2,
    desc: function (v) { return '+' + Math.round(v * 100) + '% урона · −25% HP'; },
    offset: '−25% HP',
    apply: function (p, v) {
      p.damageMul += v;
      p.maxHp = Math.max(30, Math.round(p.maxHp * 0.75));
      p.hp = Math.min(p.hp, p.maxHp);
    } },

  { id: 'overload', icon: '⚡', name: 'Перегрузка',      base: 0.25, maxLevel: 2,
    desc: function (v) { return '-' + Math.round(v * 100) + '% кд · +40% расход'; },
    offset: '+40% маны',
    apply: function (p, v) {
      p.cooldownMul *= Math.max(0.4, 1 - v);
      p.spellCostMul = (p.spellCostMul || 1) * 1.4;
    } },

  { id: 'berserk', icon: '🔥', name: 'Берсерк',          base: 1.0, maxLevel: 1,
    desc: function () { return '+1% урона за 1% потерянного HP'; },
    offset: 'нужен низкий HP',
    apply: function (p) { p.berserk = true; } },

  { id: 'sacrifice', icon: '◇', name: 'Жертва',          base: 1, maxLevel: 2,
    desc: function () { return '+1 снаряд · −25% маны'; },
    offset: '−25% маны',
    apply: function (p) {
      p.projectiles += 1;
      p.maxMana = Math.max(30, Math.round(p.maxMana * 0.75));
      p.mana = Math.min(p.mana, p.maxMana);
    } },

  { id: 'countdown', icon: '⏳', name: 'Обратный отсчёт', base: 0.6, maxLevel: 1,
    desc: function (v) { return '+' + Math.round(v * 100) + '% урона ближе 150px · −20% дальше'; },
    offset: 'слабнет на дистанции',
    apply: function (p, v) { p.closeRangeBonus = v; } },

  { id: 'frenzy',  icon: '🩸', name: 'Азарт',            base: 0.35, maxLevel: 2,
    desc: function (v) { return '+' + Math.round(v * 100) + '% скорости · −15% брони'; },
    offset: '−15% брони',
    apply: function (p, v) {
      p.speed *= 1 + v;
      p.armor = Math.max(0, p.armor - 0.15);
    } }
];

/* ============================================================
   ЭВОЛЮЦИИ ЗАКЛИНАНИЙ — открываются при выполнении условия
   ============================================================ */
var EVOLUTIONS = [
  { id: 'volley', icon: '🌠', name: 'Веер',
    desc: '+2 снаряда и +10% урона. Базовый выстрел становится шквалом.',
    need: function (p) { return p.projectiles >= 3; },
    needText: '3+ снаряда',
    apply: function (p) { p.projectiles += 2; p.damageMul += 0.10; p.evolutions.volley = true; } },

  { id: 'lance', icon: '🔱', name: 'Копьё',
    desc: 'Базовый снаряд пронзает всё на пути и поджигает.',
    need: function (p) { return p.boltPierce >= 2; },
    needText: 'Пробитие 2+',
    apply: function (p) { p.boltPierce += 6; p.boltBurn += 4; p.evolutions.lance = true; } },

  { id: 'storm', icon: '⛈', name: 'Гроза',
    desc: 'Цепь молний бьёт на +2 врага и оглушает их на 0.4с.',
    need: function (p) { return p.chainMaxJumps >= 4; },
    needText: 'Цепь 4+ прыжков',
    apply: function (p) { p.chainMaxJumps += 2; p.chainStun = true; p.evolutions.storm = true; } },

  { id: 'inferno', icon: '🌋', name: 'Инферно',
    desc: 'Поджог усиливается вдвое, а горящие враги взрываются при смерти.',
    need: function (p) { return p.boltBurn >= 6; },
    needText: 'Поджог 6+/с',
    apply: function (p) { p.boltBurn *= 2; p.deathExplodeBurn = true; p.evolutions.inferno = true; } },

  { id: 'glacier', icon: '🧊', name: 'Ледник',
    desc: 'Замедленные враги получают +45% урона и не могут ускоряться.',
    need: function (p) { return p.evolutions.volley || p.boltPierce >= 1; },
    needText: 'Любое пробитие',
    apply: function (p) { p.slowVuln = 1.45; p.evolutions.glacier = true; } },

  { id: 'vampire', icon: '🦇', name: 'Кровавый пакт',
    desc: 'Вампиризм +6%, но −20% максимального HP.',
    need: function (p) { return p.lifesteal >= 0.04; },
    needText: 'Вампиризм 4%+',
    apply: function (p) {
      p.lifesteal += 0.06;
      p.maxHp = Math.max(30, Math.round(p.maxHp * 0.8));
      p.hp = Math.min(p.hp, p.maxHp);
      p.evolutions.vampire = true;
    } }
];

/* ============================================================
   РЕЛИКВИИ — выбор 1 из 2 после убийства босса
   ============================================================ */
var RELICS = [
  { id: 'echo',   icon: '🔁', name: 'Эхо',            desc: 'Снаряды при попадании выпускают 1 осколок в соседа',
    apply: function (p) { p.relicEcho = true; } },
  { id: 'ember',  icon: '♨', name: 'Угли',            desc: 'Смерть врага поджигает всех в радиусе 90',
    apply: function (p) { p.relicEmber = true; } },
  { id: 'mirror', icon: '🪞', name: 'Отражение',      desc: 'Щит/неуязвимость отражает снаряды обратно',
    apply: function (p) { p.relicMirror = true; } },
  { id: 'vessel', icon: '⚱', name: 'Сосуд душ',       desc: '+25% получаемых душ за забег',
    apply: function (p) { p.relicSoulMul = (p.relicSoulMul || 1) * 1.25; } },
  { id: 'anchor', icon: '⚓', name: 'Якорь',           desc: 'Рывок получает +1 заряд и −30% восстановление',
    apply: function (p) {
      p.maxDashCharges += 1; p.dashCharges = p.maxDashCharges;
      p.dashRechargeBase = 0.84;
    } },
  { id: 'lumen',  icon: '💡', name: 'Светоч',          desc: '+0.3 маны за каждого убитого врага',
    apply: function (p) { p.relicLumen = true; } },
  { id: 'grasp',  icon: '✋', name: 'Хватка',          desc: 'Заклинания накладывают статус дважды',
    apply: function (p) { p.relicGrasp = 0.35; } },
  { id: 'thorn',  icon: '🌵', name: 'Тернии',          desc: 'Враги при касании получают 25 урона',
    apply: function (p) { p.relicThorn = 25; } }
];

/* ============================================================
   КЛЮЧЕВЫЕ РУНЫ — меняют правила, а не цифры.
   Архетип важнее статов: каждая ломает один из базовых законов.
   ============================================================ */
var KEY_RUNES = [
  { id: 'k_focus', icon: '🎯', name: 'Единый фокус', key: true,
    desc: 'Кд заклинаний −50%, все снаряды бьют в одну точку. Урон по площади −25%.',
    apply: function (p) {
      p.cooldownMul *= 0.5;
      p.focusCast = true;
      p.aoeMul = (p.aoeMul || 1) * 0.75;
    } },

  { id: 'k_mana', icon: '◈', name: 'Голодный резонанс', key: true,
    desc: 'Мана почти не течёт (−80%), но заклинания дешевле на 30%, а убийство даёт 6 ✦.',
    apply: function (p) {
      p.manaRegen *= 0.2;
      p.spellCostMul = (p.spellCostMul || 1) * 0.7;
      p.killMana = (p.killMana || 0) + 6;
    } },

  { id: 'k_blood', icon: '🩸', name: 'Тонкая кровь', key: true,
    desc: '−40% максимального HP, +45% урона и +2% вампиризма. Жить придётся на грани.',
    apply: function (p) {
      p.maxHp = Math.max(30, Math.round(p.maxHp * 0.6));
      p.hp = Math.min(p.hp, p.maxHp);
      p.damageMul *= 1.45;
      p.lifesteal += 0.02;
    } },

  { id: 'k_still', icon: '🗿', name: 'Неподвижная печать', key: true,
    desc: 'Стоишь на месте 0.9с — урон +60%. Двинулся — бонус пропадает.',
    apply: function (p) {
      p.stillFocus = true;
    } }
];

/* ============================================================
   РУНЫ УРОВНЯ — мелкие награды за уровень.
   Выбор из 3 при каждом level-up, не конкурируют с карточками волн.
   ============================================================ */
var RUNES = [
  { id: 'r_crit',    icon: '🎯', name: 'Метка охотника', desc: '+6% крита',
    apply: function (p) { p.critChance += 0.06; } },
  { id: 'r_critdmg', icon: '💥', name: 'Тяжёлый удар',   desc: '+0.25× крит',
    apply: function (p) { p.critMul += 0.25; } },
  { id: 'r_pierce',  icon: '➤', name: 'Острый наконечник', desc: '+1 пробитие',
    apply: function (p) { p.boltPierce += 1; } },
  { id: 'r_cd',      icon: '⏱', name: 'Быстрый жест',   desc: '-5% кд заклинаний',
    apply: function (p) { p.cooldownMul = Math.max(0.35, p.cooldownMul * 0.95); } },
  { id: 'r_mana',    icon: '✦', name: 'Тихий поток',    desc: '+0.6 маны/с',
    apply: function (p) { p.manaRegen += 0.6; } },
  { id: 'r_maxmana', icon: '◇', name: 'Резонанс',       desc: '+12 маны',
    apply: function (p) { p.maxMana += 12; p.mana += 12; } },
  { id: 'r_regen',   icon: '✚', name: 'Дыхание',        desc: '+0.5 HP/с',
    apply: function (p) { p.hpRegen += 0.5; } },
  { id: 'r_hp',      icon: '❤', name: 'Стойкость',      desc: '+8 HP',
    apply: function (p) { p.maxHp += 8; p.heal(8); } },
  { id: 'r_speed',   icon: '💨', name: 'Скольжение',    desc: '+4% скорости',
    apply: function (p) { p.speed *= 1.04; } },
  { id: 'r_leech',   icon: '🩸', name: 'Жажда',         desc: '+1.5% вампиризма',
    apply: function (p) { p.lifesteal += 0.015; } },
  { id: 'r_dash',    icon: '🌀', name: 'Второе дыхание', desc: '+1 заряд рывка', maxStacks: 2,
    apply: function (p) { p.maxDashCharges += 1; p.dashCharges = p.maxDashCharges; } },
  { id: 'r_burn',    icon: '🔥', name: 'Тлеющий след',  desc: '+2 поджога посоха',
    apply: function (p) { p.boltBurn += 2; } }
];

/* ============================================================
   РЕАКЦИИ СТИХИЙ — наложение элемента на уже висящий статус
   ============================================================ */
var REACTIONS = {
  shatter: { color: '#ffd166', label: 'РАСКОЛ' },
  toxic:   { color: '#8aff4d', label: 'ТОКСИН' },
  fragile: { color: '#9ee8ff', label: 'ХРУПКОСТЬ' },
  plasma:  { color: '#e8b3ff', label: 'ПЛАЗМА' },
  steam:   { color: '#d8e8ff', label: 'ПАР' }
};

var META_STATS = [
  { id: 'hp',       icon: '❤', name: 'Здоровье',    baseCost: 50, costScale: 1.6, maxLevel: 5,
    desc: function (lvl) { return '+' + (lvl * 10) + ' HP'; },
    apply: function (p, lvl) { p.maxHp += 10 * lvl; p.hp = p.maxHp; } },
  { id: 'manaRegen',icon: '✦', name: 'Поток маны',  baseCost: 40, costScale: 1.6, maxLevel: 5,
    desc: function (lvl) { return '+' + lvl + ' маны/с'; },
    apply: function (p, lvl) { p.manaRegen += lvl; } },
  { id: 'damage',   icon: '🗡', name: 'Сила магии', baseCost: 30, costScale: 1.7, maxLevel: 10,
    desc: function (lvl) { return '+' + (lvl * 5) + '% урона'; },
    apply: function (p, lvl) { p.damageMul += 0.05 * lvl; } },
  { id: 'speed',    icon: '💨', name: 'Проворство', baseCost: 45, costScale: 1.7, maxLevel: 5,
    desc: function (lvl) { return '+' + (lvl * 3) + '% скорости'; },
    apply: function (p, lvl) { p.speed *= 1 + 0.03 * lvl; } },
  { id: 'crit',     icon: '🎯', name: 'Меткость',   baseCost: 60, costScale: 1.8, maxLevel: 5,
    desc: function (lvl) { return '+' + (lvl * 2) + '% крита'; },
    apply: function (p, lvl) { p.critChance += 0.02 * lvl; } }
];

var META_SPELLS = [
  { id: 'novaDmg',    icon: '❄', name: 'Мощь новы',        baseCost: 80,  costScale: 1.8, maxLevel: 3,
    desc: function (lvl) { return '+' + (lvl * 15) + '% урона'; },
    apply: function (p, lvl) { p.metaNovaDmg = lvl * 0.15; } },
  { id: 'fireBurn',   icon: '🔥', name: 'Пламя фаербола',   baseCost: 70,  costScale: 1.7, maxLevel: 3,
    desc: function (lvl) { return '+' + (lvl * 2) + '/с поджога'; },
    apply: function (p, lvl) { p.metaFireBurn = lvl * 2; } },
  { id: 'chainRange', icon: '⚡', name: 'Дальность цепи',   baseCost: 70,  costScale: 1.7, maxLevel: 3,
    desc: function (lvl) { return '+' + (lvl * 30) + 'px'; },
    apply: function (p, lvl) { p.metaChainRange = lvl * 30; } },
  { id: 'fireHoming', icon: '🎯', name: 'Точность фаербола',baseCost: 120, costScale: 2.0, maxLevel: 2,
    desc: function (lvl) { return '+' + lvl + ' наведения'; },
    apply: function (p, lvl) { p.metaFireHoming = lvl; } }
];

function costFor(upg, level) {
  return Math.floor(upg.baseCost * Math.pow(upg.costScale, level));
}

/* ============================================================
   ВРАГИ И БОССЫ — роли + экспоненциальная кривая после волны 20
   ============================================================ */
var ENEMY_TYPES = {
  imp:    { hp: 22, speed: 92,  damage: 8,  radius: 12, xp: 3,  color: '#ff5b6e', colorDark: '#a02134', glyph: 'imp',    role: 'chaser',  name: 'Бес' },
  wraith: { hp: 34, speed: 122, damage: 11, radius: 13, xp: 5,  color: '#b56bff', colorDark: '#5c2a94', glyph: 'wraith', role: 'phaser',  name: 'Призрак' },
  brute:  { hp: 95, speed: 62,  damage: 20, radius: 20, xp: 12, color: '#ff9a3c', colorDark: '#8f4d00', glyph: 'brute',  role: 'charger', name: 'Громила' },
  shade:  { hp: 55, speed: 100, damage: 14, radius: 15, xp: 8,  color: '#4de0ff', colorDark: '#136b85', glyph: 'shade',  role: 'caster',  name: 'Тень' },
  acolyte:{ hp: 70, speed: 78,  damage: 10, radius: 16, xp: 14, color: '#9dff8a', colorDark: '#2f7a22', glyph: 'acolyte', role: 'support', name: 'Аколит' }
};

/* Аффиксы элит: элита получает один случайный модификатор поведения */
var ELITE_AFFIXES = {
  shield: { name: 'Щит',    color: '#7fdcff', desc: 'Удвоенный запас HP' },
  venom:  { name: 'Яд',     color: '#8aff4d', desc: 'Травит при касании' },
  berserk:{ name: 'Берсерк', color: '#ff5b6e', desc: 'Ускоряется при потере HP' },
  swift:  { name: 'Стремительный', color: '#ffc857', desc: 'Быстрее обычного элитника' }
};

var BOSS_TYPES = [
  { id: 'devourer', name: 'Пожиратель Бездны', color: '#ff3355', colorDark: '#5a1020',
    tagline: 'Вихрь, рывок и разломы пустоты' },
  { id: 'summoner', name: 'Архилич',           color: '#b56bff', colorDark: '#3a0e5e',
    tagline: 'Стаи, сферы и проклятая земля' },
  { id: 'mage',     name: 'Безумный Маг',      color: '#4d9dff', colorDark: '#0e2a52',
    tagline: 'Спираль, телепорт и рунные круги' },
  { id: 'titan',    name: 'Вечный Страж',      color: '#ff9a3c', colorDark: '#5a3010',
    tagline: 'Слэм, кольца и огненные разломы' }
];

function pickBossType(wave) {
  var idx = Math.floor(wave / 5 - 1);
  return BOSS_TYPES[((idx % BOSS_TYPES.length) + BOSS_TYPES.length) % BOSS_TYPES.length];
}

function findSpellDef(id) {
  for (var i = 0; i < SPELL_DEFS.length; i++) {
    if (SPELL_DEFS[i].id === id) return SPELL_DEFS[i];
  }
  return null;
}
