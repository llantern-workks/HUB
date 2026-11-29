/* КВОТА — экраны: заголовок, убежище, магазин, итоги, пауза. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var overlay = null;

  function init() {
    overlay = document.getElementById('overlay');
  }

  function clear() {
    if (overlay) overlay.innerHTML = '';
  }

  function screen(html, cls) {
    clear();
    var d = document.createElement('div');
    d.className = 'screen fade-in ' + (cls || '');
    d.innerHTML = html;
    overlay.appendChild(d);
    return d;
  }

  function bind(rootEl, map) {
    var nodes = rootEl.querySelectorAll('[data-act]');
    for (var i = 0; i < nodes.length; i++) {
      (function (node) {
        node.addEventListener('click', function () {
          var act = node.getAttribute('data-act');
          if (map[act]) map[act](node);
        });
      })(nodes[i]);
    }
  }

  var CONTROLS = '' +
    '<div class="hintline">' +
    '<kbd>WASD</kbd> идти · <kbd>Shift</kbd> бег · <kbd>Ctrl</kbd> присесть · ' +
    '<kbd>E</kbd> взаимодействие (удерживать) · <kbd>ПКМ</kbd> угрожать · ' +
    '<kbd>R</kbd> вырубить сзади · <kbd>Tab</kbd> карта · <kbd>Esc</kbd> пауза' +
    '</div>';

  function title(handlers) {
    var d = screen('' +
      '<h1 class="title">КВ<span>О</span>ТА</h1>' +
      '<div class="subtitle">одна ночь · один район · чужие деньги</div>' +
      '<div class="cols">' +
      '<div>' +
      '<p class="lede">Город спит. Ты — нет. Обчищай прохожих, заходи в магазины, квартиры и дома, ' +
      'тащи всё, что плохо лежит, и до рассвета принеси в убежище сумму, которую требуют твои хозяева.</p>' +
      '<p class="lede">Чем больше шума — тем больше звёзд розыска. Чем больше добычи в руках — тем медленнее шаг. ' +
      'Квота считается только по тому, что донесено до убежища.</p>' +
      CONTROLS +
      '</div>' +
      '<div>' +
      '<div class="kv"><span>Версия</span><b>прототип 0.1</b></div>' +
      '<div class="kv"><span>Район</span><b>генерируется заново</b></div>' +
      '<div class="kv"><span>Ночей до смены района</span><b>3</b></div>' +
      '<div class="btnrow"><button class="btn primary" data-act="start">Выйти на дело</button></div>' +
      '<div class="hintline">Сохранение — в браузере. Первый запуск создаёт новый профиль.</div>' +
      '</div>' +
      '</div>', '');
    bind(d, { start: handlers.start });
  }

  function upgHtml(u, lvl, stash) {
    var maxed = lvl >= u.max;
    var price = maxed ? 0 : u.cost[lvl];
    var poor = !maxed && stash < price;
    var pips = '';
    for (var i = 0; i < u.max; i++) pips += i < lvl ? '●' : '○';
    return '' +
      '<div class="upg ' + (maxed ? 'maxed' : poor ? 'poor' : '') + '" data-act="buy" data-id="' + u.id + '">' +
      '<div class="name">' + u.name + '<span class="pips">' + pips + '</span></div>' +
      '<div class="desc">' + u.desc + '</div>' +
      '<div class="price">' + (maxed ? 'максимум' : price + ' монет') + '</div>' +
      '</div>';
  }

  function hub(data, handlers) {
    var save = data.save;
    var tier = save.tier;
    var cfg = TG.night(tier);
    var ups = TG.UPGRADES.map(function (u) {
      return upgHtml(u, save.upgrades[u.id] | 0, save.stash);
    }).join('');

    var wins = save.stats.wins | 0;
    var d = screen('' +
      '<h2>Убежище</h2>' +
      '<div class="cols">' +
      '<div>' +
      '<div class="row" style="justify-content:flex-start;gap:18px;align-items:baseline">' +
      '<div class="big">' + save.stash + '</div>' +
      '<div style="color:var(--dim);font-size:11px;letter-spacing:.14em">МОНЕТ В ЗАНАЧКЕ</div>' +
      '</div>' +
      '<div style="height:18px"></div>' +
      '<div class="kv"><span>Следующая ночь</span><b>' + cfg.label + '</b></div>' +
      '<div class="kv"><span>Квота</span><b>' + cfg.quota + '</b></div>' +
      '<div class="kv"><span>Время до рассвета</span><b>' + Math.floor(cfg.time / 60) + ' мин</b></div>' +
      '<div class="kv"><span>Полицейских в районе</span><b>' + cfg.cops + '</b></div>' +
      '<div class="kv"><span>Успешных ночей</span><b>' + wins + '</b></div>' +
      '<div class="btnrow"><button class="btn primary" data-act="night">Выйти в ночь</button></div>' +
      '<div class="hintline">Квота закрывается только деньгами, донесёнными до убежища. ' +
      'Поймали — теряешь то, что было в руках.</div>' +
      '</div>' +
      '<div>' +
      '<h3>Снаряжение</h3>' +
      '<div class="cols3" style="grid-template-columns:1fr 1fr">' + ups + '</div>' +
      '<div class="hintline" style="margin-top:14px">' +
      '<span data-act="reset" style="cursor:pointer;color:#5a6270">сбросить профиль</span>' +
      '</div>' +
      '</div>' +
      '</div>', '');

    bind(d, {
      night: handlers.night,
      buy: function (node) { handlers.buy(node.getAttribute('data-id')); },
      reset: function () {
        if (confirm('Сбросить профиль? Заначка и снаряжение исчезнут.')) handlers.reset();
      }
    });
  }

  function summary(data, handlers) {
    var run = data.run;
    var win = data.win;
    var bonus = data.bonus || 0;
    var title = win ? 'НОЧЬ ЗАКРЫТА' : (data.cause === 'caught' ? 'ТЕБЯ ВЗЯЛИ' : 'РАССВЕТ');
    var sub = win
      ? 'Квота закрыта. Хозяева довольны — пока. Следующая ночь будет богаче и опаснее.'
      : (data.cause === 'caught'
        ? 'Наручники. Всё, что было в руках, осталось на улице. Спрятанное — твоё.'
        : 'Солнце встало раньше, чем ты вернулась. Квота не закрыта, но заначка при тебе.');

    var d = screen('' +
      '<div class="result-big ' + (win ? 'win' : 'lose') + '">' + title + '</div>' +
      '<p class="lede">' + sub + '</p>' +
      '<table class="ledger">' +
      '<tr><td class="dim">Квота</td><td>' + run.quota + '</td></tr>' +
      '<tr><td class="dim">За ночь спрятано</td><td>' + data.haul + '</td></tr>' +
      '<tr><td class="dim">Осталось в руках</td><td>' + data.carryValue + '</td></tr>' +
      '<tr><td class="dim">Преступлений за ночь</td><td>' + run.crimes + '</td></tr>' +
      (win ? '<tr><td class="dim">Премия за закрытую ночь</td><td>+' + bonus + '</td></tr>' : '') +
      '<tr><td class="dim">Заначка после</td><td>' + data.newStash + '</td></tr>' +
      '</table>' +
      '<div class="btnrow"><button class="btn primary" data-act="hub">В убежище</button></div>', '');

    bind(d, { hub: handlers.hub });
  }

  function pause(handlers) {
    var d = screen('' +
      '<h2>Пауза</h2>' +
      '<p class="lede">Ночь стоит на месте.</p>' +
      CONTROLS +
      '<div class="btnrow">' +
      '<button class="btn primary" data-act="resume">Продолжить</button>' +
      '<button class="btn" data-act="quit">Бросить ночь</button>' +
      '</div>', 'dim');
    bind(d, { resume: handlers.resume, quit: handlers.quit });
  }

  TG.Menus = {
    init: init,
    clear: clear,
    title: title,
    hub: hub,
    summary: summary,
    pause: pause
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);