# Мой хаб веб-проектов · Neo-Brutalist

Единый портал для веб-игр, экспериментов и Minecraft-скинов. Стиль — Neo-Brutalist: жирные чёрные обводки, offset-тени, кислотные акценты на кремовом фоне.

![Хаб проектов](screens/hero.png)

## Содержание

- [Скриншоты](#скриншоты)
- [Что умеет](#что-умеет)
- [Структура](#структура)
- [Локальный запуск](#локальный-запуск)
- [Как добавить проект](#как-добавить-проект)
- [SVG-иконки проектов](#svg-иконки-проектов)
- [Как обновить проект](#как-обновить-проект)
- [Как добавить скин](#как-добавить-скин)
- [Деплой](#деплой-github-pages)
- [Тонкости](#тонкости)

## Скриншоты

**Главный экран** — карточки проектов, статистика, поиск и категории:

![Главный экран](screens/desktop.png)

**Скины** — 3D-просмотр через `skinview3d`, скачивание PNG и ссылки на ely.by:

![Скины](screens/skins.png)

**Мобильная версия** — одна колонка, увеличенные кнопки, безопасные отступы:

<img src="screens/mobile.png" alt="Мобильная версия" width="390">

## Что умеет

- 🔍 Поиск по названию, описанию и тегам
- 🏷️ Фильтр по категориям (теги собираются из `projects.json` автоматически)
- ★ Избранное в `localStorage`
- 🕒 Недавние — последние 12 запущенных проектов
- 🎨 Скины: 3D через `skinview3d`, скачивание, ссылки на ely.by
- ⌨️ Клавиши: `/` — поиск, `Esc` — закрыть, `1–9` — запустить N-й проект
- 🔗 Прямые ссылки: `/#project=lux-7`, `/#skin=aquarium-frutiger-aero`
- 🖼️ Запуск проекта в модалке через iframe + кнопка «Новая вкладка»
- 💾 Cache-busting: хаб делает HEAD-запрос к `index.html` проекта и подставляет `?v=…` по `Last-Modified` (или `ETag`)
- 📱 Адаптив под мобильные

## Структура

```
/
├── index.html        ← хаб + inline SVG-спрайт иконок проектов
├── hub.css           ← Neo-Brutalist стили
├── hub.js            ← логика: рендер, фильтры, модалки, скины
├── projects.json     ← манифест проектов (name, path, icon, iconSvg, color, tags)
├── skins.json        ← манифест скинов
├── icon.svg          ← фавикон хаба
├── screens/          ← скриншоты для README
├── skins/            ← PNG-файлы скинов (64×64)
└── projects/         ← сами проекты, каждый в своей папке
    ├── lux-7/
    ├── arcanum/
    ├── orbis/
    └── quota/
```

Хаб — статика без сборки: `index.html` + `hub.css` + `hub.js` + два JSON-манифеста. Никаких зависимостей, кроме `skinview3d` с CDN (и он опционален — есть 2D-fallback).

## Локальный запуск

```bash
python3 -m http.server 8000
```

Открыть `http://localhost:8000/`. Именно по HTTP, не через `file://` — иначе не сработает `fetch('projects.json')` и хаб покажет блок «Не удалось загрузить projects.json».

## Как добавить проект

1. Создать папку `projects/<id>/`, положить туда `index.html` и файлы проекта.
2. Добавить запись в `projects.json`:

```json
{
  "id": "my-game",
  "name": "Моя игра",
  "desc": "Короткое описание.",
  "path": "projects/my-game/",
  "icon": "🎮",
  "iconSvg": "g-my-game",
  "color": "green",
  "tags": ["arcade", "2d"],
  "accent": "#22c55e",
  "added": "2026-11-04"
}
```

| Поле | Что это |
|---|---|
| `id` | Уникальный ID (латиница, без пробелов) |
| `name` | Название |
| `desc` | Описание |
| `path` | Путь до папки с завершающим слэшем |
| `icon` | Fallback: emoji или inline SVG (`<svg>…</svg>`) |
| `iconSvg` | ID `<symbol>` из SVG-спрайта — приоритетнее `icon` |
| `color` | Цвет карточки: `yellow` `pink` `blue` `green` `orange` `purple` |
| `tags` | Массив тегов (из них строится фильтр категорий) |
| `accent` | HEX-акцент (для совместимости) |
| `added` | Дата `YYYY-MM-DD`, по ней сортируется выдача |

## SVG-иконки проектов

Иконки лежат в inline-спрайте в начале `<body>` файла `index.html`:

```html
<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true"
     style="position:absolute;width:0;height:0;overflow:hidden">
  <symbol id="g-lux7" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="2.5"/>
    <path d="M11 11 L21 11 L15 22" fill="none" stroke="currentColor"
          stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <!-- ... -->
</svg>
```

Правила для новых иконок:

- `viewBox="0 0 32 32"` — обязательно, иначе иконка сломается в карточке
- `stroke="currentColor"` / `fill="currentColor"` — иконка наследует цвет
- `stroke-width` в диапазоне `2–3` — соответствует бруталистской обводке
- `id` начинается с `g-` — соглашение проекта
- 3–4 элемента на иконку — минимализм работает лучше

Затем в `projects.json` укажи `"iconSvg": "g-мой-id"` — значение совпадает с `id` тега `<symbol>`. Если SVG не нужен, оставь только `icon` (emoji) — он используется как fallback.

## Как обновить проект

Заменить содержимое папки `projects/<id>/`. `projects.json` менять не нужно: хаб делает HEAD-запрос к `index.html` проекта, берёт `Last-Modified` (или `ETag`) и подставляет `?v=…` в URL iframe.

## Как добавить скин

1. Положить PNG 64×64 в `skins/`.
2. Добавить запись в `skins.json`:

```json
{
  "id": "my-skin",
  "name": "Мой скин",
  "file": "skins/my-skin.png",
  "description": "Описание",
  "skinLink": "https://ely.by/skins/s4498215",
  "author": "BebriK118",
  "authorLink": "https://ely.by/u5114276"
}
```

## Деплой (GitHub Pages)

1. Push в репозиторий.
2. Settings → Pages → Branch: `main`, Folder: `/ (root)`.
3. Через 30–60 секунд сайт доступен на `https://<юзер>.github.io/<репо>/`.

## Тонкости

- **PWA-установка** внутри iframe не работает — используй «Новая вкладка».
- **Service Worker** в iframe не регистрируется; хаб к тому же чистит устаревшие SW и кэши `lux7-*` один раз на версию.
- **localStorage** общий на домен, поэтому у проектов свои префиксы (`lux7_*`, `arcanum_*`).
- **skinview3d** грузится с `cdn.jsdelivr.net`; если нет WebGL2 или CDN недоступен — скин показывается как 2D-пиксель-арт.
- Если в корень добавить `.nojekyll`, GitHub Pages не будет прогонять сайт через Jekyll и не проигнорирует папки, начинающиеся с `_`.