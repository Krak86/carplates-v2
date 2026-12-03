# Accessibility statement - DRAFT (Step 12 prep, 2026-12-03)

Status: **draft text, not published, no conformance claim.** Nothing here says the manual assistive-tech pass was done: that is the owner's (Step 12). Publish only after the checklist in part 2 has results; then fill the `[ ]` fields, add `a11y.statement.*` keys (en/ru/ua only, see `docs/features-reference.md` "Language dictionaries") and a link from About or Legal. UI text uses "-", not an em dash.

Decisions still open (owner): the contact (the `/contact` form or `/discuss`), the date of the last review, whether the statement lives on `/about` or its own route.

## 1. Statement text

### en

**Accessibility**

We aim for carsua.app to meet the Web Content Accessibility Guidelines (WCAG) 2.2, level AA. This is our target, not a certified result: [we have not had an independent audit].

What we have done: automated checks (axe-core in the browser and in unit tests, lint rules for accessible markup) run on every change; all dialogs are native modal dialogs with a keyboard focus trap, Escape and focus return; maps and charts have a data table as a text alternative; moving backgrounds and the news ticker can be paused; the interface respects reduced motion, increased contrast and forced colors settings; text and controls were checked at 320 px width and with increased text spacing.

Known gaps:

- Muted text on very dark background photos in the light theme can fall short of the 4.5:1 contrast ratio.
- The racing game is played with a keyboard or touch buttons and needs a screen to play; it has no non-visual mode.
- Interactive maps (Leaflet) can be explored with a keyboard through the table or the roving dots, but street-level detail is only on the map.
- We have not yet tested with screen readers on every page: [state what was tested, with which readers, when].
- Third-party content (embedded video, 3D and 360 views, map tiles, news snippets) is outside our control.

Feedback: if something does not work for you, write to us via [contact link] and name the page and the assistive technology you use. We aim to reply within [N] working days.

Last reviewed: [date].

### ru

**Доступность**

Мы стремимся, чтобы carsua.app соответствовал Руководству по доступности веб-контента (WCAG) 2.2, уровень AA. Это наша цель, а не подтверждённый результат: [независимого аудита пока не было].

Что сделано: автоматические проверки (axe-core в браузере и в юнит-тестах, правила линтера для доступной разметки) запускаются при каждом изменении; все диалоги - нативные модальные окна с ловушкой фокуса, закрытием по Escape и возвратом фокуса; у карт и графиков есть таблица данных как текстовая альтернатива; движущиеся фоны и бегущую строку новостей можно остановить; интерфейс учитывает настройки уменьшения анимации, повышенной контрастности и принудительных цветов; текст и элементы управления проверены при ширине 320 px и при увеличенных интервалах текста.

Известные недостатки:

- Приглушённый текст на очень тёмных фоновых фото в светлой теме может не дотягивать до контраста 4,5:1.
- В гоночную игру играют с клавиатуры или сенсорными кнопками, нужен экран; режима без зрения нет.
- Интерактивные карты (Leaflet) доступны с клавиатуры через таблицу или точки с переключением стрелками, но уличные детали есть только на самой карте.
- Мы ещё не проверили все страницы со скринридерами: [указать, что и с какими программами проверено и когда].
- Сторонний контент (встроенное видео, 3D и панорамы 360, тайлы карт, фрагменты новостей) нам неподконтролен.

Обратная связь: если что-то не работает, напишите нам через [ссылка на контакт], укажите страницу и ваши вспомогательные технологии. Мы стараемся ответить в течение [N] рабочих дней.

Дата последней проверки: [дата].

### ua

**Доступність**

Ми прагнемо, щоб carsua.app відповідав Настановам з доступності вебвмісту (WCAG) 2.2, рівень AA. Це наша мета, а не підтверджений результат: [незалежного аудиту поки не було].

Що зроблено: автоматичні перевірки (axe-core у браузері та в юніт-тестах, правила лінтера для доступної розмітки) запускаються під час кожної зміни; усі діалоги - нативні модальні вікна з пасткою фокуса, закриттям за Escape і поверненням фокуса; для карт і графіків є таблиця даних як текстова альтернатива; рухомі фони та рядок новин можна зупинити; інтерфейс враховує налаштування зменшення анімації, підвищеної контрастності та примусових кольорів; текст і елементи керування перевірено при ширині 320 px та зі збільшеними інтервалами тексту.

Відомі недоліки:

- Приглушений текст на дуже темних фонових фото у світлій темі може не досягати контрасту 4,5:1.
- У гоночну гру грають з клавіатури або сенсорними кнопками, потрібен екран; режиму без зору немає.
- Інтерактивні карти (Leaflet) доступні з клавіатури через таблицю або точки з перемиканням стрілками, але вуличні деталі є лише на самій карті.
- Ми ще не перевірили всі сторінки зі скрінрідерами: [вказати, що і з якими програмами перевірено та коли].
- Сторонній вміст (вбудоване відео, 3D та панорами 360, тайли карт, фрагменти новин) нам непідконтрольний.

Зворотний зв'язок: якщо щось не працює, напишіть нам через [посилання на контакт], вкажіть сторінку та ваші допоміжні технології. Ми намагаємося відповісти протягом [N] робочих днів.

Дата останньої перевірки: [дата].

## 2. Manual screen-reader and keyboard checklist (owner)

Record each row as pass / fail + one line of what was heard. A fail becomes a follow-up in `PLAN.md` "Accessibility". Test on the production-like build, both light and dark theme once.

Setups: NVDA + Firefox, NVDA + Chrome (Windows); VoiceOver + Safari (iOS); TalkBack + Chrome (Android). Keyboard-only run (no mouse) on desktop for every flow.

| #   | Flow                       | What to check                                                                                                                                                       | NVDA FF | NVDA Ch | VO iOS | TalkBack | Keys only |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------- | ------ | -------- | --------- |
| 1   | Page load + skip link      | Tab once: "Skip to main content" is first and visible; Enter lands in `main`; page title is read                                                                    |         |         |        |          |           |
| 2   | Search by plate            | Input has a name; typing a plate, Enter; result announced (live region); focus does not drop to `body`                                                              |         |         |        |          |           |
| 3   | Plate result card          | Headings in order; plate, region, VIN rows read as label + value; copy buttons named; chips read their text (status, stars)                                         |         |         |        |          |           |
| 4   | VIN result                 | Same as 3; photos have alt only when informative                                                                                                                    |         |         |        |          |           |
| 5   | Route change               | Moving between Home, Stats, About announces the new page; focus goes to the heading or `main`                                                                       |         |         |        |          |           |
| 6   | Compare                    | Table has caption and row/column headers; sortable headers say sorted ascending/descending; selecting vehicles is announced                                         |         |         |        |          |           |
| 7   | One modal (sign-out, game) | Opens with a name read; Tab stays inside; Escape closes; focus returns to the opener; background not reachable                                                      |         |         |        |          |           |
| 8   | One chart + data table     | "View data as a table" disclosure is found; table has caption; numbers match the chart                                                                              |         |         |        |          |           |
| 9   | Map (`/stats`, hazards)    | One Tab stop; arrows move between regions/dots, name read with the value; hazard map only: Enter opens the popup (`/stats` map has none); table alternative present |         |         |        |          |           |
| 10  | Sign-in                    | Fields named, errors read and linked to the field, success announced, focus ends somewhere sensible                                                                 |         |         |        |          |           |
| 11  | Forms (contact, advanced)  | Required state, error text, hints read; submit result announced                                                                                                     |         |         |        |          |           |
| 12  | Motion                     | Header pause button named and state announced; news ticker pause works; nothing moves with reduced motion on                                                        |         |         |        |          |           |
| 13  | Language                   | Switching ua / ru / en changes the voice for the page; foreign fragments (reviews, IPA) switch voice                                                                |         |         |        |          |           |
| 14  | Media                      | Crash-test video and 3D/360 dialogs: name read, controls named, text alternative or source link reachable; pronunciation clip has its text                          |         |         |        |          |           |
| 15  | Zoom and reflow            | 200 % browser zoom and a 320 px window: no horizontal scroll of the page, no clipped text (owner visual pass)                                                       |         |         |        |          |           |
| 16  | Contrast modes             | Windows contrast theme / forced colors and `prefers-contrast: more`: focus ring, pressed/selected states and borders stay visible (owner pass)                      |         |         |        |          |           |
| 17  | Touch (iOS / Android)      | Swipe order matches reading order; targets reachable; no gesture-only action (photo editor tap, carousel arrows)                                                    |         |         |        |          |           |

Result log (fill in): date, build version, tester, setup, pass count, list of fails.

### Run 1 - 2026-12-03, owner, keyboard only (desktop Chrome, localhost and carsua.app)

Screen-reader columns (NVDA, VoiceOver, TalkBack) are **not run yet**. Keys-only column:

| #   | Result      | Note                                                                                                                                                                                                   |
| --- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | pass        | Skip link visible with focus ring; Enter lands in `main` (no ring on `main`, fine); next Tab is the first search control                                                                               |
| 2   | pass        | Tab order "+", input, clear, Search, "Search by image" is correct; live-region announcement needs a screen reader                                                                                      |
| 3-4 | pass        |                                                                                                                                                                                                        |
| 5   | pass + fail | Route change moves focus to `main` (accepted by the checklist). Was a fail: the "?" help popover opened on keyboard focus and covered content (A11Y-1, fixed: opens on Enter/Space/click)              |
| 6   | pass        |                                                                                                                                                                                                        |
| 7   | pass        | Sign-out modal keeps Tab inside (3 stops), Escape closes; race modal closes on Escape                                                                                                                  |
| 8   | pass        | "View data as a table" present on charts                                                                                                                                                               |
| 9   | pass        | `/stats` map: arrows and the focus tooltip work (region name + value). Enter does nothing by design (no click action outside the quiz); checklist row corrected. Hazard map Enter popup still to check |
| 10  | pass        |                                                                                                                                                                                                        |
| 11  | pass        |                                                                                                                                                                                                        |
| 12  | partly      | Header pause works; news ticker pause and reduced-motion not reported                                                                                                                                  |
| 13  | not tested  | NVDA has only an English voice (eSpeak NG has uk/ru: Settings > Speech > Synthesizer, "Automatic language switching")                                                                                  |
| 14  | pass        |                                                                                                                                                                                                        |
| 15  | pass        | 200 % and 500 % zoom                                                                                                                                                                                   |
| 16  | partly      | `prefers-contrast: more` pass; `forced-colors` / Windows contrast theme not reported                                                                                                                   |
| 17  | not tested  | Needs a phone                                                                                                                                                                                          |

Fails: A11Y-1 (help popover opened on focus; fixed in `InfoPopover.tsx`, re-check in the browser). The flow 9 "fail" was a checklist mistake (no Enter popup on the `/stats` map). Pass count: 12 of 17 flows fully, 3 partly, 2 not tested.
