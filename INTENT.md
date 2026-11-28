# INTENT

## Purpose

Terminal Graph Blueprints is the contract for Terminal Graph canvases: the JSON Schema for `.terminalgraph/state.json`, example blueprints that show what a good canvas looks like, and small Bun tools that check and preview those files without the TUI.

## In scope

- `schema.json`: JSON Schema draft-07 for canvas state (`note`, `card`, `group`, `link` nodes; `connections`; `chrome`).
- `examples/`: realistic blueprints (tyeetale repo map, agent system, milestone board, repo architecture). Every example must validate.
- `src/validate.ts`: CLI and library. Runs the schema check plus the rules draft-07 can't express (unique ids, no dangling `from`/`to`).
- `src/render.ts`: box-drawing preview of a valid state file, drawn 1:1 in terminal cells.
- CI that keeps examples valid and checks that the broken fixture fails.

## Out of scope

- The interactive TUI itself (editing, panning, minimap). It lives elsewhere and only reads and writes `state.json`.
- Layout engines or auto-placement. The renderer draws coordinates as given.
- Publishing to npm or a schema registry.

## Current state (2026-11)

- Schema tightened from the examples: integer cell coordinates, positive sizes, non-empty ids, per-type `config` (card `status`/`tags`/`url`, required `from`/`to` on `link`). See README, "Schema changes".
- `bun run validate` passes on all four examples and reports eight distinct problems on `test/fixtures/broken.state.json`.
- `bun run render` draws groups, cards, notes, `connections`, and `link` nodes. Edge labels can be clipped when the gap between boxes is narrow. Assumes single-width characters.
- `bun test` covers example validity, the exact broken-fixture report, link-node rules, word wrap, and two exact render snapshots.
