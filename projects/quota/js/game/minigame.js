/* КВОТА — мини-игры: отмычка и кодовый замок. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var el = null;
  var state = null;
  var keyBound = false;

  function box() {
    if (el) return el;
    el = document.createElement('div');
    el.id = 'mg';
    el.className = 'mg hidden';
    document.body.appendChild(el);
    return el;
  }

  /* Кисти/мышь: клик по шкале — толчок, клик по кнопке — цифра. */
  function bindPointer(b) {
    b.addEventListener('mousedown', function (e) {
      if (!state) return;
      var t = e.target;
      if (state.type === 'lock') {
        if (t && t.className && String(t.className).indexOf('mg-key') >= 0) { strike(); return; }
        if (t && (t.className === 'mg-bar' || t.className === 'mg-hit')) { strike(); return; }
      }
    });
  }

  function bindKeys() {
    if (keyBound) return;
    keyBound = true;
    window.addEventListener('keydown', function (e) {
      if (!state) return;
      if (e.code === 'Escape') { e.preventDefault(); cancel(); return; }
      /* Пока открыта мини-игра, игровые клавиши не должны уходить в мир. */
      e.stopPropagation();
      if (state.type === 'lock') {
        if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') {
          e.preventDefault();
          strike();
        }
      } else if (state.type === 'keypad') {
        if (e.code.indexOf('Digit') === 0) {
          e.preventDefault();
          digit(e.code.slice(5));
        } else if (e.code.indexOf('Numpad') === 0 && e.code.length === 7) {
          e.preventDefault();
          digit(e.code.slice(6));
        } else if (e.code === 'Backspace') {
          e.preventDefault();
          state.entered = state.entered.slice(0, -1);
          render();
        } else if (e.code === 'Enter') {
          e.preventDefault();
          submit();
        }
      }
    }, true);
  }

  function start(type, opts) {
    opts = opts || {};
    bindKeys();
    /* Не запускаем вторую мини-игру поверх первой: молча закрываем старую. */
    if (state) closeSilent();
    var b = box();
    b.className = 'mg';
    b.classList.remove('hidden');
    state = {
      type: type,
      opts: opts,
      t: 0,
      hits: 0,
      need: opts.need || 3,
      pos: 0.02 + Math.random() * 0.28,
      dir: 1,
      speed: opts.speed || 0.95,
      zone: opts.zone || 0.16,
      zoneAt: 0.2 + Math.random() * 0.6,
      entered: '',
      misses: 0,
      flash: 0,
      flashKind: null,
      finished: false
    };
    render();
    TG.Minigame.active = state;
    if (TG.audio) TG.audio.ui();
  }

  function closeSilent() {
    if (el) {
      el.className = 'mg hidden';
      el.innerHTML = '';
    }
    state = null;
    if (TG.Minigame) TG.Minigame.active = null;
  }

  function close() {
    closeSilent();
  }

  function finish(ok) {
    var st = state;
    if (!st || st.finished) return;
    st.finished = true;
    var opts = st.opts;
    close();
    if (ok) { if (opts.onSuccess) opts.onSuccess(); }
    else { if (opts.onFail) opts.onFail(); }
  }

  function cancel() {
    if (!state || state.finished) return;
    var opts = state.opts;
    state.finished = true;
    close();
    /* Esc принадлежит мини-игре: гасим его, чтобы игра не открыла паузу. */
    if (TG.app && TG.app.input) TG.app.input.pressed.Escape = false;
    var fn = opts.onCancel || opts.onFail;
    if (fn) fn();
  }

  function update(dt) {
    if (!state || !el) return;
    if (state.flash > 0) {
      state.flash -= dt;
      if (state.flash <= 0) {
        el.classList.remove('flash-hit');
        el.classList.remove('flash-miss');
      }
    }
    if (state.type !== 'lock' || state.finished) return;
    state.t += dt;
    state.pos += state.dir * state.speed * dt;
    if (state.pos > 1) { state.pos = 1; state.dir = -1; }
    if (state.pos < 0) { state.pos = 0; state.dir = 1; }
    paintMarker();
  }

  function flash(kind) {
    if (!el) return;
    state.flash = 0.28;
    state.flashKind = kind;
    el.classList.remove('flash-hit');
    el.classList.remove('flash-miss');
    el.classList.add(kind === 'hit' ? 'flash-hit' : 'flash-miss');
  }

  function strike() {
    if (!state || state.type !== 'lock' || state.finished) return;
    var inZone = Math.abs(state.pos - state.zoneAt) <= state.zone / 2;
    if (inZone) {
      state.hits++;
      flash('hit');
      if (TG.audio) TG.audio.pickup();
      if (state.hits >= state.need) { finish(true); return; }
      state.zoneAt = 0.12 + Math.random() * 0.72;
      state.speed = Math.min(2.2, state.speed + 0.14);
      state.zone = Math.max(0.1, state.zone - 0.012);
      render();
      paintMarker();
    } else {
      state.misses++;
      state.pos = 0;
      state.dir = 1;
      flash('miss');
      if (TG.audio) TG.audio.takedown();
      if (state.misses >= 3) { finish(false); return; }
      render();
      paintMarker();
    }
  }

  function digit(d) {
    if (!state || state.type !== 'keypad' || state.finished) return;
    if (state.entered.length >= String(state.opts.code).length) return;
    state.entered += d;
    if (TG.audio) TG.audio.ui();
    render();
    if (state.entered.length === String(state.opts.code).length) {
      setTimeout(function () { if (state && state.type === 'keypad') submit(); }, 140);
    }
  }

  function submit() {
    if (!state || state.type !== 'keypad' || state.finished) return;
    var code = String(state.opts.code);
    if (state.entered === code) {
      finish(true);
      return;
    }
    state.misses++;
    state.entered = '';
    if (TG.audio) TG.audio.takedown();
    if (state.opts.onWrong) state.opts.onWrong();
    if (state.misses >= 3) { finish(false); return; }
    render();
  }

  function render() {
    if (!state) return;
    var b = box();
    var st = state;
    var html;
    if (st.type === 'lock') {
      var marks = '';
      for (var i = 0; i < st.need; i++) marks += i < st.hits ? '<b>●</b>' : '○';
      var tries = '';
      for (var m = 0; m < 3; m++) tries += m < st.misses ? '✕' : '·';
      html = '' +
        '<div class="mg-head">' +
        '<span class="mg-title">' + (st.opts.title || 'Отмычка') + '</span>' +
        '<span class="mg-state">' + marks + ' <i>' + tries + '</i></span>' +
        '</div>' +
        '<div class="mg-bar"><i class="mg-zone"></i><b class="mg-mark"></b>' +
        '<span class="mg-tick t1"></span><span class="mg-tick t2"></span><span class="mg-tick t3"></span>' +
        '</div>' +
        '<div class="mg-hint"><kbd>Пробел</kbd> / <kbd>E</kbd> / клик — толчок, когда метка в светлой зоне. ' +
        'Три промаха — замок заклинит. <kbd>Esc</kbd> — бросить.</div>';
    } else {
      var codeLen = String(st.opts.code).length;
      var cells = '';
      for (var d = 0; d < codeLen; d++) {
        cells += '<span' + (st.entered[d] ? ' class="on"' : '') + '>' + (st.entered[d] || '·') + '</span>';
      }
      var keys = '';
      for (var n = 1; n <= 9; n++) keys += '<button data-d="' + n + '">' + n + '</button>';
      keys += '<button data-d="0" class="zero">0</button>';
      keys += '<button data-a="back" class="aux">⌫</button>';
      keys += '<button data-a="ok" class="aux ok">✓</button>';
      html = '' +
        '<div class="mg-head">' +
        '<span class="mg-title">' + (st.opts.title || 'Кодовый замок') + '</span>' +
        '<span class="mg-state">' + (st.misses ? '<i>ошибок: ' + st.misses + '/3</i>' : '') + '</span>' +
        '</div>' +
        '<div class="mg-code">' + cells + '</div>' +
        '<div class="mg-keys">' + keys + '</div>' +
        '<div class="mg-hint">Цифры или клик. <kbd>Enter</kbd> — проверить. <kbd>Esc</kbd> — отойти.</div>';
    }
    b.innerHTML = html;
    paintMarker();

    var btns = b.querySelectorAll('button');
    for (var k = 0; k < btns.length; k++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var d = btn.getAttribute('data-d');
          if (d !== null) { digit(d); return; }
          var a = btn.getAttribute('data-a');
          if (a === 'ok') submit();
          else if (a === 'back' && state) { state.entered = state.entered.slice(0, -1); render(); }
        });
      })(btns[k]);
    }
    if (!b._pointerBound) {
      b._pointerBound = true;
      bindPointer(b);
    }
  }

  function paintMarker() {
    if (!el || !state || state.type !== 'lock') return;
    var zone = el.querySelector('.mg-zone');
    var mark = el.querySelector('.mg-mark');
    if (zone) {
      zone.style.left = ((state.zoneAt - state.zone / 2) * 100) + '%';
      zone.style.width = (state.zone * 100) + '%';
    }
    if (mark) mark.style.left = (state.pos * 100) + '%';
  }

  TG.Minigame = {
    active: null,
    start: start,
    update: update,
    strike: strike,
    digit: digit,
    submit: submit,
    cancel: cancel,
    close: close,
    isActive: function () { return !!state && !state.finished; },
    getState: function () { return state; },
    _render: render
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
