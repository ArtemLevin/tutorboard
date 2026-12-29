# TutorBoard — roadmap интеллектуальной предметной доски (Phase 9+)

**Дата:** 29.12.2026  
**Статус:** Proposed / готов к декомпозиции на отдельные PR; реализация не начата этим документом.  
**Репозиторий:** ArtemLevin/tutorboard  
**Проверенная база:** [main @ 52bc18c319c33f28b0e1e5d9153bc469743bfa20](https://github.com/ArtemLevin/tutorboard/commit/52bc18c319c33f28b0e1e5d9153bc469743bfa20), PR #336 (Shift+S PDF export).  
**Тип задачи:** документация, без изменения runtime.  
**Владельцы смежных контуров:** tutorboard (UI, BoardDocument, commands), GeometryOS (canonical geometry), tutor-assistant-web (identity, Board API, авторизация, shared persistence, lessons), tutor-assistant / TutorOS (транскрипт и материалы; точный контракт требует отдельной сверки).

## 1. Цель и рамки

Превратить TutorBoard в рабочее пространство преподавателя математики, физики и химии, где запись и чертёж остаются привычными, а выделение математически осмысленного объекта открывает подходящие действия: проверить, решить, построить, объяснить, сгенерировать аналог, визуализировать. Подготовленные материалы доступны повторно, занятие удобно вести по сценам, а после урока подтверждённое содержимое может поступать в TutorOS.

Сценарий целевого урока:

1. Преподаватель открывает существующую доску, выбирает сцену «Разминка» или вставляет шаблон.
2. Ученик решает задачу от руки; преподаватель выделяет только нужный фрагмент, выбирает «Проверить» или «Распознать формулу».
3. AI формирует черновик ответа, который преподаватель проверяет; принятый результат добавляется отдельным действием с Undo. График или интерактив создаётся через штатный предметный модуль либо изолированный виджет.
4. Учитель раскрывает шаги решения, переключает сцены, запускает таймер; ученик видит разрешённую часть доски. Локальный Solo сохраняет полностью офлайн-режим при отключённом AI.
5. «Завершить урок» фиксирует выбранную версию материалов; автоматизация может сформировать черновик пособия и тренировок, после оценки преподавателем возможна публикация в кабинете ученика.

Продуктовые критерии успеха (цели, подлежащие измерению в pilot): обычная запись не замедляется; типовые действия с выделением занимают 1–3 осмысленных шага; нажатие AI не блокирует перо; отказ провайдера не повреждает доску; экспорт воспроизводим; пользователь контролирует отправку данных и публикацию. Метрики и пороги уточняются в TB90-01 по реальным измерениям.

Связь с существующим планом: [PLAN.md](../../PLAN.md), [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md), [HTML widget plan](HTML_WIDGET_2026-12-26.md). Этот документ конкретизирует Phase 9+ и не изменяет текущие инварианты, приоритеты C3.9 и Pilot/Production Gates из PLAN.md §§18–21, 25, 27. Перед каждым PR проверяется свежий main, открытые PR, фактическое CI и release pin. Приоритет безопасности и сохранности данных выше новых функций.

## 2. Инвентаризация: использовать существующее ядро

Наличие кода в main не означает доступность в текущей установленной Solo-сборке или в production. Таблица основана на чтении дерева, исходников и документации указанного SHA, без запуска приложения.

| Существующая возможность | Подтверждение в репозитории | Решение roadmap |
| --- | --- | --- |
| HTML/SVG, AI-генерация и ревизия виджета | [html-widget-ai](../../src/app/board/html-widget-ai.ts), [HTML_WIDGET plan](HTML_WIDGET_2026-12-26.md), [Solo](../../deploy/solo/README.md), tests/solo/ai-widget.spec.ts | Общий вход AI из выделения. Сохранить widget.html и isolated runner; расширять типы результата по мере необходимости. |
| Формульное распознавание, Smart Ink, ввод функции | [handwriting controller](../../src/app/board/controllers/useBoardHandwritingController.ts), [Text and math](../architecture/TEXT_AND_MATH.md), math-ink adapters, Smart Ink v2 | Обобщить от функции к выражению, субъективно неоднозначные распознавания подтверждать. |
| Закладки viewport, режим занятия | [viewport bookmarks](../../src/app/board-chrome/viewport-bookmarks.ts), BoardLessonModeControls, tests/e2e/viewport-bookmarks.spec.ts, PLAN.md §28.3–28.4 | Сцены как расширение навигации и подготовки урока, не дублировать закладки. |
| Spotlight, указка, Teacher Follow | SpotlightOverlay.tsx, teacher-follow.ts, BoardTeacherFollowControls.tsx, tests/e2e/spotlight.spec.ts, teacher-follow-fullstack.yml | Лупа, таймер, явные состояния follow/pause; сохранить текущие права и модель presence. |
| Группы, блокировки, слои, выравнивание, дублирование, история, буфер | [Layers](../architecture/LAYERS.md), [CanvasContextMenu](../../src/app/board-chrome/CanvasContextMenu.tsx), selection/history/clipboard modules, PLAN.md §28.5 | Переиспользовать API; добавить удобные сценарии, не менять ownership. |
| Графики, безопасный expression engine и sampling | [COORDINATE_PLOT](../architecture/COORDINATE_PLOT.md), src/core/plot-expression, useCoordinatePlotController, tests/e2e/coordinate-plot-production.spec.ts | Расширить анализ функций и параметры, измерить пробелы относительно текущей функциональности. |
| Семантические 3D-модели, сечения, learning scenarios | [SOLID_3D](../architecture/SOLID_3D.md), [SOLID_3D_LEARNING](../architecture/SOLID_3D_LEARNING.md), src/core/solid-3d-learning, solid-3d-three adapter | Развивать готовый модуль; не создавать отдельный 3D-движок. |
| Локальное сохранение, snapshots, server sync, экспорт | [LOCAL_PERSISTENCE](../architecture/LOCAL_PERSISTENCE.md), [DOCUMENT_TRANSFER](../architecture/DOCUMENT_TRANSFER.md), [IMMUTABLE_SNAPSHOTS](../architecture/IMMUTABLE_SNAPSHOTS_AND_INCREMENTAL_SYNC.md), [synced-evidence](../../src/app/synced-evidence.ts) | Восстановление, частичный экспорт и интеграция урока через существующий pipeline. |
| Board-only / Solo | [ADR Board-only](../architecture/ADR_BOARD_ONLY_RUNTIME.md), [Solo README](../../deploy/solo/README.md) | Сохранять независимые режимы доставки. Shared AI и любые новые серверные записи требуют paired release. |

Файл src/core/board/document.ts на базе имеет schemaVersion 1.6; src/core/board/objects.ts содержит widget.html, math.coordinate-plot и другие текущие kinds. Старый BOARD_MODEL.md описывает 1.0; при расхождении использовать текущий code/schema/fixtures. Формульный AI Solo и remote Math Ink — разные контуры: build:solo отключает remote formula recognition по актуальной документации. Полноценный offline LaTeX renderer не следует считать готовым: TEXT_AND_MATH.md описывает ограниченный безопасный текстовый formatter.

## 3. Архитектурный контракт

- Единственный durable document owner — BoardDocument, сериализуемые данные и pure core reducer. Canvas/Konva, Three, iframe, React drafts, selection state и таймеры не сериализуются. Производные индексы/кэши пересоздаются.
- Сохранённые изменения проходят через useBoardDocumentController / штатный command path; logical batch образует один Undo, server writes — защищённый, атомарный command/revision protocol. Проверять актуальное envelope version по contracts/board/v1, не замораживать его на историческом значении из старых docs.
- Соблюдать направление core → независимый domain, modules → core и public.ts, adapters → ports, app → composition; никаких deep cross-module imports, runtime dependency в core, прямых мутаций renderer или второго документа.
- Штатные математические сущности (ГИР, графики, 3D) сохраняют своих semantic owners. Visual move/style не меняют математические данные. Новые типизированные операции получают validator, round-trip, limits, fixtures, export projection и deterministic replay.
- PLAN.md §2 инварианты (далее I1–I10 — номера пунктов этого раздела, не новые идентификаторы проекта): I1 revision integrity; I2 sync не создаёт board; I3 server authority; I4 principal/access-scoped durable state; I5 access epoch; I6 terminal revoke; I7 invitation secrecy; I8 ticket secrecy; I9 least privilege; I10 full-runtime compatibility. Дополнительно обязательны ownership и coordinate/geometry/history boundaries из .agent/AGENT.md.
- Сначала маленькая вертикаль на Solo/локальной доске. UI может объявить capability, но только сервер разрешает shared mutation. Release flag выключен до paired contract/E2E gate. Guest не получает чужие токены, private objects или hidden answers.
- Новая сторонняя dynamically loaded plugin system и marketplace не входят в scope. Встроенный каталог контролируемых шаблонов/виджетов достаточен. Нет отдельного backend, отдельной identity, произвольных URL провайдера или копирования бизнеса TutorOS.
- Новая схема принимается отдельным ADR по фактической потребности. Reader сохраняет неизвестный/повреждённый raw input для recovery; migration fixture, import/export, mixed-version clients, rolling rollout и forward recovery обязательны. Не делать downgrade, теряющий новый kind.
- Для Solo локальный сервер, облачный provider adapter и sandbox JS не становятся привилегированным мостом. Модельный ответ — untrusted proposal, без прямого исполнения команд или неконтролируемого доступа к доске.
- Визуальный язык: минималистичная монохромная академическая подача в эстетике Prada, компактный правый dock, аккуратная типографика, умеренные акценты. Контраст, клавиатурная доступность, reduced motion и touch важнее декоративных эффектов. Существующие shortcut W, Shift+S, стили линий, ввод текста и focus contract остаются совместимыми.

## 4. Очередность, зависимости и оценки

Оценка инженерного объёма для одного разработчика: S = 1–3 рабочих дня, M = 4–8, L = 9–18, XL = требуется spike и уточнение; CI/пилоты/внешние сервисы добавляют календарное время. Это planning estimates, не гарантированные сроки и не фактические результаты. Параллельность допускается после разделения boundary; интеграционные gates последовательны.

| Wave | Результат | PR/ID | Приоритет | Зависит от |
| --- | --- | --- | --- | --- |
| 0 | Аудит релизов, baseline, UX fixtures | TB90-01, TB90-02 | P0 | актуальные code/CI, PLAN.md |
| 1 | Быстрые инструменты урока | TB91-01…06 | P1 | 90; local-only; без изменения release priorities |
| 2 | AI Select + библиотека интерактивов | TB92-01…05 | P1 | 90; 91-02 для сохранения шаблона |
| 3 | Математические semantic actions | TB93-01…06 | P1/P2 | 92-01…03; существующие math modules |
| 4 | Предметные лаборатории | TB94-01…04 | P2 | 91-02, 92-05, 93-05 |
| 5 | Совместный урок, private data | TB95-01…04 | P1 shared | paired backend + security/access gates |
| 6 | TutorOS evidence и post-lesson | TB96-01…04 | P1 platform | 95-04, подтверждённый lesson contract |
| 7 | Productization и контроль нагрузки | TB97-01…03 | P2 | завершённые стабильные vertical slices |

Начать с TB90-01 и TB90-02. Затем TB91-01/02 и TB92-01/02 способны дать ощутимую пользу в личных уроках раньше сложных schema changes. TB93-01/02 и TB92-03/05 — следующая группа. Shared gates идут отдельно; при их блокировке продолжать проверяемую Solo-вертикаль без обхода авторизации. Независимые тяжёлые треки не объединять в один PR.

Статусы будущих задач: PROPOSED → READY (fresh audit + contract) → IN_PROGRESS → REVIEW → CI_GREEN (точный head) → MERGED → RELEASED (фиксированный artifact/deployment). NO_GO при отрицательном эксперименте, BLOCKED с причиной/следующим действием. Здесь все TB* имеют статус PROPOSED.

## 5. Wave 0 — readiness, scope и release gates

### TB90-01 — Baseline и карта релизов (S)

Targets: PLAN.md, docs/architecture/PERFORMANCE_BASELINE.md, package.json, .github/workflows, scripts/ci/compute-gate-routing.mjs, актуальные release pin в смежном репозитории. Снять матрицу Solo/локальный web/teacher/guest read-only/guest write. Проверить, какие пункты из §2 уже доступны, реальный актуальный CI, незакрытые perf/production blockers; не переобъявлять выполненные задачи.

Зафиксировать воспроизводимый workload: малый урок, 3k/5k/10k штрихов + 10 растров, несколько виджетов и 3D; p50/p95 input latency, viewport latency, peak memory, disk save, export time. Сверить existing budgets и paired C39 protocol. Цели для новых возможностей: отсутствие ухудшения относительно установленного release budget; если для новой операции бюджета нет — получить baseline и согласовать его до PR.

Acceptance: список фактических feature gaps, SHA/artifacts, baseline отчёт, links на применимые проверки. Нет production изменений. I1, I3, I9, I10.

### TB90-02 — UX и сценарии приемки (S)

Targets: App board composition, BoardToolDock, CanvasContextMenu, board-shortcuts.ts, BoardShortcutsDialog, tests/e2e/lesson-mode.spec.ts, canvas-context-menu.spec.ts, html-widget.spec.ts, tests/solo/ai-widget.spec.ts. Определить единый UX state diagram и список горячих клавиш; прототип контекстного AI-меню и панели сцен. Keyboard conflict/iframe focus проверять до назначения новых клавиш; явные подсказки capability/ошибок.

Acceptance: реальные user journeys и fixtures по 6 классу, ОГЭ, ЕГЭ, физике 7–9 классов, химии; teacher/guest/solo отличия, краткие критерии, mobile/desktop и accessibility. Review без изменения публичных контрактов.

## 6. Wave 1 — TutorBoard Teaching Toolkit (Solo-first)

### TB91-01 — Сцены урока (M)

Owner: src/app/board-chrome/viewport-bookmarks.ts, BoardViewportBookmarks, viewport controller. Расширить именованные закладки до упорядоченных сцен: «Разминка», «Теория», «Практика», «ДЗ»; создание из текущей области, переименование, сортировка, переход, предыдущая/следующая, опциональная bounded мини-карта. Хранить в версионированном board/principal-scoped preference store; поддержать прежние закладки и их скрытие в Settings. Межустройственные shared scenes — только отдельное решение о контракте.

Acceptance: создание/переход/reload не меняют объекты, undo history или общий viewport гостя; крайние координаты/zoom, corrupt prefs, scope switch, 10k-stroke scenario. Unit prefs migration + существующий viewport-bookmarks E2E. I4, I10.

### TB91-02 — Библиотека шаблонов и повторное использование (M)

Owner: src/modules/text-shape-placement (catalog/templates/public), clipboard, core document validation, HtmlWidgetWorkspace. Начать со встроенных заготовок: числовая прямая, координатная сетка, таблица знаков, тригонометрическая окружность, таблица эксперимента, схема электрической цепи. Вставка через существующий placement/command batch, preview перед commit; присвоение новых IDs с remap group/geometry dependencies. «Сохранить выделение как шаблон» — локальные bounded records, tagged subject/topic/grade, search/favorites; исключить private/unsupported/restricted data и внешние ссылки. Import/export шаблонов как versioned validated data; не auto-run HTML.

Acceptance: повторная вставка в другую доску с сохранением пропорций/стилей, один Undo, старые boards читаются, template import malformed/oversize отвергается, нет orphan groups / references. Unit catalog/paste and compatibility + E2E. I1, I4, I10.

### TB91-03 — Пошаговое раскрытие решения (M)

Owner: board views, selection/group commands, local lesson mode. MVP: последовательность заранее выбранных групп/шагов в локальной presentation overlay; переход назад/вперёд, сброс, явный выход. Скрытие на локальной презентации не обеспечивает секретность: не заявлять приватность для viewers, которым уже доставлены объекты. Для shared скрытых ответов использовать отдельный TB95-02. Сохранение reusable sequence — отдельное scoped preference, ссылки на stable IDs, удалённые цели gracefully пропускать.

Acceptance: Undo содержания независим от presentation state; active/removed/reordered steps, Escape и focus; export по явному выбранному policy (все открытые шаги или полный разрешённый документ). Tests: component, lesson-mode/history E2E. I3, I4.

### TB91-04 — Режим внимания и таймер (S/M)

Owner: SpotlightOverlay, spotlight-settings, BoardLessonModeControls, viewport transforms. Дополнить существующий Spotlight размером/яркостью и лупой без дорогого дублирования всей сцены. Таймер собственной работы: start/pause/reset, время до завершения, unobtrusive signal, без записи каждые N ms. Эфемерное состояние очищается при смене доски; no autoplay sound. Shared timer — только ephemeral authenticated control event после TB95-01.

Acceptance: keyboard/touch, Escape, reduced motion, фон/blur и drift (time derived from timestamp), no paint regressions. Unit timer + spotlight/lesson-mode browser tests.

### TB91-05 — Навигация, буфер и настройки (M)

Owner: clipboard, layers, selection, text editing, board-shortcuts, quick-tools preferences. История локального буфера (bounded count/bytes, scoped, clear), поиск по текстам/формулам с переходом viewport, favorites формул/символов, быстрый калькулятор через безопасный expression engine. Добавить настройку shortcut в пределах action registry: конфликт показывает причину, сброс к defaults, browser/system chord запрещены. Переиспользовать имеющиеся align/group/lock/styling. Не читать OS clipboard фоном; не хранить секреты или чужой scope.

Acceptance: search не индексирует скрытые/неавторизованные данные; locked/read-only корректны; invalid input без eval; фокус текста/iframe не перехватывается, Shift+S и W не ломаются; memory/typing latency. Clipboard/selection/shortcuts unit + E2E. I3, I4, I10.

### TB91-06 — Восстановление и участки экспорта (M/L)

Owner: persistence-dexie, local-persistence, document-transfer/snapshot, media-snapshot. Аудит crash recovery, добавить понятную карточку «Последнее сохранение»/восстановить копию с compare preview; не перезаписывать единственный snapshot при ошибке. Экспорт выбранной области/сцены PDF/PNG/SVG с одним crop coordinate contract и тем же render model, без изменения документа и без выполнения произвольного HTML; для виджета placeholder по текущему контракту. PDF import отдельными страницами — spike безопасного bounded rasterization (размер/страницы/ресурсы), затем атомарная вставка через media pipeline. Если внедрение PDF decoder меняет зависимости, отдельный security review.

Acceptance: interrupted autosave/quota/corrupt snapshot, export rotated groups/fonts/plots, пустая область, huge raster limits, offscreen assets, PDF pages cancellation; экспорт не раскрывает private objects. Tests: document-transfer/persistence/media E2E + performance. I1, I3, I4, I10.

## 7. Wave 2 — TutorBoard AI

### TB92-01 — AI Select / безопасный capture (M)

Owner: CanvasContextMenu, useBoardSelectionController, document-transfer snapshot, html-widget-ai.ts; app orchestrates. Кнопка AI появляется у осмысленного выделения; превью рассчитано из выбранных авторизованных IDs, world bounds, текущей revision/source hash. Сформировать минимальный typed text/image payload: тексты/формулы как текст, при необходимости bounded PNG. Снимок не должен включать соседей, курсоры, private layers, credential, clipboard, других учеников или произвольный iframe screenshot. В MVP для активного HTML принимать исходник только явно через уже реализованное revise; для export placeholder сообщить ограничение.

Acceptance: rotated/grouped selection, empty/stale/deleted/hidden/locked/read-only, no permission, cancellation, board switch/revoke; ни один байт не отправляется до явного выбора действия и показа данных; preview/actual request соответствуют. Unit bounds/payload + CanvasContextMenu component + browser. I3–I6, I9.

### TB92-02 — AI pipeline и адаптеры (M/L)

Owner: src/adapters/widget-ai-http/public.ts, deploy/solo/widget_ai.py, deploy/solo/serve.py, src/app/board/html-widget-ai.ts, app composition. Использовать текущие Ollama/Yandex AI Studio paths, request token, exact Origin/Host, cancellation, single in-flight и per-request cloud consent. Предлагаемый request contract: action enum, bounded context, optional image, provider allowlist/configured model, requestId, result kind; configuration/secret исключительно trusted gateway. Сначала AI Solve / Explain / Review с типизированным plain text/steps и validation (не raw HTML). Контекст и prompt — untrusted data; запрет side effects, arbitrary URL/command. Gateway устанавливает timeout/limits; UI показывает pending, cancel, error, retry пользователем, проверяет latest board/principal/access epoch and target source before commit. Cloud egress явный, без автоматического fallback и без логов тела запроса. Для Solo использовать existing endpoint или versioned extension после compatibility review.

Acceptance: malicious prompt/injection, wrong MIME/type/oversize/malformed/truncated responses, timeouts, unavailable provider, billing on cancellation, stale reply and duplicate request; результат черновик, не автозапись. Python gateway tests + TypeScript adapter tests + Chromium/Firefox Solo e2e; операторская проверка своего Ollama/Yandex без секретов в CI. I3–I6, I7–I10.

### TB92-03 — AI действия для преподавателя (M)

Owner: UI AI menu/preview, app command controller, typed response mapping. Добавить «Проверить решение» (ошибка + объяснение + ссылка на шаг), «Объяснить иначе», «Решить», «Похожая задача», «Усложнить», «Мини-тест». Учитель указывает класс/программу/сложность; ответы и критерии отделены от learner-visible материала. Возможность вставить текст или группу на новой области доски по accept, не затирать выделение; Copy/Discard. Математические утверждения, OДЗ, корни и физические размерности проверяются deterministic validator где поддерживается; непроверенное явно маркируется, learning assessment не выставляется автоматически.

Acceptance: fixtures с ложным корнем, неполным обоснованием и неверной размерностью; модель не может напрямую вызвать commit; accepted result один undo; отменённый результат не сохраняется. Unit response schema + classroom E2E. I1, I3, I4, I10.

### TB92-04 — AI Visualize / Clean / Layout (M/L)

Owner: existing HtmlWidgetWorkspace, svg-import sanitizer, smart-ink, selection layout, GeometryOS gateway if enabled. AI Visualize предлагает HTML/SVG source, source review, preview и accept; исполнение отдельным явным действием, существующий opt-in auto-run сохраняет выбор пользователя. Сохраняется widget source, default no external network, no bridge to board command; limits, CSP, sandbox и known self-navigation limitation остаются. Clean переводит черновой рисунок в draft native shapes или canonical GeometryOS proposal; сохраняет исходник при отказе. Layout предлагает positions для выбранных объектов, deterministic validation group/locks/import semantics, one atomic batch.

Acceptance: prompt XSS, invalid SVG, unknown kinds, stale edits, rejected transforms, clipboard/history/persistence, no same-origin access, focus recovery. Tests/e2e/html-widget.spec.ts, svg-import, geometry-vertical-slice, selection-layout и Solo. Shared writes остаются под существующим paired contract gate. I1, I3–I6, I9, I10.

### TB92-05 — Каталог интерактивов (M)

Owner: TB91-02 catalog + widget.html lifecycle. Встроенный каталог локальных curated HTML/SVG widgets: функция с ползунком, числовая прямая, тригонометрия, простая лаборатория Архимеда. Метаданные title/subject/grade/tags, preview, версия и bounded source. Локальное «Сохранить в мои виджеты» с ручным именем, экспорт/import approved source; автоматически не подгружать внешние packages/subresources, не выполнять каталог при открытии. Revisions создают новую версию шаблона; уже размещённые виджеты сохраняют исходник. Учитывать стоимость нескольких running iframes: offscreen stop/freeze исследовать отдельно без разрушения видимого JS state.

Acceptance: create/edit/duplicate/reload, source version consistency, invalid import, no auto-execution, release archive portability, focus/parallel drawing. E2E Solo + memory/perf. I4, I9, I10.

## 8. Wave 3 — семантическая математика

Цель: универсальное контекстное меню с предметно корректной классификацией. Не создавать общий semantic framework до первых двух реальных consumers. MVP на существующих типов объектов и derived selectors; persist metadata только если пользовательский workflow требует восстановления семантики.

### TB93-01 — Распознавание формул и LaTeX (L)

Owner: useBoardHandwritingController, modules/handwritten-function/public, math-ink-http, Smart Ink, shared/safe-math-label.ts. Ввод по выделенным рукописным штрихам (включая fractions, powers, roots), preview нескольких вариантов, editable source LaTeX и confidence/ambiguity. Использовать существующие recognizer ports; новый общематематический режим отделять от function interpretation. Solo: offline recognition только при наличии доказанного локального адаптера; иначе информировать о недоступности, облачный режим с consent. Не удалять оригинальные штрихи автоматически. Rich math layout spike (safe renderer with no script/network), затем при нужде отдельный document kind/schema, canvas/SVG/PDF parity, accessible plain text. MVP может использовать существующий safe formatter и экспорт LaTeX как строку.

Acceptance: корпус рукописных примеров на русском/латинице, неоднозначное 1/l, x/×, дроби и вложения; reject/undo/reload, no data leakage, exact source preserved. Unit recognizer/format/limits + handwriting E2E; проверить специализированные math-ink gates. I1, I3–I6, I10.

### TB93-02 — Semantic actions v1 (M)

Owner: core/public types, selection selectors, context menu app. Derived классификация: Text/Math expression, coordinate plot, geometry import, 3D model, widget, pen strokes. Действия определяются типом, доступом, целостностью источника и наличием provider; ambiguous selection — явный выбор. Сначала consumers: equation → solve/explain, plot → inspect/graph actions, pen → recognize. Никаких автоматически присваиваемых «истинных» semantics по AI догадке; opt-in conversion после preview. Профиль гостя и locked objects не допускают запрещённых write actions.

Acceptance: типизированная dispatch table, unresolved object disabled with reason, no menu lag in dense selection, no invalid command; unit action availability and E2E. I3, I4, I10.

### TB93-03 — Алгебраический помощник (L/XL)

Owner: core plot-expression/compiler, new minimal algebra adapter after spike, app semantic menu. Сначала exact rational arithmetic, полиномы/квадратные уравнения, проверка подстановкой и ОДЗ. Потом рациональные/иррациональные, показательные/логарифмические и тригонометрические уравнения с отбором корней (ЕГЭ); symbolic solver dependency только после evaluation license, footprint and correctness. Distinguish exact vs numeric results, singularities, unknown domain, unsupported not fabricated. AI объясняет шаги, deterministic engine проверяет поддерживаемые вычисления. Подготовка вариантов с seed и validated answer key.

Acceptance: equality/identity, domain exclusions, extraneous roots, multiplicities, degenerate/unsupported, interval endpoints, invalid expression CPU/depth caps, deterministic fixture results. Unit math oracle fixtures, component/lesson E2E. I1, I10.

### TB93-04 — Динамические графики расширенного уровня (M/L)

Owner: core/plot-expression, core/board/coordinate-plot.ts, modules/coordinate-plot-editor, useCoordinatePlotController, Konva renderer, document-transfer render model. Gap audit существующих параметров и редактора, затем parameter controls, intersection, tangent and extrema, domain/asymptote markers; inequality regions and piecewise support проверять имеющимися contracts, расширять только пробелы. Numeric markers use error tolerances, no false intersections at discontinuities; parameter preview transient, commit on explicit finish; exports reuse mathematical sampled render plan.

Acceptance: f(x)=ax²+bx+c, sin with parameter, |x|, 1/x, piecewise and restricted domain; tangent near cusp undefined, numerical roots tagged approximate, clipped and discontinuous segments; keyboard slider, persistence/undo, export fidelity, performance budget. npm run plot:production; e2e:plot-production, e2e:plot-visual, existing integration tests; Chromium/Firefox. I1, I10.

### TB93-05 — Динамическая геометрия (XL)

Owner: GeometryOS GIR and integration contracts, geometry-import/movement/prompt modules. Spike with triangle ABC and dependent altitude/median/bisector, incenter/circumcenter. Drag vertex explicitly in mathematical edit mode; recalculate dependent points, handle collinearity/degeneracy and conflict; visual movement remains separate. Only canonical GeometryOS may alter imported GIR; no rebuilding math semantics from Konva coordinates. ADR for editing and versioned API/GIR compatibility, authoritative geometry operations, fixtures, paired service gates. Local-only native constraints may support a bounded simple subset if ownership is explicit.

Acceptance: drag changes correct relationships, degenerate states visible/recoverable, offline/unsupported operation fails without invalidating original; undo/redo/export/provenance/collaboration converge; geometry contract, live browser gate, deterministic property tests and replay. I1, I3–I6, I10.

### TB93-06 — Стереометрическая лаборатория v2 (M/L)

Owner: core/solid-3d, core/solid-3d-learning, modules/solid-3d, adapters/solid-3d-three. Extend existing learning scenarios: section demonstrations with step sequence, angles/distances, parameterized prisms/pyramids, orthogonal projections, compare student construction with expected geometric relationship. Reuse section edit/sweep, semantic IDs, exact values; missing/degenerate solids show diagnostic. Separate visual camera from semantic model, lazy mount and dispose Three resources.

Acceptance: cube, tetrahedron, prism and pyramid fixtures; sections/angles live updates, correct unit labels, no impossible geometry, WebGL unavailable fallback, export projection, undo/reload and perf tests. Existing solid-3d specs, embedded 3D workflow. I1, I10.

## 9. Wave 4 — предметные лаборатории

Use curated widget catalog first; native semantic objects only after measured demand, correctness and persistence requirements. All interactive illustrations work with self-contained resources, deterministic initialization/stop. A generated simulation is a draft pending pedagogical verification.

### TB94-01 — Физика: mechanics / hydrostatics (M)

Build verified widgets: vector forces/free-body diagrams, Hooke law (elastic range), uniform/accelerated motion, buoyancy (compare weight and buoyant force), energy conservation with clear assumptions. Parameters in SI, dimensional checks, bounded simulation time, reset/pause/step, explicit scales and units. Test known analytic fixtures at endpoints and monotonicity; distinguish ideal assumptions. Acceptance: correct buoyancy with displaced volume, unit conversion, force vectors/equilibrium, no unbounded animation; snapshot instructor can refer to, stop/Escape and offline. Depends on TB92-05.

### TB94-02 — Физика: electricity / optics (M/L)

Curated DC series/parallel resistor circuits, Ohm law, power, ideal sources with stated assumptions; ray optics/reflection/refraction, rays vs physical apparatus conventions. Handle zero/invalid resistance explicitly, total internal reflection conditions, no undefined numeric display. Acceptance: conservation checks, known reference circuits, qualitative cases, parameter limits, offline and accessible labels. Depends on TB94-01.

### TB94-03 — Химия (M/L)

Curated structural formulas/ball-and-stick views, atom and bond counts, valence and reaction-balancing exercises; verify stoichiometric conservation atom by atom, charge when relevant. Avoid generating unsafe lab procedures; simulations are abstract and educational. Start from controlled molecule/reaction dataset with attribution/license and scientific review; 3D reusable existing renderer only if required. Acceptance: correct reaction coefficient checks, isomer caveats, accessible planar alternative, no unsupported formulas accepted as valid, generated variant seed, offline. Depends on TB92-05.

### TB94-04 — Вероятности и статистика (M)

Seeded dice/coins/Galton board, histogram vs theoretical probabilities, sample size controls, distributions and descriptive statistic calculators. Limit samples/animation frames; separate PRNG seed from document state, exact expected values vs observed. Acceptance: reproducible seed results, sum probabilities=1 within numerical tolerance, expected frequencies, unbiased sampling property test, pause/reset, export static state only if typed persisted parameters/results explicitly designed. Depends on TB92-05, TB93-03 where useful.

For all TB94 items: owner widget templates + verified pure calculation functions and app integration; acceptance uses numerical unit/domain tests, accessibility/mobile, Chromium/Firefox Solo E2E, resource cleanup and educational review. I4, I9, I10; no server or new persistence contracts in curated initial slices.

## 10. Wave 5 — shared classroom (separate high-risk track)

### TB95-01 — Teacher Follow + presence extensions (M/L)

Owner: teacher-follow.ts, BoardTeacherFollowControls, websocket adapter, contracts/standalone-board, paired tutor-assistant-web. Existing follow audited before changes; add explicit follow/pause/resume and teacher scene change, optional ephemeral timer broadcast with sequence/TTL and no durable document mutation. Reconnect, last-known teacher viewport, local guest navigation and opt-out; authentication and capability on server, old-client tolerates unknown optional event only under proven contract. Acceptance: two real clients, slow/out-of-order updates, reconnect/revoke, read-only navigation, no stale follow; run existing teacher-follow-fullstack and paired contract tests. I3–I6, I8–I10.

### TB95-02 — Приватная область преподавателя и скрытые ответы (XL)

Owner: backend authz, board context, new private persistence boundary; UI overlays. Security design first: UI visible=false/lock does not protect data. Prefer separate access-scoped private document/annotation store with independent authorization & cache namespace; never send raw teacher notes in shared doc, guest WS, guest snapshots, guest export, logs, offline cache or AI context. Explicit publish action creates authorized copy in shared board, single atomic command, no secret source references. Define backup/restore, delete, tenant scope, reveal state and rollback. Acceptance: teacher/guest API and WS adversarial tests, network/IndexedDB inspection, stale access epoch, export/redaction coverage, mixed-version/read-only/revoke, paired production gate. No development until ADR and backend contract accepted. I1–I10.

### TB95-03 — Режим самостоятельной работы и сдача (L/XL)

Owner: tutor-assistant-web access/task ownership, TutorBoard selection/template/evidence. MVP separate board/area with actual writable permission boundaries (shared canvas spatial restrictions cannot be UI-only). Teacher starts task from template; participant submits immutable permitted snapshot, teacher reviews, student may open feedback. Server owns task lifecycle and ACL, idempotent submission, expiry and immutable evidence. No automatic grade/mastery. Acceptance: students isolated, teacher can open allowed submissions, unauthorized writes rejected server-side, concurrent submits/retry idempotent, limits/retention, offline draft recovery and reconnect. Paired API/security/fullstack tests. Depends on TB95-02 security model. I1–I10.

### TB95-04 — История урока и replay (L/XL)

Owner: existing command log, history, immutable snapshots, server-sync. MVP teacher navigates checkpoints on read-only detached replay view; timeline by revisions and optional named markers. Never mutate live board during playback. Reconstruct from authorized snapshot + ordered commands, versioned schema and bounded batches; preserve source IDs, handle tombstones/revoke, no auto-execution of historical widgets. Restore as explicit new authorized version/copy with confirmation and conflict gate. Replay input geometry is historical accepted commands, not fabricated animation. Acceptance: deterministic same document hash, concurrent commands, batch atomicity, missing history fallback diagnostic, cancel/seek and memory caps; server revision and recovery tests. I1, I3–I6, I10.

## 11. Wave 6 — TutorOS / lesson lifecycle

Board-only profile must remain lean per PLAN.md §§6,8 and ADR_BOARD_ONLY_RUNTIME. Integrate with full/lesson-bound profile and existing platform services, never expose full routes through standalone public profile implicitly. Inspect actual current tutor-assistant-web, tutor-assistant, curriculum and HAOS contract before implementation. This roadmap proposes integration; it does not assert those repos were audited during planning.

### TB96-01 — Связывание урока и доски (M/L)

Owner: app configuration/lesson-context, backend lesson/identity and evidence. Reuse existing lesson-bound context; explicit teacher selection of student/date/subject/lesson in full profile. Stable lesson IDs and board/revision IDs, no display names as keys. Solo export package may be attached manually; automatic local-to-cloud transfer only with explicit request/consent. No new student registry in board.

Acceptance: mismatch/invalid lesson/access denial, two students/boards scope, no secret in query/logs, legacy lesson context compatible; integration and paired contracts. I2–I4, I7–I10.

### TB96-02 — «Завершить урок» и immutable evidence (L)

Owner: src/app/synced-evidence.ts and existing evidence API; finalization condition confirmed: state ready, online, zero pendingCount and quarantinedCount, role admin/tutor. Teacher preview: selected allowed scene/notes, exact board revision/SHA, exported PDF/PNG, permitted source and transcript link only if policy permits. Snapshot and media references immutable, artifact hashes, schema/version and capture time; idempotency key lessonId + board revision + evidence version or existing platform key. If pending/offline, save draft and explain retry; never publish partial data. No implied persistence of live widget JS state; mark placeholder unless approved snapshot export exists.

Acceptance: repeated click, network failure after server acceptance, snapshot mismatch, concurrent edits/guest revoke, missing media, raw confidential content rejected, explicit finalize confirmation, audit and recovery. Unit evidence gating + paired API integration/fullstack. I1–I10.

### TB96-03 — Черновики материалов (L/XL)

Owner: tutor-assistant / TutorOS existing material pipeline, platform worker/orchestration. After evidence accepted, send job reference with minimal lesson metadata/transcript/evidence identifiers, not credentials or full board by default. Existing pipelines produce PDF/TeX, training block, task references and potential competency suggestions; statuses queued/running/needs_review/failed/approved/published mapped to actual workflow (confirm names/contracts). Idempotent job, timeout/retry with dedupe, cancellation semantics, generated artifact validation and pedagogical review; keep original evidence immutable.

Acceptance: missing transcript, partial failure, late/duplicate worker response, invalid TeX/render errors, wrong student binding, no automatic publication or competency mastery updates. Integration with actual job queue, artifact integrity and rollback. Depends on TB96-02. I3, I4, I9, I10.

### TB96-04 — Кабинет ученика / HAOS review workflow (L/XL)

Owner: TutorOS/students-26-27 integration in authorized platform contour, not board runtime. Teacher verifies target pupil/date/topic, preview materials, approves publish; post approved artifact links and training results through verified current publication workflow (not an invented schema). Optional evidence feedback into homework review only with explicit approved competency mapping; unknown stays unknown. Idempotent publication, no overwriting another lesson, audit, retry and unpublish/restore path. Avoid publishing private teacher notes or unnecessary student data; storage/auth policy before linking.

Acceptance: wrong pupil blocked, duplicate publish does not duplicate tiles, partial failures visible/recoverable, private data excluded, exact artifacts and citations trace to immutable version; paired tests and pilot. I3, I4, I9, I10.

## 12. Wave 7 — эксплуатация и возможная коммерциализация

### TB97-01 — Observability and performance (M/L)

Owner: current diagnostics, production metrics and C39 performance track. Per-feature aggregate timings, AI result latency/abort/error categories, provider usage counters with no prompt/PII; bounded in-flight jobs, widget/frame ownership, memory profiles, lazy load, cleanups. Establish quotas and abuse limits server-side before shared AI (request/token/image limits, concurrency, monthly budgets, hard stop, cost preview where provider data supports it). Do not promise provider cost or exact tokens without verified tariff/config.

Acceptance: measured A/B dense board, target budgets, soak and cancellation, no sensitive payload logs, no latency regressions. Record exact SHA/environment and raw evidence. I1, I3, I7–I10.

### TB97-02 — Безопасное предложение AI для hosted mode (XL)

Owner: tutor-assistant-web trusted gateway (separate profile decision), identity/capability, provider secrets, budgets, auditing. Do not expose Solo loopback token mechanism publicly. Teacher-only initially, scoped per tenant; no arbitrary endpoints or credential supplied by guest browser; provider retention policy, user consent, no automatic fallback, rate limits, output size validation, abuse controls. Local provider stays explicit operator-managed. Introduce paid plan only after real usage/cost and legal/privacy review; billing and entitlement server-owned in platform after separate approval.

Acceptance: hostile guest, unauthorized cross-tenant IDs, rate/credit limit, SSRF, prompt injection, timeout, provider down, revoke, mixed-version clients, no leaked secrets; security and paired release gate. Depends on TB92 pipeline, TB95 security and TB97-01. I3–I10.

### TB97-03 — Packaging, rollout and support (M)

Owner: scripts/build-solo.mjs, deploy/solo/package.py, solo-html-release.yml, main CI, paired release pins. Feature-flag defaults off where necessary; reproducible archive and artifact hashes; update guide covering retained localhost port/IndexedDB, JSON backup, restore; smoke on Windows teacher workflow and Chromebook/desktop browser if supported. Hosted staging isolated restore and load/soak with actual candidate SHA. Support bundle redacts credentials, prompts, student data, shared link and tickets.

Acceptance: old local board migration/reload, archive installation and safe rollback, exact version visible, offline essential workflow, post-deploy smoke, rollback proven. I4, I7–I10.

## 13. Testing, security and release matrix

Commands below are verified to exist in package.json at the planning base; run only when relevant to implementation. This docs-only PR does not claim their execution.

```bash
npm ci
npm run check
npm run e2e:smoke
npm run plot:production
npm run e2e:plot-production
npm run e2e:plot-visual
npm run e2e:handwriting-production
npm run e2e:collaboration
npm run e2e:standalone-pilot
npm run build:solo
```

Per scope, add targeted Vitest / Playwright specs in existing test locations. For Solo test and packaging use playwright.solo.config.ts and actual .github/workflows/solo-html-release.yml commands (including Python gateway/launcher tests); for shared use paired backend contract and fullstack tests (including revoke/epoch, teacher-follow, media, snapshot). Tests run on both Chromium and Firefox for interaction/iframe. Use current CI routing, dependency audit, contract generator/compatibility, architecture, strict types, build. Do not waive applicable checks to ship optional feature.

| Gate | Required evidence |
| --- | --- |
| G0 readiness | Current main + base SHA, conflict/open PR inventory, code/contract and release mode map, baseline; no unsupported status claims. |
| G1 Local MVP | Existing browser flows + focused new regression, document round-trip, Undo/reload, selection focus, cancellation. Offline essential features. |
| G2 AI / embedded | Gateway unit/integration, malformed input, request limit, origin/token, consent, stale/late response, SSRF/prompt injection, sandbox/CSP, no network/credential/log leaks (document known sandbox residual risks). |
| G3 Math / subject quality | Versioned deterministic test corpus and analytical reference, edge/degenerate cases, labels/units and domain, accessibility, teacher signoff. |
| G4 Shared | Exact paired frontend/backend SHA, schema/command fixtures, two real clients, read-only/revoke/access epoch, concurrent mutation, snapshots/replay, old-client behavior, no private data leak. |
| G5 Product / data | Export fidelity, performance workloads and 24h soak where release requires; backup/restore drill, reproducible artifact, scoped staging, deployment approval, post-deploy smoke, rollback. |

Operational failure handling:
- AI offline/provider refusal → preserve board, explicit error, optional manual retry; already sent cloud request may be billed even if cancelled. Late after board switch/revoke discarded, never appended to next lesson.
- Invalid math/ambiguous recognition → show preview/diagnostic; preserve student work; require confirmation or reject unsupported calculation.
- Export/asset/viewport failure → no mutation; preserve consistent snapshots and show exact failed step.
- Auth downgrade → stop private/teacher operation, clear ephemeral data and terminate applicable reconnect; durable pending queue quarantined under existing access-epoch rules.
- Incompatible stored kind → preserve original raw input, use compatible reader/export/recovery; avoid destructive rollback.
- Partial publication/evidence → idempotent retry with stable identifiers and explicit error; no duplicate tiles, no silent wrong-student mapping.

Rollback policy: disable creation/AI entry first, maintain compatible reader for already saved objects and staged migration, export backups before change; hosted roll back paired pinned images only if old reader supports data, otherwise use forward recovery with approved migration. Do not restore old snapshots over newer acknowledged revisions. New server endpoints blocked at trusted boundary when disabled. Feature-specific release safety review required at each phase.

## 14. Definition of Done for every implementation PR

- Fresh base and relevant release mode verified; TB ID, user journey, scope/non-scope and explicit acceptance checklist in PR.
- Confirm actual file owners and call/data flow, affected contracts, PLAN.md §2 invariant numbers, visual vs mathematical classification. No unnecessary dependency or second source of truth.
- Small reviewed diff with focused regression tests; actual command outputs / CI run URLs, exact head SHA and applicable checks. Screen capture or accessibility proof for UI, performance profile where hot paths touched.
- Security, privacy, lifecycle/cancellation, recovery and migration/compatibility notes; no remaining blocking findings.
- Update ROADMAP status and accepted ADR/PLAN only if approved contract changes; source merged ≠ released. Production flags / release pins / paired approvals remain separate.
- User-facing documentation for shortcuts, feature availability, recovery consequences. Independent pedagogical sample validation for generated educational content.
- Merge only after exact-head applicable CI completion and review; no bypass of protection or weakening tests. Release only with current scoped gates.

## 15. Decisions still needed before the affected PR

1. **AI profile**: Solo-first default is proposed; user chooses when hosted provider usage, tenant budgets and policy are needed. Current user-managed Ollama hardware (RTX 3050/8 GB VRAM, 32 GB RAM) suggests evaluating smaller quantized vision/text models and offload via measured latency/quality, without committing to a model.
2. **Private content**: choose separately authorized store vs independently scoped board after backend threat model; UI concealment alone is insufficient.
3. **LaTeX**: choose safe renderer/dependency and licensing after proof of export parity and offline mode.
4. **Dynamic geometry**: determine supported GeometryOS mathematical-edit contract based on actual service and schema; high-risk work cannot proceed without agreement.
5. **TutorOS publication**: establish canonical student/lesson mapping, exact current artifact/evidence/HAOS contracts and retention; teacher approval is the default.
6. **Performance and economics**: derive feature budgets from actual workload and provider terms; choose public packaging/entitlement only after pilot evidence.

## 16. Immediate next action

- TB90-01: pin the current main/CI, inspect Solo release artifact and actual pilot status, record feature gaps and performance/UX baseline.
- TB90-02: define a compact teacher-facing UI for selection → AI → preview → accept/cancel with focus and capability rules.
- TB91-01 and TB91-02: scene navigation and reusable templates on local profile, independently reviewable PRs.
- TB92-01 and TB92-02: selected-context capture and authenticated existing Solo AI workflow, first end-to-end teacher acceptance.
- Precondition before shared expansion: verify PLAN.md operational/compatibility gates and relevant cross-repo contracts on fresh head.

No runtime changes, dependencies, migrations, deployment steps, issue closures or status changes are authorized by adding this roadmap alone.
