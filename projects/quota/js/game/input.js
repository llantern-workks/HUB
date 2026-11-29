/* КВОТА — клавиатура и мышь. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  // Клавиши, которые блокируем ВСЕГДА, даже без модификаторов:
  // чтобы браузер не скроллил страницу, не открывал поиск по странице
  // и не уводил фокус с игры (Tab).
  var BLOCKED_KEYS = {
    Tab: 1, Space: 1,
    Backspace: 1, Delete: 1, Insert: 1,
    Home: 1, End: 1, PageUp: 1, PageDown: 1,
    ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1,
    ContextMenu: 1,
    F1: 1, F2: 1, F3: 1, F4: 1, F5: 1, F6: 1, F7: 1,
    F8: 1, F9: 1, F10: 1, F11: 1, F12: 1
  };

  function Input(canvas) {
    var self = this;
    this.canvas = canvas;
    this.down = {};
    this.pressed = {};
    // Блокировать шорткаты браузера (Ctrl+D, Ctrl+S, Alt+Left и т.п.)
    this.blockShortcuts = true;
    this.mouse = {
      x: 0, y: 0,
      wx: 0, wy: 0,
      left: false, right: false,
      leftPressed: false, rightPressed: false
    };

    // Не мешаем вводу текста, если когда-нибудь появятся input/textarea
    this._isEditable = function (el) {
      if (!el) return false;
      var tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    this._keydown = function (e) {
      if (e.repeat) return;

      var editable = self._isEditable(e.target);
      var block = false;

      if (!editable && self.blockShortcuts) {
        // Любые комбинации с Ctrl / Cmd / Alt:
        // Ctrl+D (закладка), Ctrl+S (сохранить), Ctrl+F, Ctrl+P, Ctrl+O,
        // Ctrl+R, Ctrl+U, Ctrl+J, Alt+Left/Right (навигация) и т.д.
        if (e.ctrlKey || e.metaKey || e.altKey) block = true;
        // Плюс отдельные «опасные» клавиши (скролл, фокус, функции)
        if (BLOCKED_KEYS[e.code]) block = true;
      }

      if (block) {
        e.preventDefault();
        e.stopPropagation();
      }

      // Игровая логика продолжает работать как обычно
      if (!self.down[e.code]) self.pressed[e.code] = true;
      self.down[e.code] = true;
      if (TG.audio) TG.audio.ui();
    };

    this._keyup = function (e) {
      self.down[e.code] = false;
    };

    this._mousemove = function (e) {
      var r = canvas.getBoundingClientRect();
      self.mouse.x = e.clientX - r.left;
      self.mouse.y = e.clientY - r.top;
    };

    this._mousedown = function (e) {
      if (e.button === 0) { self.mouse.left = true; self.mouse.leftPressed = true; }
      if (e.button === 2) { self.mouse.right = true; self.mouse.rightPressed = true; }
      // Блокируем автоскролл средней кнопкой мыши
      if (e.button === 1) e.preventDefault();
    };

    this._mouseup = function (e) {
      if (e.button === 0) self.mouse.left = false;
      if (e.button === 2) self.mouse.right = false;
    };

    this._blur = function () {
      self.down = {};
      self.mouse.left = false;
      self.mouse.right = false;
    };

    this._contextmenu = function (e) { e.preventDefault(); };

    window.addEventListener('keydown', this._keydown);
    window.addEventListener('keyup', this._keyup);
    window.addEventListener('mousemove', this._mousemove);
    window.addEventListener('mousedown', this._mousedown);
    window.addEventListener('mouseup', this._mouseup);
    window.addEventListener('blur', this._blur);
    window.addEventListener('contextmenu', this._contextmenu);
  }

  // Можно временно отключать блокировку (например, если в игре
  // появятся экраны с вводом текста, где нужны Ctrl+C/V/X/A)
  Input.prototype.setBlockShortcuts = function (on) {
    this.blockShortcuts = !!on;
  };

  Input.prototype.isDown = function (code) { return !!this.down[code]; };

  Input.prototype.wasPressed = function (code) { return !!this.pressed[code]; };

  Input.prototype.axis = function () {
    var x = 0, y = 0;
    if (this.down.KeyA || this.down.ArrowLeft) x -= 1;
    if (this.down.KeyD || this.down.ArrowRight) x += 1;
    if (this.down.KeyW || this.down.ArrowUp) y -= 1;
    if (this.down.KeyS || this.down.ArrowDown) y += 1;
    var len = Math.sqrt(x * x + y * y);
    if (len > 0) { x /= len; y /= len; }
    return { x: x, y: y };
  };

  Input.prototype.endFrame = function () {
    this.pressed = {};
    this.mouse.leftPressed = false;
    this.mouse.rightPressed = false;
  };

  TG.Input = Input;

})(typeof globalThis !== 'undefined' ? globalThis : this);