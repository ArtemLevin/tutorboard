# HTML-виджеты — план внедрения

## Scope and rollout

Phase 1: a local-board vertical slice. Drag a rectangle, paste self-contained
HTML/CSS/JS, save/run it in place, exit to edit the board, select it to edit or
run again. Existing selection, resize, group, clipboard, history and storage
paths own the widget like other board objects. SVG/PNG/PDF exports show a
placeholder, never execute or embed the HTML. A running instance is disposable;
its JS state is not persisted or synchronized. Only explicit user actions run
source, including after reload/import.

Phase 2 (release blocker for production shared boards): vendor updated board/v1
schema into tutor-assistant-web, regenerate validators and test command acceptance,
snapshot persistence, reload, guest read-only and reconnect. Verify frame route
through production reverse proxy and enforce a capability/rollout gate before
enabling shared writes. Test old-client recovery and mixed-version deployments.
Phase 3: decide whether shared interactive state, external assets, full-screen,
and annotation layering are needed; these require separate trust and UX design.

## Contract and ownership

- Core: additive `widget.html` kind in the 1.6 object union, with user source,
  positive bounded rectangle and 1–100,000 character non-blank HTML. No existing
  object, envelope, or document fields are changed. Old 1.6 readers classify the
  new kind as incompatible-object and retain raw input; legacy 1.5 rejects it
  and compatibility digest projection must fail rather than lose data.
- Stored source is opaque text, never inserted into the board DOM. Existing
  add/replace/transform/cut/paste commands are used; replacement uses the complete
  original snapshot. Document is the sole durable authority; drafts and running
  state are local.
- Canvas: Konva represents the placeholder and hit/transform target; DOM frame
  maps the selected item's local rectangle + scene transforms to CSS pixels.
  Placement captures one viewport and commits only through the existing command
  controller. Cancel/invalid gesture does not change board data.
- Security: separate static runner, opaque sandbox origin (scripts only),
  no same-origin access, forms, popups, downloads or top navigation; dedicated
  restrictive CSP limits fetch, subresources, nested frames and workers. Parent
  sends source once and never interprets child messages. Only trusted, offline
  HTML is supported; sandboxing is not a CPU/memory quota or a total network
  isolation mechanism (self-navigation is possible). Do not paste secrets.
- Local writes by default until Phase 2. Shared writes require explicit `VITE_FEATURE_SHARED_HTML_WIDGETS=true` after server verification (flag does not grant authorization). Rollback: stop creating new objects; preserve
  existing boards, export JSON for recovery, and keep compatible reader before
  restoring older builds. Do not silently drop widget data.

## Verification

Typecheck, architecture, generated contract consistency, regression tests for
serialization/validation, geometry and commands, and real-browser end-to-end
placement, execution, isolation, edit, reload/explicit rerun and cancellation.
Production release requires paired server/browser validation.

## Solo release — approved 26 December 2026

Ship Phase 1 separately on `release/html-widget-solo-20261226`, derived from
the local-widget implementation before the paired integration commits. The
existing public and private shared-board PRs remain independent and gated;
this branch must never be used to replace the production shared-board image.

`npm run build:solo` explicitly disables server sync, shared HTML writes,
remote formula recognition, remote GeometryOS and server-managed media.
Full local profile, IndexedDB, local media, history and interactive widgets
are retained. The Python static launcher publishes only the built files on
127.0.0.1:4178 with distinct board/runner CSP and rejects foreign Host headers,
directory listings, traversal, and server API routes. The dedicated workflow
enforces the complete frontend quality gates, dependency audit, launcher
tests and real browser tests in Chromium and Firefox before packaging.
Keep the URL/port and browser profile fixed for durable local storage; export
JSON to move boards between origins. Shared release gates stay unchanged.
