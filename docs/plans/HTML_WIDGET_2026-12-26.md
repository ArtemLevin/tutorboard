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

### Paired integration gate

The backend PR vendors the same board/v1 schema and pins the frontend commit
containing the real collaboration E2E scenario. `npm run e2e:collaboration`
builds with shared HTML writes enabled for this isolated test only. The scenario
covers two authenticated clients, server revision acknowledgement, explicit local
execution, unsynchronized JS state, offline source replacement, reconnect
invalidation, and reload without executing stored HTML. Production writes remain
gated until the paired release is verified.

### Private paired gates and release order

The public repository must not check out the private backend. Its existing
media, teacher/guest, and asset baseline gates now require a successful commit
status for the exact frontend SHA, published by the owner from the private
backend `TutorBoard private paired contracts` workflow. The private workflow
runs both Chromium and Firefox against the exact approved frontend contract
pin, plus the Chromium standalone and asset-baseline workloads. A manual
full workload requires a separate full proof from the same private run.
No backend source or failure trace is uploaded to the public repository.

The private workflow publishes status metadata only from trusted backend
`main` (push or manual dispatch), using a fine-grained token scoped to the
public frontend's Commit statuses permission, stored as
`TUTORBOARD_STATUS_TOKEN` in the private backend. No token is exposed to the
frontend test jobs. The public gates fail closed until this proof is present;
rerun their failed jobs after the private main run succeeds. Frontend PRs
must pair with an approved backend source pin; after merging a frontend PR,
repin the actual merged SHA before promoting the release. Preserve the existing
production feature flag until the new paired release and staging are verified.
