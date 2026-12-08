# ADR-028: Minimal board chrome

## Status

Accepted.

## Context

The board accumulated permanent navigation, action, layer, prompt, help,
coordinate and status panels. These surfaces reduced the usable canvas and made
the common teaching flow visually dense.

## Decision

The board route owns one permanent surface: a right-edge vertical tool dock. The
canvas fills the complete route. The toggle remains anchored at the lower right;
tools expand upward in a scrollable column. Primary tool options and menus
open to its left in a bounded scrollable contextual surface. Document, layer, view, recognition, lesson,
shortcut and application controls live in a settings sheet opened by the
last (bottommost) gear button.

Tool presets are versioned browser-local preferences. Every new board session
starts drawing tools at stroke width 1 (text keeps its fill-only default).
Manual changes remain effective during the session; explicitly saved pen presets
retain their chosen widths. A completed object stores
its resolved ObjectStyle in BoardDocument, so document schema 1.1, collaboration,
undo, persistence and export contracts remain unchanged. Drawing start actions
receive the resolved style explicitly, keeping the interaction reducer
deterministic and independent from browser-local preference storage.

The application shell hides product navigation only for the board route. Other
routes retain normal navigation. Server-session controls are supplied to the
board settings sheet instead of consuming permanent vertical space. Escape
closes the topmost nested overlay or contextual object surface first, then the
settings sheet on a subsequent press. Escape also cancels an active marquee,
lasso or object-move preview before it can affect document history and returns
the board to the safe pan mode. Closing nested shortcut help restores focus to
its trigger. Contextual options expose a named region so keyboard and assistive
technology users can distinguish them from the permanent toolbar.

## Consequences

- Canvas space is maximised on desktop and mobile.
- Common tools remain one click away.
- Advanced operations require an explicit settings action.
- Tool preferences remain local to one browser installation.
- Existing command and persistence boundaries stay intact.
- Visual and browser tests target the dock and settings sheet contracts across
  desktop, mobile portrait and mobile landscape profiles.
- Desktop coordinate-plot baselines are committed independently for Chromium
  and Firefox and cover functions, view statuses and bounded legends.
- Baseline updates run through the production Playwright visual configuration
  and a changed-file scope assertion before commit.
- Browser smoke runs as independent Chromium and Firefox matrix jobs, with
  per-browser evidence and time budgets.
- Hidden accessibility diagnostics retain viewport, history, persistence,
  selection and object-state evidence without consuming canvas space.
- Text placement uses one board-anchored native editor with the object's
  typography and viewport scale; the Konva text preview is suppressed during
  input. Selected standalone text exposes local formatting and inline editing.
  Inline editing hides only the local rendering of the original object and
  commits through the existing text command; cancellation or access revocation
  leaves the document unchanged. Advanced text settings, lock, deletion and
  quick transforms remain available in the contextual dock surface.

## Release contract

The release gate verifies that the board route has one permanent toolbar, that
the settings gear is its last action, and that local and synchronized
workspaces preserve drawing, selection, plotting, recognition, recovery and
evidence workflows across Chromium and Firefox.
