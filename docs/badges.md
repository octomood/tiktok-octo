# Бейджи сообщества у ников

Общие правила — в [AGENTS.md](../AGENTS.md).

Когда пользователь просит выдать, изменить или снять значок (бейдж) возле
ника в клиенте:

- Редактируйте только [`src/main/badges.json`](../src/main/badges.json):
  предустановленные роли — в `roles`, конкретные пользователи — в `users`.
- Ключ в `users` — TikTok-ник в нижнем регистре **без `@`** (например,
  `churros_dev`). Не выдумывайте ники, причины и описания: берите их из
  просьбы пользователя; если ник или текст описания не указаны — уточните.
- Формат записи пользователя (один объект или массив объектов для нескольких
  бейджей):
  - `role` _(необязательно)_: `creator`, `dev`, `supporter`, `bug_hunter`,
    `verified` — задаёт значения по умолчанию;
  - `icon`: ID иконки из [`src/main/badge-icons.js`](../src/main/badge-icons.js)
    (50 штук `01_code_brackets` … `50_coffee_chill` и короткие алиасы: `code`,
    `terminal`, `bug`, `gear`, `puzzle`, `rocket`, `bolt`, `wand`, `heart`,
    `fire`, `star`, `sparkles`, `thumbs-up`, `shield`, `check`, `alert`,
    `bell`, `chat`, `megaphone`, `handshake`, `cpu`, `git`, `wrench`,
    `display`, `database`, `cloud`, `key`, `lock`, `palette`, `layers`, `eye`,
    `camera`, `play`, `music`, `sliders`, `crown`, `gem`, `trophy`, `medal`,
    `party`, `clap`, `wink`, `team`, `plane`, `globe`, `link`, `book`,
    `folder`, `hourglass`, `coffee`);
  - `title` (до 80 символов) и `description` (до 320 символов) — короткий
    заголовок роли и история/благодарность, показываемые в модалке по клику;
  - `accent` (`primary` | `secondary` | `tertiary`) или `color` (`#RRGGBB`,
    опционально — иначе цвет берётся из текущей MD3-палитры пользователя).
- После правок `src/main/badges.json` проверьте валидность JSON и
  `npx prettier --check src/main/badges.json` — прогонять `npm test` или
  `test/user-badges.spec.js` ради одной записи в JSON не нужно (тест бейджей
  запускайте только при правке самой логики бейджей). Новую версию приложения
  в `package.json` ради выдачи бейджа не поднимайте: после коммита/пуша в `main`
  клиенты подтягивают обновлённый `badges.json` с GitHub автоматически.
