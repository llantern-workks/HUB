/* ============================================================================
   Х Т · hub.js · v2026-12-10-1

   то нового:
     • диная главная: игры, скины и другие проекты в одной ленте.
     • азделы-слайдер: гры · Скины · Я · збранное · ругие проекты.
     • а карточках игр: сколько раз запускали и сколько времени провели в игре.
     • аздел «едавние» убран.
     • асхалки (см. блок «СХ» в конце файла):
       – тройной клик по ✦ в шапке → слот-машина «дача»;
       – Konami-код → режим «рутализм 2.0» (Esc выключает, состояние в LS);
       – долгий клик по карточке → raw JSON записи из projects.json;
       – projects.json: "hidden": true → карточка видна только по #project=<id>.
   ============================================================================ */
(function () {
  'use strict';

  const HUB_VERSION    = '2026-12-10-1';
  const STORAGE_FAV    = 'hub_favorites_v1';
  const STORAGE_STATS  = 'hub_stats_v1';
  const CLEAN_KEY      = 'hub_cleaned_' + HUB_VERSION;
  const SKIN_FAV       = 'skin:';
  const PLAY_FLUSH_MS  = 10000;

  /* ---------------- DOM ---------------- */
  const $  = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const feed         = $('#feed');
  const searchInp    = $('#search-input');
  const loadErr      = $('#load-error');
  const statTotal    = $('#stat-total');
  const statSkins    = $('#stat-skins');
  const statFav      = $('#stat-fav');
  const statTime     = $('#stat-time');
  const heroTitle    = $('#hero-title');
  const heroSubtitle = $('#hero-subtitle');
  const viewsTrack   = $('#views-track');
  const viewsThumb   = $('#views-thumb');
  const modal        = $('#modal');
  const modalFrame   = $('#modal-frame');
  const modalIcon    = $('#modal-icon');
  const modalTitle   = $('#modal-title');
  const modalExt     = $('#modal-external');
  const skinModal        = $('#skin-modal');
  const skinModalTitle   = $('#skin-modal-title');
  const skinModalInfo    = $('#skin-modal-info');
  const skinModalCanvas  = $('#skin-modal-canvas');
  const skinModalDownload = $('#skin-modal-download');
  const toastEl      = $('#toast');
  const resetBtn     = $('#reset-btn');

  /* пасхалки */
  const eggTrigger   = $('#egg-trigger');
  const slotsEl      = $('#slots');
  const slotsStatus  = $('#slots-status');
  const slotsLever   = $('#slots-lever');

  const tagbar        = $('#tagbar');
  const tagbarTrigger = $('#tagbar-trigger');
  const tagbarLabel   = $('#tagbar-label');
  const tagbarMenu    = $('#tagbar-menu');
  const tagbarInner   = tagbarMenu ? tagbarMenu.querySelector('.tagbar__menu-inner') : null;

  /* ---------------- Тексты разделов ---------------- */
  const VIEW_META = {
    home: {
      title: 'Коллекция<br>проектов',
      sub: 'Всё понемногу: игры, скины и будущие проекты в одном месте.'
    },
    games: {
      title: 'Игры',
      sub: 'Рогалики, песочницы и эксперименты — запускаются прямо здесь.'
    },
    skins: {
      title: 'Мои<br>скины',
      sub: '3D-просмотр, скачивание и ссылки на ely.by.'
    },
    favorites: {
      title: 'Избранное',
      sub: 'Всё, что ты отметил звёздочкой.'
    },
    other: {
      title: 'Другие<br>проекты',
      sub: 'Сервер Sovereignty: панель, IP и Discord.'
    }
  };
  const VALID_VIEWS = Object.keys(VIEW_META);

  /* ---------------- State ---------------- */
  let allProjects = [];
  let allSkins    = [];
  let projectsReady = false;
  let favorites   = loadSet(STORAGE_FAV);
  let stats       = loadStats();
  let activeView  = 'home';   // home | games | skins | favorites | other
  let activeTag   = 'all';
  let query       = '';
  let openProject = null;
  let openSkin    = null;
  let skinViewers = new Map();
  let skinObserver = null;
  let playSession = null;     // { id, started }

  /* пасхалки */
  const BRUTAL_KEY = 'hub_brutal_v1';
  let eggClicks   = 0;
  let eggTimer    = null;
  let slotsBusy   = false;
  let slotsResult = null;
  let slotsToken  = 0;
  const KONAMI    = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
  let konamiPos   = 0;

  /* ---------------- Хранилище ---------------- */
  function loadSet(key) {
    try {
      const raw = localStorage.getItem(key);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) { return new Set(); }
  }
  function saveSet(key, set) {
    try { localStorage.setItem(key, JSON.stringify(Array.from(set))); } catch (e) {}
  }
  function loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_STATS);
      const obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
    } catch (e) { return {}; }
  }
  function saveStats() {
    try { localStorage.setItem(STORAGE_STATS, JSON.stringify(stats)); } catch (e) {}
  }
  function statsFor(id) {
    const s = stats[id];
    return { launches: (s && s.launches) || 0, ms: (s && s.ms) || 0 };
  }
  function recordLaunch(id) {
    if (!id) return;
    const s = stats[id] || (stats[id] = { launches: 0, ms: 0 });
    s.launches = (s.launches || 0) + 1;
    s.last = Date.now();
    saveStats();
  }
  function addPlayTime(id, ms) {
    if (!id || !(ms > 0)) return;
    const s = stats[id] || (stats[id] = { launches: 0, ms: 0 });
    s.ms = (s.ms || 0) + ms;
    saveStats();
  }

  /* ---------------- чёт времени в игре ---------------- */
  function startPlaySession(id) {
    stopPlaySession();
    playSession = { id: id, started: Date.now() };
  }
  function flushPlaySession() {
    if (!playSession) return;
    const now = Date.now();
    addPlayTime(playSession.id, now - playSession.started);
    playSession.started = now;
  }
  function stopPlaySession() {
    if (!playSession) return;
    flushPlaySession();
    playSession = null;
    updateStats();
  }

  /* ---------------- тилиты ---------------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function pickIconHtml(proj) {
    if (!proj) return '<span>◈</span>';
    if (proj.iconSvg) {
      const id = String(proj.iconSvg).replace(/[^a-z0-9_-]/gi, '');
      return `<svg viewBox="0 0 32 32" aria-hidden="true"><use href="#${id}"/></svg>`;
    }
    const icon = proj.icon;
    if (!icon) return '<span>◈</span>';
    if (typeof icon === 'string' && icon.trim().startsWith('<')) return icon;
    return `<span>${escapeHtml(icon)}</span>`;
  }

  function safePath(p) {
    if (!p) return '';
    if (/^https?:\/\//i.test(String(p))) return String(p);
    let path = String(p).replace(/^\/+/, '');
    if (!path.endsWith('/') && !path.endsWith('.html')) path += '/';
    return path;
  }

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    requestAnimationFrame(() => toastEl.classList.add('is-show'));
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      toastEl.classList.remove('is-show');
      setTimeout(() => { toastEl.hidden = true; }, 250);
    }, 1800);
  }

  const ALLOWED_COLORS = ['yellow','pink','blue','green','orange','purple'];
  function normalizeColor(c) {
    if (c && ALLOWED_COLORS.includes(c)) return c;
    return 'yellow';
  }

  function kindOf(p) {
    return (p && p.kind) || 'game';
  }
  function isGame(p) {
    return kindOf(p) === 'game';
  }
  /* карточка-ссылка: панель, Discord, IP — без iframe по умолчанию */
  function isLink(p) {
    return kindOf(p) === 'link';
  }
  function isExternal(url) {
    return /^https?:\/\//i.test(String(url || ''));
  }
  function launchUrl(p) {
    return p.url || p.path || '';
  }
  /* «preview» — открыть в модалке, иначе полный переход на сайт */
  function hasPreview(p) {
    return isLink(p) && (p.actions || []).some((a) => a && a.type === 'open' && a.preview);
  }

  function plural(n, one, few, many) {
    const a = Math.abs(n) % 100;
    const b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }

  /* «12 мин», «1 ч 20 мин», «3 ч» */
  function formatPlaytime(ms) {
    const totalMin = Math.floor((ms || 0) / 60000);
    if (totalMin < 1) return 'меньше минуты';
    if (totalMin < 60) return totalMin + ' мин';
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return m ? h + ' ч ' + m + ' мин' : h + ' ч';
  }

  /* омпактно для счётчика в hero: «12 мин», «3 ч 20 м» */
  function formatPlaytimeShort(ms) {
    const totalMin = Math.floor((ms || 0) / 60000);
    if (totalMin < 1) return '0 м';
    if (totalMin < 60) return totalMin + ' м';
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return m ? h + ' ч ' + m + ' м' : h + ' ч';
  }

  /* ---------------- Cache-busting версия проекта ---------------- */
  async function getProjectVersion(proj) {
    if (/^https?:\/\//i.test(String(proj.path || ''))) return 'ext';
    try {
      const url = safePath(proj.path) + 'index.html';
      const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      if (res && res.ok) {
        const lm = res.headers.get('last-modified');
        if (lm) {
          const ts = new Date(lm).getTime();
          if (!isNaN(ts) && ts > 0) return 'lm' + ts;
        }
        const etag = res.headers.get('etag');
        if (etag) return 'et' + etag.replace(/[^a-z0-9]/gi, '').slice(0, 20);
      }
    } catch (e) {}
    const v = proj.version || proj.added || '1';
    return 'fb' + String(v).replace(/[^a-z0-9]/gi, '');
  }

  /* ---------------- чистка устаревших SW ---------------- */
  async function cleanupStaleGameCaches() {
    if (!('serviceWorker' in navigator)) return;
    try { if (localStorage.getItem(CLEAN_KEY) === '1') return; } catch (e) {}

    let unregistered = 0;
    let cleared = 0;

    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        try {
          if (reg.scope && reg.scope.indexOf('/projects/') !== -1) {
            await reg.unregister();
            unregistered++;
          }
        } catch (e) {}
      }
    } catch (e) {}

    try {
      if (window.caches && caches.keys) {
        const keys = await caches.keys();
        for (const k of keys) {
          if (k.indexOf('lux7-') === 0) {
            try { await caches.delete(k); cleared++; } catch (e) {}
          }
        }
      }
    } catch (e) {}

    try { localStorage.setItem(CLEAN_KEY, '1'); } catch (e) {}
    if (unregistered || cleared) {
      console.log('[hub] cleanup: SW=' + unregistered + ' caches=' + cleared);
    }
  }

  /* ---------------- Init ---------------- */
  function init() {
    cleanupStaleGameCaches();
    updateStats();
    bindEvents();
    bindHashChange();
    bindTagbar();
    bindEggTrigger();
    bindSlots();
    bindKonami();
    restoreBrutal();
    loadSkins();
    fetchProjects();

    setInterval(() => { flushPlaySession(); }, PLAY_FLUSH_MS);

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      moveViewThumb();
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(measureSkinsRow, 80);
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        moveViewThumb();
        measureSkinsRow();
      });
    }
  }

  /* ---------------- Слайдер разделов ---------------- */
  function moveViewThumb() {
    if (!viewsTrack || !viewsThumb) return;
    const active = viewsTrack.querySelector('.views__btn.is-active');
    if (!active) return;
    viewsThumb.style.width = active.offsetWidth + 'px';
    viewsThumb.style.transform = 'translateX(' + active.offsetLeft + 'px)';
    viewsThumb.classList.add('is-ready');

    // а узких экранах трек скроллится — держим активную кнопку в кадре
    if (viewsTrack.scrollWidth > viewsTrack.clientWidth + 1) {
      const pad = 12;
      const left = active.offsetLeft - pad;
      const right = active.offsetLeft + active.offsetWidth + pad;
      if (left < viewsTrack.scrollLeft) {
        viewsTrack.scrollLeft = left;
      } else if (right > viewsTrack.scrollLeft + viewsTrack.clientWidth) {
        viewsTrack.scrollLeft = right - viewsTrack.clientWidth;
      }
    }
  }

  function updateViewButtons() {
    if (!viewsTrack) return;
    viewsTrack.querySelectorAll('.views__btn').forEach((b) => {
      const on = b.dataset.view === activeView;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    moveViewThumb();
  }

  /* ---------------- События ---------------- */
  function bindEvents() {
    let searchTimer = 0;
    searchInp.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        query = searchInp.value.trim().toLowerCase();
        render();
      }, 120);
    });

    if (viewsTrack) {
      viewsTrack.addEventListener('click', (e) => {
        const btn = e.target.closest('.views__btn');
        if (!btn) return;
        setView(btn.dataset.view);
      });
      viewsTrack.addEventListener('keydown', (e) => {
        const btn = e.target.closest('.views__btn');
        if (!btn) return;
        const idx = VALID_VIEWS.indexOf(activeView);
        let next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % VALID_VIEWS.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + VALID_VIEWS.length) % VALID_VIEWS.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = VALID_VIEWS.length - 1;
        if (next < 0) return;
        e.preventDefault();
        setView(VALID_VIEWS[next]);
        const nextBtn = viewsTrack.querySelector('.views__btn[data-view="' + activeView + '"]');
        if (nextBtn) nextBtn.focus();
      });
    }

    if (feed) {
      feed.addEventListener('click', (e) => {
        // знaцка карточки закрывает себя и не запускает проект
        if (e.target.closest('.card__json')) return;

        /* копирование IP в колонке ссылок */
        const copyBtn = e.target.closest('[data-copy]');
        if (copyBtn) {
          e.preventDefault();
          e.stopPropagation();
          copyText(copyBtn.dataset.copy);
          return;
        }

        /* предпросмотр внешней панели в модалке */
        const previewBtn = e.target.closest('[data-preview]');
        if (previewBtn) {
          e.preventDefault();
          e.stopPropagation();
          const col = previewBtn.closest('.link-row');
          const proj = col ? allProjects.find((p) => p.id === col.dataset.id) : null;
          const url = previewBtn.dataset.preview;
          openProjectModal(proj || { id: 'preview', name: 'Предпросмотр', path: url },
            { preview: true, url: url });
          return;
        }

        const projFav = e.target.closest('[data-fav-project]');
        if (projFav) {
          e.stopPropagation();
          toggleFavorite(projFav.dataset.favProject);
          return;
        }
        const skinFav = e.target.closest('[data-fav-skin]');
        if (skinFav) {
          e.stopPropagation();
          toggleSkinFavorite(skinFav.dataset.favSkin);
          return;
        }
        const skinAction = e.target.closest('[data-skin-action]');
        if (skinAction) {
          e.stopPropagation();
          const skin = allSkins.find((s) => s.id === skinAction.dataset.id);
          if (!skin) return;
          if (skinAction.dataset.skinAction === 'download') downloadSkin(skin);
          else if (skinAction.dataset.skinAction === 'view') openSkinModal(skin);
          return;
        }
        if (e.target.closest('a')) return;

        const launchBtn = e.target.closest('.card__launch');
        if (launchBtn) {
          e.stopPropagation();
          const proj = allProjects.find((p) => p.id === launchBtn.dataset.id);
          if (proj) openProjectModal(proj);
          return;
        }
        const card = e.target.closest('.card');
        if (card && card.dataset.id) {
          const proj = allProjects.find((p) => p.id === card.dataset.id);
          if (proj) { openProjectModal(proj); return; }
        }
        /* клик по пустому месту строки — полный переход на панель */
        const linkRow = e.target.closest('.link-row');
        if (linkRow && linkRow.dataset.id) {
          const proj = allProjects.find((p) => p.id === linkRow.dataset.id);
          if (proj) openProjectModal(proj);
          return;
        }
        const skinCard = e.target.closest('.skin-card');
        if (skinCard && skinCard.dataset.id) {
          const skin = allSkins.find((s) => s.id === skinCard.dataset.id);
          if (skin) openSkinModal(skin);
        }
      });
    }

    bindLongPress();

    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closeProjectModal();
    });

    if (skinModal) {
      skinModal.addEventListener('click', (e) => {
        if (e.target.closest('[data-skin-close]')) closeSkinModal();
      });
    }

    if (skinModalDownload) {
      skinModalDownload.addEventListener('click', () => {
        if (openSkin) downloadSkin(openSkin);
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (slotsEl && !slotsEl.hidden) { closeSlots(); return; }
        if (skinModal && !skinModal.hidden) { closeSkinModal(); return; }
        if (!modal.hidden) { closeProjectModal(); return; }
        if (isTagbarOpen()) { closeTagbar(); return; }
      }
      if (e.key === '/' && document.activeElement !== searchInp) {
        e.preventDefault();
        searchInp.focus();
      }
      if (/^[1-9]$/.test(e.key) && modal.hidden && document.activeElement !== searchInp) {
        const list = getVisibleProjects();
        const p = list[parseInt(e.key, 10) - 1];
        if (p) openProjectModal(p);
      }
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (!confirm('Сбросить избранное и статистику игр?')) return;
        favorites.clear();
        stats = {};
        saveSet(STORAGE_FAV, favorites);
        saveStats();
        updateStats();
        render();
        toast('Данные сброшены');
      });
    }

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_FAV) {
        favorites = loadSet(STORAGE_FAV);
        updateStats();
        render();
      }
      if (e.key === STORAGE_STATS) {
        stats = loadStats();
        updateStats();
        render();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushPlaySession();
    });

    window.addEventListener('beforeunload', () => {
      stopPlaySession();
      disposeAllSkinViewers();
    });
  }

  /* ---------------- олгий клик по карточке ---------------- */
  function bindLongPress() {
    let pressTimer = null;
    let pressedCard = null;
    let longPressed = false;

    const cancel = () => {
      clearTimeout(pressTimer);
      pressTimer = null;
      if (pressedCard) pressedCard.classList.remove('is-pressing');
      pressedCard = null;
    };

    feed.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('.card');
      if (!card || card.classList.contains('skin-card')) return;
      if (e.target.closest('.card__fav, .card__launch, .card__json')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      cancel();
      longPressed = false;
      pressedCard = card;
      card.classList.add('is-pressing');

      pressTimer = setTimeout(() => {
        longPressed = true;
        card.classList.remove('is-pressing');
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch (err) {} }
        rawJsonFor(card);
      }, 550);
    });

    ['pointerup', 'pointercancel', 'pointerleave', 'scroll'].forEach((evt) => {
      feed.addEventListener(evt, cancel);
    });

    feed.addEventListener('click', (e) => {
      if (!longPressed) return;
      longPressed = false;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  }

  /* ---------------- Tagbar ---------------- */
  function bindTagbar() {
    if (!tagbarTrigger) return;

    tagbarTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isTagbarOpen()) closeTagbar();
      else openTagbar();
    });

    if (tagbarMenu) {
      tagbarMenu.addEventListener('click', (e) => {
        const chip = e.target.closest('.tag-chip');
        if (!chip) return;
        e.stopPropagation();
        activeTag = chip.dataset.tag;
        updateTagbarUI();
        render();
        closeTagbar();
      });
    }

    document.addEventListener('click', (e) => {
      if (!tagbar) return;
      if (!tagbar.contains(e.target)) {
        if (isTagbarOpen()) closeTagbar();
      }
    });
  }

  function isTagbarOpen() {
    return tagbarMenu && !tagbarMenu.hidden;
  }
  function openTagbar() {
    if (!tagbarMenu) return;
    tagbarMenu.hidden = false;
    if (tagbarTrigger) tagbarTrigger.setAttribute('aria-expanded', 'true');
  }
  function closeTagbar() {
    if (!tagbarMenu) return;
    tagbarMenu.hidden = true;
    if (tagbarTrigger) tagbarTrigger.setAttribute('aria-expanded', 'false');
  }

  function buildTagBar() {
    if (!tagbarInner) return;

    const tagSet = new Set();
    allProjects.forEach((p) => {
      if (p.hidden && !isRevealed(p)) return;
      (p.tags || []).forEach((t) => tagSet.add(t));
    });

    const html = ['<button class="tag-chip' + (activeTag === 'all' ? ' is-active' : '') + '" data-tag="all" type="button">Все</button>'];
    Array.from(tagSet).sort().forEach((t) => {
      const active = t === activeTag ? ' is-active' : '';
      html.push('<button class="tag-chip' + active + '" data-tag="' + escapeHtml(t) + '" type="button">' + escapeHtml(t) + '</button>');
    });
    tagbarInner.innerHTML = html.join('');

    if (activeTag !== 'all' && !tagSet.has(activeTag)) {
      activeTag = 'all';
    }
    updateTagbarUI();
  }

  function updateTagbarUI() {
    if (!tagbarTrigger) return;

    if (tagbarInner) {
      tagbarInner.querySelectorAll('.tag-chip').forEach((c) => {
        c.classList.toggle('is-active', c.dataset.tag === activeTag);
      });
    }
    if (tagbarLabel) {
      tagbarLabel.textContent = activeTag === 'all' ? 'Категории' : activeTag;
    }
    tagbarTrigger.classList.toggle('has-filter', activeTag !== 'all');
  }

  /* ---------------- ереключение раздела ---------------- */
  function setView(view, opts) {
    opts = opts || {};
    if (!VIEW_META[view]) view = 'home';
    const changed = view !== activeView;
    activeView = view;

    document.body.dataset.view = view;

    const meta = VIEW_META[view];
    if (heroTitle) heroTitle.innerHTML = meta.title;
    if (heroSubtitle) heroSubtitle.textContent = meta.sub;

    const tagsVisible = view === 'home' || view === 'games' || view === 'favorites';
    if (tagbar) tagbar.hidden = !tagsVisible;
    if (!tagsVisible && isTagbarOpen()) closeTagbar();

    if (searchInp) {
      searchInp.placeholder = view === 'skins' ? 'Поиск по скинам…' : 'Поиск…';
    }

    if (!modal.hidden) closeProjectModal({ updateHash: false });
    if (skinModal && !skinModal.hidden) closeSkinModal({ updateHash: false });

    updateViewButtons();
    render();
    window.scrollTo({ top: 0, behavior: changed ? 'smooth' : 'auto' });

    if (opts.updateHash !== false) {
      try { history.replaceState(null, '', '#view=' + view); } catch (e) {}
    }
  }

  /* ---------------- Hash ---------------- */
  function handleRoute() {
    const hash = location.hash || '';
    let m;

    m = hash.match(/^#project=(.+)$/);
    if (m && allProjects.length) {
      const proj = allProjects.find((p) => p.id === m[1]);
      if (proj) {
        if (!viewHasProject(proj)) setView(isGame(proj) ? 'games' : 'other', { updateHash: false });
        revealProject(proj);
        /* ссылку по прямому хэшу не открываем сами: window.open из загрузки
           страницы браузер всё равно заблокирует как popup */
        if (!isLink(proj)) openProjectModal(proj, { updateHash: false });
        return;
      }
    }

    m = hash.match(/^#skin=(.+)$/);
    if (m && allSkins.length) {
      const skin = allSkins.find((s) => s.id === m[1]);
      if (skin) {
        if (activeView !== 'skins') setView('skins', { updateHash: false });
        openSkinModal(skin, { updateHash: false });
        return;
      }
    }

    m = hash.match(/^#view=([a-z]+)$/);
    if (m && VIEW_META[m[1]]) {
      if (m[1] !== activeView) setView(m[1], { updateHash: false });
      return;
    }
  }

  function viewHasProject(proj) {
    if (activeView === 'home') return true;
    if (activeView === 'games') return isGame(proj);
    if (activeView === 'other') return !isGame(proj);
    if (activeView === 'favorites') return favorites.has(proj.id);
    return false;
  }

  function bindHashChange() {
    window.addEventListener('hashchange', handleRoute);
  }

  /* ---------------- агрузка projects.json ---------------- */
  async function fetchProjects() {
    try {
      const res = await fetch('projects.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !Array.isArray(data.projects)) throw new Error('bad schema');

      allProjects = data.projects
        .filter((p) => p && p.id && p.name && (p.path || p.links))
        .sort((a, b) => (b.added || '').localeCompare(a.added || ''));

      projectsReady = true;
      loadErr.hidden = true;
      buildTagBar();
      updateStats();
      render();
      handleRoute();
    } catch (err) {
      console.error('Failed to load projects.json:', err);
      projectsReady = true;
      loadErr.hidden = false;
      if (feed) feed.innerHTML = '';
    }
  }

  /* ---------------- агрузка skins.json ---------------- */
  async function loadSkins() {
    try {
      const res = await fetch('skins.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !Array.isArray(data.skins)) throw new Error('bad schema');

      allSkins = data.skins.filter((s) => s && s.id && s.name && s.file);
      updateStats();
      render();
      handleRoute();
    } catch (e) {
      console.warn('skins.json not loaded:', e);
      allSkins = [];
      updateStats();
      render();
    }
  }

  /* ---------------- Статистика ---------------- */
  function updateStats() {
    /* счётчик «проектов» считает только игры: ссылки на сервер — не проект хаба */
    const visibleProjects = allProjects.filter((p) => (!p.hidden || isRevealed(p)) && !isLink(p));
    if (statTotal) statTotal.textContent = visibleProjects.length;
    if (statSkins) statSkins.textContent = allSkins.length;
    if (statFav) statFav.textContent = favorites.size;

    let totalMs = 0;
    Object.keys(stats).forEach((k) => {
      totalMs += (stats[k] && stats[k].ms) || 0;
    });
    if (statTime) statTime.textContent = formatPlaytimeShort(totalMs);
  }

  /* ---------------- ильтрация ---------------- */
  function matchesProject(p, q) {
    const hay = [
      p.name, p.desc || '', p.description || '',
      (p.tags || []).join(' '), kindOf(p)
    ].join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  }

  function getVisibleProjects() {
    return allProjects.filter((p) => {
      if (p.hidden && !isRevealed(p)) return false;
      if (activeView === 'skins') return false;

      /* ссылки живут только во вкладке «Другие проекты»:
         на главной и в «Играх» показываем ровно то, что было до этого */
      if (isLink(p) && activeView !== 'other' && activeView !== 'favorites') return false;

      const game = isGame(p);
      if (activeView === 'games' && !game) return false;
      if (activeView === 'other' && game) return false;
      if (activeView === 'favorites' && !favorites.has(p.id)) return false;

      if (activeTag !== 'all' && !(p.tags || []).includes(activeTag)) return false;
      if (query && !matchesProject(p, query)) return false;
      return true;
    }).sort((a, b) => (b.added || '').localeCompare(a.added || ''));
  }

  function getVisibleSkins() {
    if (activeView === 'games' || activeView === 'other') return [];
    return allSkins.filter((s) => {
      if (activeView === 'favorites' && !favorites.has(SKIN_FAV + s.id)) return false;
      if (query) {
        const hay = [s.name, s.description || '', s.author || ''].join(' ').toLowerCase();
        if (hay.indexOf(query) === -1) return false;
      }
      return true;
    });
  }

  /* ---------------- ендер ---------------- */
  function interleave(projectsHtml, skinsHtml, ratio) {
    if (!skinsHtml.length) return projectsHtml.slice();
    if (!projectsHtml.length) return skinsHtml.slice();

    const out = [];
    let pi = 0;
    let si = 0;
    while (pi < projectsHtml.length || si < skinsHtml.length) {
      for (let k = 0; k < ratio && pi < projectsHtml.length; k++) {
        out.push(projectsHtml[pi++]);
      }
      if (si < skinsHtml.length) out.push(skinsHtml[si++]);
      if (pi >= projectsHtml.length) {
        while (si < skinsHtml.length) out.push(skinsHtml[si++]);
      }
    }
    return out;
  }

  /* Секция скинов на главной: всегда под играми, на всю ширину ленты */
  function skinsSectionHtml(skinHtml, count) {
    return '<section class="feed__section">' +
      '<div class="feed__section-head">' +
        '<span class="feed__section-title">Скины</span>' +
        '<span class="feed__section-count">' + count + '</span>' +
        '<span class="feed__section-line"></span>' +
      '</div>' +
      '<div class="skins-row">' + skinHtml.join('') + '</div>' +
      '</section>';
  }

  /* Скины идут под играми карточками той же ширины, что и игры.
     Ряд центрируется (justify-content: center): три скина под четырьмя
     играми получают равные отступы слева и справа вместо одного
     пустого слота в конце. Ширину берём у живой карточки игры:
     сетка адаптивная. */
  function measureSkinsRow() {
    if (!feed) return;
    const row = feed.querySelector('.skins-row');
    if (!row) return;

    const count = row.children.length;
    if (!count) return;

    const card = feed.querySelector('.card');
    if (card) {
      /* есть ряд игр — берём ширину его карточки */
      /* floor, а не round: иначе дробная ширина округляется вверх и ряд ломается */
      const cardW = Math.floor(card.getBoundingClientRect().width);
      if (cardW) row.style.setProperty('--skin-w', cardW + 'px');
      return;
    }

    /* игр в выдаче нет (например поиск нашёл только скины) —
       берём ширину колонки сетки, чтобы карточки не расползались на всю ширину */
    const feedStyle = window.getComputedStyle(feed);
    const cols = (feedStyle.gridTemplateColumns || '').trim().split(/\s+/).filter(Boolean).length || 1;
    const gap = parseFloat(feedStyle.columnGap) || 24;
    const rowW = row.clientWidth;
    if (!rowW) return;
    row.style.setProperty('--skin-w', Math.floor((rowW - gap * (cols - 1)) / cols) + 'px');
  }

  function emptyHtml() {
    let icon = '◌';
    let title = 'Ничего не найдено';
    let text = 'Попробуй другой запрос или сними фильтр.';

    if (activeView === 'favorites') {
      icon = '★';
      title = 'В избранном пусто';
      text = 'Нажми ★ на карточке игры или скина — и они появятся здесь.';
    } else if (activeView === 'other') {
      icon = '⚔';
      title = 'Другие проекты — скоро';
      text = 'Здесь появятся сервер, панель и ссылки на сообщество.';
    } else if (query) {
      text = 'По запросу «' + escapeHtml(query) + '» ничего не нашлось.';
    } else if (activeTag !== 'all') {
      text = ' В категории «' + escapeHtml(activeTag) + '» пока пусто.';
    } else if (activeView === 'skins') {
      icon = '🎨';
      title = 'Пока нет скинов';
      text = 'Добавь PNG в папку skins/ и запиши его в skins.json.';
    } else if (activeView === 'games') {
      title = 'Пока нет игр';
      text = 'Добавь игру в projects.json — карточка появится тут.';    } else if (activeView === 'home') {
      title = 'Пока здесь пусто';
      text = 'Добавь проект в projects.json или скин в skins.json — они появятся на главной.';
    }

    return '<div class="empty feed__empty">' +
      '<div class="empty__icon">' + icon + '</div>' +
      '<div class="empty__title">' + title + '</div>' +
      '<div class="empty__text">' + text + '</div>' +
      '</div>';
  }

  function render() {
    if (!feed) return;

    if (!projectsReady) {
      feed.innerHTML = '<div class="feed__loading">Загрузка коллекции…</div>';
      return;
    }

    const projects = (activeView === 'skins') ? [] : getVisibleProjects();
    const skins = (activeView === 'home' || activeView === 'skins' || activeView === 'favorites')
      ? getVisibleSkins()
      : [];

    const projectHtml = projects.map((p) => {
      if (activeView !== 'other' || !isLink(p)) return cardHtml(p);
      return linkRowHtml(p);
    });
    const skinHtml = skins.map(skinCardHtml);

    let items;
    if (activeView === 'home') {
      items = projectHtml.slice();
      if (skinHtml.length) items.push(skinsSectionHtml(skinHtml, skins.length));
    } else if (activeView === 'favorites') items = interleave(projectHtml, skinHtml, 1);
    else if (activeView === 'skins') items = skinHtml;
    else if (activeView === 'other') items = [linksListHtml(projectHtml)];
    else items = projectHtml;

    disposeAllSkinViewers();

    if (!items.length) {
      feed.innerHTML = emptyHtml();
      return;
    }

    feed.innerHTML = items.join('');
    measureSkinsRow();
    if (skins.length) observeSkinCards();
    if (feed.querySelector('[data-status-host]')) refreshServerStatus();
  }

  function playStatsHtml(p) {
    if (!isGame(p)) return '';
    const st = statsFor(p.id);

    if (!st.launches && !st.ms) {
      return '<div class="card__stats"><span class="card__stat is-empty">вы ещё не запускали</span></div>';
    }

    const launchTxt = 'вы запускали ' + st.launches + ' ' + plural(st.launches, 'раз', 'раза', 'раз');
    const timeTxt = st.ms < 60000
      ? 'провели меньше минуты'
      : 'провели ' + formatPlaytime(st.ms);

    return '<div class="card__stats">' +
      '<span class="card__stat">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>' +
        escapeHtml(launchTxt) +
      '</span>' +
      '<span class="card__stat">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>' +
        escapeHtml(timeTxt) +
      '</span>' +
      '</div>';
  }

  function cardHtml(p) {
    const color = normalizeColor(p.color);
    const isFav = favorites.has(p.id);
    const tags = (p.tags || []).map((t) => '<span class="card__tag">' + escapeHtml(t) + '</span>').join('');
    const desc = escapeHtml(p.desc || p.description || '');
    const secret = p.hidden ? ' card--secret' : '';
    const launchLabel = isGame(p) ? 'Запустить' : 'Открыть';

    return '\n      <article class="card card--' + color + secret + '" data-id="' + escapeHtml(p.id) + '">\n' +
      '        <button class="card__fav ' + (isFav ? 'is-fav' : '') + '" data-fav-project="' + escapeHtml(p.id) + '"\n' +
      '                aria-label="' + (isFav ? 'Убрать из избранного' : 'В избранное') + '">\n' +
      '          ' + (isFav ? '★' : '☆') + '\n' +
      '        </button>\n' +
      '        <div class="card__icon">' + pickIconHtml(p) + '</div>\n' +
      '        <h2 class="card__name">' + escapeHtml(p.name) + '</h2>\n' +
      '        <p class="card__desc">' + desc + '</p>\n' +
      '        <div class="card__tags">' + tags + '</div>\n' +
      playStatsHtml(p) +
      '        <button class="card__launch" data-id="' + escapeHtml(p.id) + '">\n' +
      '          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>\n' +
      '          ' + launchLabel + '\n' +
      '        </button>\n' +
      '      </article>\n    ';
  }

  /* ---------------- ссылки (вкладка «Другие проекты») ---------------- */
  const ICON_COPY =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"' +
    ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="9" y="9" width="11" height="11" rx="2"></rect>' +
    '<path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H6a3 3 0 0 0-3 3v6.5A2.5 2.5 0 0 0 5.5 15"></path>' +
    '</svg>';
  const ICON_EXT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"' +
    ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M15 3h6v6"></path><path d="M10 14 21 3"></path><path d="M21 14v7H3V3h7"></path>' +
    '</svg>';
  const ICON_EYE =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"' +
    ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path>' +
    '<circle cx="12" cy="12" r="3"></circle>' +
    '</svg>';

  /* Одна запись = одна длинная прямоугольная кнопка-строка.
     Действия (панель, IP, Discord) — компактные кнопки справа в этой же строке,
     поэтому добавление новых проектов просто удлиняет список вниз. */
  function linkRowHtml(p) {
    const actions = (p.actions && p.actions.length)
      ? p.actions
      : [{ type: 'open', label: 'Открыть', url: launchUrl(p) }];

    const primary = actions.filter((a) => a.type !== 'copy' && a.preview)[0]
      || actions.filter((a) => a.type !== 'copy')[0]
      || null;
    const rest = actions.filter((a) => a !== primary);

    const mainHref = primary ? (primary.url || launchUrl(p)) : launchUrl(p);
    const mainLabel = primary ? (primary.label || 'Открыть') : 'Открыть';

    const status = p.status === 'mcsrvstat' && p.copy
      ? '<span class="link-row__status is-wait" data-status-host="' + escapeHtml(p.copy) + '">●</span>'
      : '';

    const meta = p.copy
      ? '<span class="link-row__meta">' + escapeHtml(p.copy) + '</span>'
      : (p.desc ? '<span class="link-row__meta">' + escapeHtml(p.desc) + '</span>' : '');

    const acts = rest.map((a) => {
      if (a.type === 'copy') {
        const value = a.value || a.copy || '';
        return '<button class="link-act" type="button" data-copy="' + escapeHtml(value) + '"' +
          ' title="' + escapeHtml(a.label || 'Скопировать') + '"' +
          ' aria-label="' + escapeHtml(a.label || 'Скопировать') + '">' +
            '<span class="link-act__icon">' + ICON_COPY + '</span>' +
            '<span class="link-act__text">' + escapeHtml(a.label || 'Копировать') + '</span>' +
        '</button>';
      }
      const url = a.url || launchUrl(p);
      const previewAttr = a.preview ? ' data-preview="' + escapeHtml(url) + '"' : '';
      const tag = a.preview ? 'button' : 'a';
      const attrs = a.preview
        ? ' type="button"'
        : ' href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer"';
      return '<' + tag + ' class="link-act"' + attrs + previewAttr +
          ' title="' + escapeHtml(a.label || 'Открыть') + '"' +
          ' aria-label="' + escapeHtml(a.label || 'Открыть') + '">' +
            '<span class="link-act__icon">' + (a.preview ? ICON_EYE : ICON_EXT) + '</span>' +
            '<span class="link-act__text">' + escapeHtml(a.label || 'Открыть') + '</span>' +
        '</' + tag + '>';
    }).join('');

    return '\n      <article class="link-row" data-id="' + escapeHtml(p.id) + '">\n' +
      '        <a class="link-row__main" href="' + escapeHtml(mainHref) + '" target="_blank" rel="noopener noreferrer">\n' +
      '          <span class="link-row__icon">' + pickIconHtml(p) + '</span>\n' +
      '          <span class="link-row__text">\n' +
      '            <span class="link-row__name">' + escapeHtml(p.name) + '</span>\n' +
      meta + '\n' +
      '            <span class="link-row__label">' + escapeHtml(mainLabel) + '</span>\n' +
      '          </span>\n' +
      status +
      '          <span class="link-row__arrow" aria-hidden="true">' + ICON_EXT + '</span>\n' +
      '        </a>\n' +
      (acts ? '        <div class="link-row__acts">' + acts + '</div>\n' : '') +
      '      </article>\n    ';
  }

  /* Обёртка списка: один длинный столбец, строки друг под другом */
  function linksListHtml(rows) {
    return '<section class="links">' +
      '<div class="links__head">' +
        '<span class="links__title">Другие проекты</span>' +
        '<span class="links__count">' + rows.length + '</span>' +
        '<span class="links__line"></span>' +
      '</div>' +
      rows.join('') +
      '</section>';
  }

  /* ---------------- статус сервера ---------------- */
  const STATUS_CACHE = new Map();
  const STATUS_TTL   = 60000;

  async function refreshServerStatus() {
    if (!feed) return;
    const nodes = Array.from(feed.querySelectorAll('[data-status-host]'));
    if (!nodes.length) return;

    for (const node of nodes) {
      const host = node.dataset.statusHost;
      if (!host) continue;

      const cached = STATUS_CACHE.get(host);
      if (cached && Date.now() - cached.at < STATUS_TTL) {
        paintStatus(node, cached.state, cached.players);
        continue;
      }

      const ctrl = ('AbortController' in window) ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;

      try {
        const res = await fetch('https://api.mcsrvstat.us/3/' + encodeURIComponent(host), {
          cache: 'no-store',
          signal: ctrl ? ctrl.signal : undefined
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        /* mcsrvstat отдаёт online:true даже для заглушки хостинга —
           поэтому отдельно проверяем, что сервер реально ответил на ping */
        const alive = !!data.online && !(data.debug && data.debug.ping === false);
        const players = (data.players && data.players.online) || 0;
        const state = alive ? 'online' : 'offline';
        STATUS_CACHE.set(host, { at: Date.now(), state: state, players: players });
        paintStatus(node, state, players);
      } catch (e) {
        /* сеть/API недоступны — это не «сервер офлайн», а «неизвестно» */
        STATUS_CACHE.set(host, { at: Date.now(), state: 'unknown', players: 0 });
        paintStatus(node, 'unknown', 0);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  }

  function paintStatus(node, state, players) {
    if (!node || !node.isConnected) return;
    node.classList.remove('is-wait', 'is-online', 'is-offline', 'is-unknown');
    node.classList.add('is-' + state);
    if (state === 'online') {
      node.textContent = '● онлайн' + (players ? ' · ' + players : '');
      node.title = 'сервер онлайн' + (players ? ', игроков: ' + players : '');
    } else if (state === 'offline') {
      node.textContent = '● офлайн';
      node.title = 'сервер сейчас офлайн';
    } else {
      node.textContent = '●';
      node.title = 'статус неизвестен — API недоступен';
    }
  }

  /* Копирование: сначала Clipboard API, при отказе (нет фокуса, нет
     разрешения, http-контекст) — старый execCommand через скрытую textarea. */
  async function copyText(text) {
    const value = String(text || '');
    if (!value) return;

    let done = false;
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(value);
        done = true;
      } catch (e) { done = false; }
    }

    if (!done) {
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, value.length);
        done = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) { done = false; }
    }

    if (done) {
      toast('IP скопирован: ' + value);
    } else {
      toast('Не удалось скопировать — выдели IP вручную');
    }
  }

  /* ---------------- збранное ---------------- */
  function toggleFavorite(id) {
    if (favorites.has(id)) {
      favorites.delete(id);
      toast('Убрано из избранного');
    } else {
      favorites.add(id);
      toast('В избранном ★');
    }
    saveSet(STORAGE_FAV, favorites);
    updateStats();
    render();
  }

  function toggleSkinFavorite(id) {
    const key = SKIN_FAV + id;
    if (favorites.has(key)) {
      favorites.delete(key);
      toast('Скин убран из избранного');
    } else {
      favorites.add(key);
      toast('Скин в избранном ★');
    }
    saveSet(STORAGE_FAV, favorites);
    updateStats();
    render();
  }

  /* ---------------- одалка проекта ---------------- */
  /* preview=true — открыть в модалке.
     Для kind:"link" по умолчанию полный переход на сайт:
     ссылки-панели живут на своём домене, iframe тут только предпросмотр. */
  async function openProjectModal(proj, opts) {
    opts = opts || {};
    if (!proj) return;

    if (isLink(proj) && !opts.preview) {
      const target = opts.url || launchUrl(proj);
      if (target) {
        recordLaunch(proj.id);
        window.open(target, '_blank', 'noopener');
        return;
      }
    }

    openProject = proj;

    modalIcon.innerHTML = pickIconHtml(proj);
    modalTitle.textContent = proj.name;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    recordLaunch(proj.id);
    startPlaySession(proj.id);
    if (isGame(proj)) {
      const card = feed.querySelector('.card[data-id="' + proj.id.replace(/"/g, '\\"') + '"]');
      if (card) {
        const statsBox = card.querySelector('.card__stats');
        if (statsBox) statsBox.outerHTML = playStatsHtml(proj);
      }
    }

    /* внешние сайты не версионируем через HEAD — это лишний запрос к чужому хосту */
    let url;
    if (opts.url) {
      url = opts.url;
    } else if (isExternal(proj.path) || isExternal(proj.url)) {
      url = launchUrl(proj);
    } else {
      const version = await getProjectVersion(proj);
      if (modal.hidden || openProject !== proj) return;
      url = safePath(proj.path) + '?v=' + encodeURIComponent(version);
    }

    if (modal.hidden || openProject !== proj) return;

    modalFrame.src = url;
    modalExt.href = url;

    if (opts.updateHash !== false) {
      try { history.replaceState(null, '', '#project=' + proj.id); } catch (e) {}
    }
  }

  function closeProjectModal(opts) {
    opts = opts || {};
    modal.hidden = true;
    modalFrame.src = 'about:blank';
    openProject = null;
    document.body.style.overflow = '';
    stopPlaySession();
    render();

    if (opts.updateHash !== false) {
      try { history.replaceState(null, '', '#view=' + activeView); } catch (e) {}
    }
  }

  /* ---------------- арточка скина ---------------- */
  function skinCardHtml(s) {
    const safe = escapeHtml;
    const isFav = favorites.has(SKIN_FAV + s.id);
    const desc = s.description ? '<p class="skin-card__desc">' + safe(s.description) + '</p>' : '';
    const skinLink = s.skinLink ? ('\n      <a href="' + safe(s.skinLink) + '" target="_blank" rel="noopener" class="skin-link"\n' +
      '         title="Открыть скин на ely.by">\n' +
      '        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"\n' +
      '             stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\n' +
      '          <path d="M15 3h6v6"></path>\n' +
      '          <path d="M10 14 21 3"></path>\n' +
      '          <path d="M21 14v7H3V3h7"></path>\n' +
      '        </svg>\n' +
      '        ely.by\n' +
      '      </a>') : '';
    const authorLink = (s.author && s.authorLink) ? ('\n      <a href="' + safe(s.authorLink) + '" target="_blank" rel="noopener" class="skin-link"\n' +
      '         title="Профиль автора на ely.by">\n' +
      '        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"\n' +
      '             stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\n' +
      '          <circle cx="12" cy="8" r="4"></circle>\n' +
      '          <path d="M20 21a8 8 0 1 0-16 0"></path>\n' +
      '        </svg>\n' +
      '        ' + safe(s.author) + '\n' +
      '      </a>') : '';

    return '\n      <article class="skin-card" data-id="' + safe(s.id) + '">\n' +
      '        <button class="card__fav skin-card__fav ' + (isFav ? 'is-fav' : '') + '" data-fav-skin="' + safe(s.id) + '"\n' +
      '                aria-label="' + (isFav ? 'Убрать скин из избранного' : 'Скин в избранное') + '">\n' +
      '          ' + (isFav ? '★' : '☆') + '\n' +
      '        </button>\n' +
      '        <div class="skin-card__preview">\n' +
      '          <div class="skin-card__loading">Загрузка…</div>\n' +
      '          <canvas data-skin-id="' + safe(s.id) + '" width="180" height="260"></canvas>\n' +
      '        </div>\n' +
      '        <div class="skin-card__body">\n' +
      '          <h2 class="skin-card__name">' + safe(s.name) + '</h2>\n' +
      '          ' + desc + '\n' +
      '          <div class="skin-card__links">' + skinLink + authorLink + '</div>\n' +
      '          <div class="skin-card__actions">\n' +
      '            <button class="btn" data-skin-action="download" data-id="' + safe(s.id) + '" type="button">\n' +
      '              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"\n' +
      '                   stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\n' +
      '                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>\n' +
      '                <polyline points="7 10 12 15 17 10"></polyline>\n' +
      '                <line x1="12" y1="15" x2="12" y2="3"></line>\n' +
      '              </svg>\n' +
      '              Скачать\n' +
      '            </button>\n' +
      '            <button class="btn btn--primary" data-skin-action="view" data-id="' + safe(s.id) + '" type="button">\n' +
      '              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"\n' +
      '                   stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\n' +
      '                <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"></path>\n' +
      '                <circle cx="12" cy="12" r="3"></circle>\n' +
      '              </svg>\n' +
      '              3D\n' +
      '            </button>\n' +
      '          </div>\n' +
      '        </div>\n' +
      '      </article>\n    ';
  }

  /* ---------------- 3D-превью скинов ---------------- */
  function observeSkinCards() {
    if (!feed) return;

    if (!('IntersectionObserver' in window)) {
      feed.querySelectorAll('canvas[data-skin-id]').forEach((c) => {
        const skin = allSkins.find((s) => s.id === c.dataset.skinId);
        if (skin) initSkinViewer(c, skin);
      });
      return;
    }

    if (skinObserver) skinObserver.disconnect();
    skinObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const c = entry.target;
        const skin = allSkins.find((s) => s.id === c.dataset.skinId);
        if (skin) initSkinViewer(c, skin);
        skinObserver.unobserve(c);
      });
    }, { rootMargin: '200px' });

    feed.querySelectorAll('canvas[data-skin-id]').forEach((c) => {
      skinObserver.observe(c);
    });
  }

  async function initSkinViewer(canvasEl, skin) {
    if (skinViewers.has(skin.id)) return;

    const started = Date.now();
    while (!window.skinview3d && Date.now() - started < 3000) {
      await new Promise((r) => setTimeout(r, 100));
    }

    if (!window.skinview3d) {
      show2DFallback(canvasEl, skin);
      return;
    }

    try {
      const viewer = new window.skinview3d.SkinViewer({
        canvas: canvasEl,
        width: 180,
        height: 260,
      });
      viewer.autoRotate = true;
      viewer.autoRotateSpeed = 0.8;
      viewer.controls.enableZoom = false;
      viewer.controls.enablePan = false;
      viewer.controls.enableRotate = false;

      await viewer.loadSkin(skin.file);

      skinViewers.set(skin.id, viewer);

      const loading = canvasEl.parentNode.querySelector('.skin-card__loading');
      if (loading) loading.remove();
    } catch (e) {
      console.warn('Skin 3D failed for ' + skin.id + ', using 2D:', e);
      show2DFallback(canvasEl, skin);
    }
  }

  function show2DFallback(canvasEl, skin) {
    const preview = canvasEl.parentNode;
    if (!preview) return;

    canvasEl.style.display = 'none';
    const existing = preview.querySelector('.skin-card__fallback');
    if (existing) existing.remove();

    const img = document.createElement('img');
    img.src = skin.file;
    img.alt = skin.name;
    img.className = 'skin-card__fallback';
    img.style.imageRendering = 'pixelated';
    preview.appendChild(img);

    const loading = preview.querySelector('.skin-card__loading');
    if (loading) loading.remove();
  }

  function disposeAllSkinViewers() {
    if (skinObserver) {
      try { skinObserver.disconnect(); } catch (e) {}
      skinObserver = null;
    }
    skinViewers.forEach((v) => {
      try { v.dispose(); } catch (e) {}
    });
    skinViewers.clear();
  }

  /* ---------------- одалка скина ---------------- */
  async function openSkinModal(skin, opts) {
    opts = opts || {};
    if (!skin) return;
    openSkin = skin;

    skinModalTitle.textContent = skin.name;

    let infoHtml = '';
    if (skin.description) infoHtml += '<p>' + escapeHtml(skin.description) + '</p>';
    const links = [];
    if (skin.skinLink) {
      links.push('<a href="' + escapeHtml(skin.skinLink) + '" target="_blank" rel="noopener">Скин на ely.by →</a>');
    }
    if (skin.author && skin.authorLink) {
      links.push('<a href="' + escapeHtml(skin.authorLink) + '" target="_blank" rel="noopener">Автор: ' + escapeHtml(skin.author) + ' →</a>');
    }
    if (links.length) infoHtml += '<div class="skin-modal__links">' + links.join('') + '</div>';
    skinModalInfo.innerHTML = infoHtml;

    skinModal.hidden = false;
    document.body.style.overflow = 'hidden';

    const modalKey = 'modal-' + skin.id;
    if (skinViewers.has(modalKey)) {
      try { skinViewers.get(modalKey).dispose(); } catch (e) {}
      skinViewers.delete(modalKey);
    }

    await new Promise((r) => setTimeout(r, 60));

    const stage = skinModalCanvas.parentNode;
    const maxW = Math.min(360, (stage ? stage.clientWidth : window.innerWidth) - 40);
    const maxH = Math.min(540, window.innerHeight - 260);

    if (!window.skinview3d) {
      renderModal2DFallback(skin);
      return;
    }

    try {
      const viewer = new window.skinview3d.SkinViewer({
        canvas: skinModalCanvas,
        width: maxW,
        height: maxH,
      });
      viewer.autoRotate = true;
      viewer.autoRotateSpeed = 0.5;
      viewer.controls.enableZoom = true;
      viewer.controls.enablePan = false;
      viewer.controls.enableRotate = true;
      viewer.zoom = 0.9;

      await viewer.loadSkin(skin.file);

      if (openSkin !== skin || skinModal.hidden) {
        try { viewer.dispose(); } catch (e) {}
        return;
      }

      skinViewers.set(modalKey, viewer);
    } catch (e) {
      console.warn('Skin modal 3D failed:', e);
      renderModal2DFallback(skin);
    }

    if (opts.updateHash !== false) {
      try { history.replaceState(null, '', '#skin=' + skin.id); } catch (e) {}
    }
  }

  function renderModal2DFallback(skin) {
    const canvas = skinModalCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.style.display = 'block';

    const img = new Image();
    img.onload = () => {
      const scale = 6;
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.style.maxWidth = '100%';
      canvas.style.height = 'auto';
      canvas.style.imageRendering = 'pixelated';
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.onerror = () => {
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Не удалось загрузить', canvas.width / 2, canvas.height / 2);
    };
    img.src = skin.file;
  }

  function closeSkinModal(opts) {
    opts = opts || {};
    skinModal.hidden = true;
    document.body.style.overflow = '';

    if (openSkin) {
      const key = 'modal-' + openSkin.id;
      if (skinViewers.has(key)) {
        try { skinViewers.get(key).dispose(); } catch (e) {}
        skinViewers.delete(key);
      }
    }
    openSkin = null;

    if (opts.updateHash !== false) {
      try { history.replaceState(null, '', '#view=' + activeView); } catch (e) {}
    }
  }

  /* ---------------- Скачивание скина ---------------- */
  async function downloadSkin(skin) {
    const url = skin.file;
    const safeName = (skin.id || 'skin').replace(/[^a-z0-9_-]/gi, '_');
    const filename = safeName + '.png';

    try {
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const blob = await resp.blob();

      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
      toast('Скачано: ' + filename);
    } catch (e) {
      console.warn('Download failed:', e);
      window.open(url, '_blank');
      toast('Открыто в новой вкладке');
    }
  }

  /* ==========================================================================
     ПАСХАЛКИ
     1. Клик по ✦ в шапке ×3  → слот-машина «Удача»
     2. Konami-код            → режим «Брутализм 2.0»
     3. Долгий клик по карточке → raw JSON этой записи
     4. projects.json: hidden → карточка-призрак по #project=<id>
     ========================================================================== */

  /* ---------- 4. Карточка-призрак ---------- */
  const revealed = new Set();

  function isRevealed(proj) {
    return !proj || !proj.hidden || revealed.has(proj.id);
  }

  function revealProject(proj) {
    if (!proj || !proj.hidden || revealed.has(proj.id)) return;
    revealed.add(proj.id);
    buildTagBar();
    updateStats();
    render();
    toast('Кто-то нашёл потайную дверь');
  }

  /* ---------- 3. Долгий клик → raw JSON ---------- */
  function rawJsonFor(card) {
    const proj = allProjects.find((p) => p.id === card.dataset.id);
    if (!proj) return;

    const show = () => {
      const back = card.querySelector('.card__json');
      if (!back) return;
      back.querySelector('pre').textContent = JSON.stringify(proj, null, 2);
      card.classList.add('is-flipped');
    };
    const hide = () => card.classList.remove('is-flipped');

    if (!card.querySelector('.card__json')) {
      const node = document.createElement('div');
      node.className = 'card__json';
      node.innerHTML = '<pre></pre><span class="card__json-hint">клик — закрыть</span>';
      node.addEventListener('click', (e) => {
        e.stopPropagation();
        hide();
      });
      card.appendChild(node);
    }
    show();
  }

  /* ---------- 2. Режим «Брутализм 2.0» ---------- */
  function isBrutal() {
    return document.body.classList.contains('brutal');
  }

  function restoreBrutal() {
    try {
      if (localStorage.getItem(BRUTAL_KEY) === '1') setBrutal(true, true);
    } catch (e) {}
  }

  function setBrutal(on, silent) {
    document.body.classList.toggle('brutal', on);
    try {
      if (on) localStorage.setItem(BRUTAL_KEY, '1');
      else localStorage.removeItem(BRUTAL_KEY);
    } catch (e) {}
    if (!silent) toast(on ? 'Режим брутализма' : 'Брутализм выключен');
  }

  function bindKonami() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isBrutal()) {
        setBrutal(false);
        return;
      }

      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === KONAMI[konamiPos]) {
        konamiPos++;
        if (konamiPos === KONAMI.length) {
          konamiPos = 0;
          setBrutal(!isBrutal());
        }
      } else {
        konamiPos = key === KONAMI[0] ? 1 : 0;
      }
    });
  }

  /* ---------- 1. Слот-машина ---------- */

  function bindEggTrigger() {
    if (!eggTrigger) return;

    eggTrigger.addEventListener('click', (e) => {
      // ✦ — декоративный знак внутри ссылки на главную, клик по нему не должен уводить
      e.preventDefault();
      e.stopPropagation();

      eggClicks++;
      clearTimeout(eggTimer);
      eggTimer = setTimeout(() => { eggClicks = 0; }, 1200);

      if (eggClicks >= 3) {
        eggClicks = 0;
        clearTimeout(eggTimer);
        openSlots();
      } else {
        eggTrigger.classList.remove('is-tapped');
        void eggTrigger.offsetWidth;
        eggTrigger.classList.add('is-tapped');
      }
    });

    eggTrigger.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        eggTrigger.click();
      }
    });
  }

  /* Символы барабанов берутся из projects.json — новый проект попадает в слоты сам */
  function slotCandidates() {
    return allProjects.filter((p) => !p.hidden && isGame(p));
  }

  function slotIconHtml(proj) {
    return pickIconHtml(proj);
  }

  function randomProject(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function openSlots() {
    if (!slotsEl) return;
    const candidates = slotCandidates();
    if (candidates.length === 0) {
      toast('Крутить нечего — нет проектов');
      return;
    }
    slotsToken++;
    slotsEl.hidden = false;
    document.body.style.overflow = 'hidden';
    slotsResult = null;
    slotsBusy = false;
    resetLever();
    if (slotsStatus) slotsStatus.textContent = 'Дёрни ручку — судьба решит за тебя';
    renderSlotStrips(candidates);
    if (slotsLever) slotsLever.focus();
  }

  function closeSlots() {
    if (!slotsEl || slotsEl.hidden) return;
    slotsToken++;
    slotsEl.hidden = true;
    document.body.style.overflow = '';
    slotsResult = null;
    slotsBusy = false;
    resetLever();
  }

  function renderSlotStrips(candidates) {
    if (!slotsEl) return;
    const list = candidates || slotCandidates();
    slotsEl.querySelectorAll('.slot-reel__strip').forEach((strip, i) => {
      const proj = list[i % list.length];
      strip.innerHTML = slotIconHtml(proj);
      strip.classList.remove('is-spinning');
    });
  }

  function spinReel(strip, finalProj, delay, pool) {
    return new Promise((resolve) => {
      strip.classList.add('is-spinning');
      const stepMs = 60;
      const duration = 700 + delay;
      const started = Date.now();
      const id = setInterval(() => {
        if (Date.now() - started >= duration) {
          clearInterval(id);
          strip.classList.remove('is-spinning');
          strip.innerHTML = slotIconHtml(finalProj);
          resolve();
          return;
        }
        strip.innerHTML = slotIconHtml(randomProject(pool));
      }, stepMs);
    });
  }

  async function spinSlots() {
    if (slotsBusy || !slotsEl || slotsEl.hidden) return;
    const pool = slotCandidates();
    if (pool.length === 0) return;

    const token = slotsToken;
    slotsBusy = true;
    if (slotsStatus) slotsStatus.textContent = 'Крутим…';
    pullLever(true);

    // Первый барабан — сам проект, остальные — случайные проекты из пула
    const winner = randomProject(pool);
    const reels = slotsEl.querySelectorAll('.slot-reel__strip');
    const shown = [winner, randomProject(pool), randomProject(pool)];

    await Promise.all([
      spinReel(reels[0], shown[0], 0, pool),
      spinReel(reels[1], shown[1], 180, pool),
      spinReel(reels[2], shown[2], 360, pool)
    ]);

    if (token !== slotsToken) return; // слоты закрыли во время прокрутки

    pullLever(false);
    slotsBusy = false;
    slotsResult = winner;

    const jackpot = shown[0].id === shown[1].id && shown[1].id === shown[2].id;
    if (slotsStatus) {
      slotsStatus.textContent = jackpot
        ? '777 · джекпот: ' + winner.name
        : 'Выпало: ' + winner.name;
    }
    toast(jackpot ? '777 · джекпот' : 'Выпало: ' + winner.name);

    // Игра открывается сама
    setTimeout(() => {
      if (token !== slotsToken) return;
      const proj = winner;
      closeSlots();
      openProjectModal(proj);
    }, 900);
  }

  /* ---------- Ручка ----------
     Кадры 1–6: ручка уходит по дуге вниз-вправо до упора, затем пружина
     возвращает её наверх с перелётом. Угол живёт в CSS-переменной --lever-angle. */
  const LEVER_MAX_ANGLE = 145;   // градусов: полный ход до упора
  const LEVER_FULL_PX  = 96;     // сколько пикселей тянуть мышкой до полного хода
  const LEVER_TRIGGER  = 0.4;    // доля хода, после которой бросок засчитан

  function leverEl() { return slotsEl && slotsEl.querySelector('.lever'); }
  function machineEl() { return slotsEl && slotsEl.querySelector('.slots__machine'); }

  function setLeverAngle(deg) {
    const lever = leverEl();
    if (!lever) return;
    const a = Math.max(0, Math.min(LEVER_MAX_ANGLE, deg));
    lever.style.setProperty('--lever-angle', a + 'deg');
  }

  function pullLever(pulled) {
    const machine = machineEl();
    if (!machine) return;
    if (pulled) {
      machine.classList.remove('is-returning');
      machine.classList.add('is-pulled');
      setLeverAngle(LEVER_MAX_ANGLE);
    } else {
      returnLever();
    }
  }

  // Пружинный возврат: медленнее и с перелётом, поэтому отдельный тайминг
  let leverReturnTimer = 0;
  function returnLever() {
    const machine = machineEl();
    if (!machine) return;
    clearTimeout(leverReturnTimer);
    machine.classList.remove('is-pulled');
    machine.classList.add('is-returning');
    setLeverAngle(0);
    leverReturnTimer = setTimeout(() => machine.classList.remove('is-returning'), 520);
  }

  function resetLever() {
    const machine = machineEl();
    clearTimeout(leverReturnTimer);
    leverReturnTimer = 0;
    if (machine) machine.classList.remove('is-pulled', 'is-dragging', 'is-returning');
    setLeverAngle(0);
  }

  function bindLever() {
    if (!slotsLever || !slotsEl) return;
    const arm = slotsEl.querySelector('.lever__arm');
    const machine = machineEl();
    if (!arm || !machine) return;

    let dragging = false;
    let startY = 0;
    let pulled = 0;   // 0..1 — доля хода

    const applyPull = (ratio) => {
      pulled = Math.max(0, Math.min(1, ratio));
      setLeverAngle(pulled * LEVER_MAX_ANGLE);
    };

    slotsLever.addEventListener('pointerdown', (e) => {
      if (slotsBusy) return;
      e.preventDefault();
      clearTimeout(leverReturnTimer);
      dragging = true;
      startY = e.clientY;
      pulled = 0;
      machine.classList.remove('is-pulled', 'is-returning');
      machine.classList.add('is-dragging');
      applyPull(0);
      try { slotsLever.setPointerCapture(e.pointerId); } catch (err) {}
    });

    slotsLever.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      applyPull((e.clientY - startY) / LEVER_FULL_PX);
    });

    const release = () => {
      if (!dragging) return;
      dragging = false;
      machine.classList.remove('is-dragging');
      if (pulled >= LEVER_TRIGGER) {
        spinSlots();
      } else {
        returnLever();
      }
    };

    slotsLever.addEventListener('pointerup', release);
    slotsLever.addEventListener('pointercancel', release);

    // Клик по ручке и Enter/Space — тоже бросок
    slotsLever.addEventListener('click', (e) => {
      if (e.detail === 0) spinSlots(); // клавиатура
    });
    slotsLever.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        spinSlots();
      }
    });
  }

  function bindSlots() {
    if (!slotsEl) return;

    slotsEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-slots-close]')) closeSlots();
    });

    bindLever();
  }

  /* ---------- Старт ---------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
