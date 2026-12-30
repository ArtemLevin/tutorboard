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
  sends source once. The only accepted child message is the focused frame's
  request to relinquish its own keyboard focus (see follow-up below); child
  keyboard events and board commands are never forwarded. Only trusted, offline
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

### Solo follow-up — 27 December 2026

Physical W (Web) creates a widget through the same command as the media menu.
The shortcut uses the common resolver, requires write capability, and ignores
editing targets, system modifiers, repeats and blocking dialogs. The shortcut
is discoverable in the menu and keyboard help.

The workspace now stays mounted across tools. Each explicitly started widget
owns an independent runtime session, and the canvas-wide overlay itself is
pointer-transparent; only the iframe and its stop control receive interaction.
A new placement can temporarily overlap the running frames without destroying
their browsing contexts. The actual Konva preview camera is published to a
local observable store for HTML overlays without rerendering the whole board
on each gesture. Stop/delete/hide/source replacement removes only the affected
session. Undo, import and reload never auto-execute saved code. The running
frame is an opaque overlay, so stop it before transforming the frame itself;
drawing elsewhere remains available. Dedicated E2E covers W and editor focus,
parallel drawing, multiple running frames, live pan and undo/redo.

### Solo review — keyboard focus (27 December 2026)

A focused sandbox iframe owns the browser keyboard events; the parent's
window key listeners cannot receive them. The previous regression test
explicitly refocused the stage, masking the failure after widget interaction.
The default pointer-first HTML mode now requests a host focus handoff on a
trusted primary pointer release except when a text-like control retains input.
The host accepts only the focus-release message from the currently focused
opaque-origin registered iframe. It does not interpret key codes or invoke
board commands from messages. Native keyboard events on the host continue
through the existing board shortcut router. An explicit per-widget keyboard
mode retains widget keyboard interaction, and Escape releases it. Native
pointer interaction outside a focused frame restores board focus as a
fallback, including after self-navigation or an uncooperative HTML page.
No sandbox permission, CSP, persistent format, or shared server change.

A tool shortcut or non-selection tool activation cancels pending HTML
placement. Canvas blur also clears the Space-pan state, which otherwise
could stay pressed if keyup was delivered in the iframe. Real-browser
regression coverage verifies post-click hotkeys, stroke styles, cancellation,
undo, text/slider input, explicit keyboard mode, focus recovery, Space
release and rejection of forged shortcut messages.

Firefox may transfer keyboard focus without emitting a host blur, and may
complete native range-control focus asynchronously. Both temporary keyboard
tool trackers observe the actual focused iframe only while a key is held;
focus handoff explicitly blurs the focused frame and rechecks once at the
next paint if its native control still owns focus. No keyboard events cross
the sandbox boundary.

### HTML/SVG input — 28 December 2026

One W shortcut and the existing widget editor accept pasted source and local
.html, .htm and .svg files. Detect the SVG root lexically, without creating an
untrusted DOM in the board's origin. File reads are bounded before allocation,
decoded as UTF-8 or BOM-marked UTF-16, and checked against the existing
100,000 UTF-16-unit limit without truncation; an invalid file leaves the
current draft intact. Stale reads cannot replace newer edits.

Store the exact decoded source in the existing widget.html field. No schema,
command, synchronization or migration change. The runner receives a root
offset and embeds standalone SVG in its sandbox; XML declarations, DTDs and
custom entities are not evaluated. All existing CSP and sandbox permissions
remain unchanged. HTML documents containing SVG keep their normal layout.
The runtime fits a standalone root with a preserved valid viewBox, numeric
intrinsic dimensions or measured bounds and xMidYMid meet; these changes
never modify the saved source. Unsupported/unmeasurable geometry falls back
to a 300 × 150 viewBox. Source with external resources remains unsupported.
Only one standalone SVG root is auto-fitted. Static exports remain placeholders,
and runtime state is still disposable. Targeted coverage includes import,
format detection, validation, proportions, source round-trip, isolated script
execution, post-SVG keyboard restoration and embedded-SVG HTML compatibility.

### Solo AI generation — 28 December 2026

Scope: Solo only, new HTML/SVG widgets. Reuse W, placement, persisted
`widget.html`, command history, isolated runner and export semantics.
The AI tab submits one text prompt and/or one PNG/JPEG/WebP (3 MiB), with
an explicit Ollama or Yandex AI Studio provider and auto/HTML/SVG output.
A loopback-only gateway exposes two narrowly scoped endpoints, checks exact
Host/Origin, a per-server random request token and content type/size, and
limits generation to a single in-flight provider call. No caller-supplied
provider URL, redirects, automatic cloud fallback or browser credentials.
Cloud traffic requires explicit per-request consent; `store: false` is
requested, provider retention policies still apply. The model name and
vision capability are operator-configured; status is configuration-only.

After submit, close the modal and retain its placement in an owned pending
request. The board remains interactive. On completion add a regular widget
through the document controller without changing the current selection.
Automatic execution is opt-in. Cancellation, unmount or a board identity/
permission change discard late results; cancellation cannot guarantee an
already submitted upstream request stops or avoids billing. Provider errors,
truncation, invalid root and source length failures create no widget.
Prompt and source image remain transient; generated source alone is stored.
The runner's existing CSP and sandbox are unchanged. Generated code is
untrusted and educational correctness requires human review.

Release gates: gateway unit and loopback HTTP security/transport checks,
full frontend quality gates, Chromium/Firefox Solo lifecycle tests and
package integrity. Actual installed Ollama and Yandex credentials are
operator-side acceptance tests. Future scope: iterate on existing widgets,
request history, model discovery, streaming and multi-user auth/budgeting;
no shared deployment or schema migration in this change.

### Solo AI refinement

Allow a current, visible and unlocked user widget to be revised directly
from its running frame or selected inert placeholder. Default output format
matches the persisted source; the operator may explicitly change it.
Pass only the selected source (bounded by the existing UTF-16 limit),
new request and optional image to the chosen provider. The source is
untrusted data inside a structured revision message; cloud consent explicitly
includes source transmission. No prompt history, board upload or schema change.
Keep the previous execution session until a successful change. Compare the
current source and eligibility before applying one normal replace command;
preserve latest geometry and style without overriding a competing edit or
recreating a removed object. Manual editing of the target is disabled while
pending; cancellation, failure, stale response and identical source never
write a replacement. Execution remains opt-in, Undo brings back inert source.

### Live widget raster on board export — 30 December 2026

Supersedes the static-export placeholder-only rule for explicitly running
widgets. PDF (including Shift+S), PNG and SVG capture the current DOM/SVG/
readable canvas in its existing opaque-origin runner and composite a bounded
PNG at the widget's normal scene transform and opacity. Capture is requested
only by a board export; the pinned MIT rasterizer is bundled with the board
and executes inside the runner's existing CSP. A dedicated reply port accepts
only bounded PNG data, validates the PNG header and browser decoding, and
times out without blocking the rest of the board. No HTML, SVG source,
cross-origin DOM access, external resources, added sandbox capabilities,
persistent previews, automatic execution or document schema changes.
Stopped/unstarted widgets still export inert frames. Failed/over-limit
captures retain their frames and report the count. CSS/DOM rasterization is
best effort (e.g. unsupported CSS, scrolled content, video and WebGL without a
readable drawing buffer need not match browser compositing pixel-for-pixel).
