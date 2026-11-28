# NEXT

1. **Add a schema `version` field and a migration note.** Add an optional top-level `version` (integer, starting at `1`) so the TUI can tell pre-2026-11 canvases (fractional coordinates, no link config) from current ones.
   - Verify: add `"version": 1` to one example; `bun run validate` passes. A `"version": "1"` sample fails with `version: must be integer`.
2. **Run the validator against real TUI output.** Point `bun run validate` at a `.terminalgraph/state.json` the TUI actually wrote, and relax or tighten the schema where it disagrees (most likely `x`/`y` integers and the card `status` enum).
   - Verify: `bun run validate ~/some-project/.terminalgraph/state.json` exits 0, or the PR explains every rule it changes.
3. **Place labels where they fit.** Today a label goes beside the elbow's middle segment and is clipped by boxes in narrow gutters (see `milestone-board`, where the labels were dropped). Try each segment in turn and use the first free run of cells.
   - Verify: give `milestone-board` connections their labels back (`reuses`, `then`). `bun run render examples/milestone-board.state.json` shows both labels unclipped; add a render snapshot test.
4. **Support wide characters in the renderer.** Measure display width (CJK and emoji are 2 cells) in `clip`, `wrap`, and `Canvas.text`.
   - Verify: a test node titled `計画 🚀` renders with its right border in the same column as a node with an ASCII title of equal display width.
5. **Keep `examples/tyeetale-repos.state.json` current.** Regenerate the card list from the workspace folders when repos are added or renamed. The edges (`voice R&D?`, `tracks?`) are guesses and are labelled as such.
   - Verify: the card count matches the number of repos; `bun run validate` passes.

## Open questions for owner

- **`link` nodes vs `connections`.** Both describe edges. A `link` node also needs `x/y/width/height`, which mean nothing for an edge, and the renderer ignores them. Should `link` nodes be deprecated in favour of `connections`, or do they carry something the TUI needs (a draggable label position)?
- **Integer coordinates.** The schema now requires integer cells. Does the TUI ever store fractional positions (zoom, smooth drag)? If it does, revert `x`/`y` to `number` and keep rounding in the renderer.
- **Card `status` vocabulary.** The enum mixes task states (`todo/doing/blocked/done`) and lifecycle states (`active/paused/archived`). Keep one shared list, split it by card kind, or allow free text?
- **Where does the TUI live?** No TUI source exists in this workspace. Should this repo stay schema-only, or will the TUI move in here?
- **tyeetale repo map edges.** Are "ailo → intima (voice R&D)" and "music-scraper → karo (tracks)" real relationships? Confirm or remove them.
