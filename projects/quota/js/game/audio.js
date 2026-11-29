/* КВОТА — звук без файлов: короткие синтезированные сигналы. */
(function (root) {
  'use strict';
  var TG = root.TG || (root.TG = {});

  var ctx = null;
  var muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (e) { ctx = null; }
    return ctx;
  }

  function beep(freq, dur, type, gain, slideTo) {
    if (muted) return;
    var c = ensure();
    if (!c) return;
    if (c.state === 'suspended') { c.resume(); }
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, c.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (muted) return;
    var c = ensure();
    if (!c) return;
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq || 1200;
    var g = c.createGain();
    g.gain.value = gain || 0.06;
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start();
  }

  var lastStep = 0;

  TG.audio = {
    toggle: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; },
    ui: function () { beep(420, 0.05, 'square', 0.02); },
    step: function (indoor, crouch) {
      var now = performance.now();
      if (now - lastStep < 160) return;
      lastStep = now;
      noise(0.05, crouch ? 0.012 : 0.025, indoor ? 900 : 500);
    },
    pickup: function () { beep(660, 0.09, 'triangle', 0.05, 880); },
    mug: function () { noise(0.18, 0.05, 700); beep(180, 0.2, 'sawtooth', 0.03, 90); },
    takedown: function () { noise(0.12, 0.05, 400); beep(120, 0.15, 'sine', 0.04, 70); },
    glass: function () { noise(0.35, 0.07, 3200); },
    alarm: function () { beep(880, 0.3, 'square', 0.04); },
    caught: function () { beep(300, 0.5, 'sawtooth', 0.06, 80); },
    win: function () { beep(523, 0.12, 'triangle', 0.05); setTimeout(function () { beep(659, 0.12, 'triangle', 0.05); }, 120); setTimeout(function () { beep(784, 0.22, 'triangle', 0.05); }, 240); },
    lose: function () { beep(392, 0.2, 'triangle', 0.05, 261); setTimeout(function () { beep(196, 0.45, 'triangle', 0.05, 130); }, 200); }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);