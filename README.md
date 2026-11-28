# Terminal Graph Blueprints

**Terminal Graph Blueprints** defines the state schemas, spatial node layouts, and blueprint templates for terminal-native graph canvases (`.terminalgraph/state.json`).

---

## 1. Overview

Terminal Graph is a lightweight, spatial canvas for planning software architecture, mapping agent systems, and tracking project states directly within the terminal environment.

Each canvas workspace stores its state in `.terminalgraph/state.json`.

---

## 2. Blueprint Node Types

- **`note`**: Freeform markdown text blocks with automatic word-wrap and sticky sizing. `config.content` holds the text.
- **`card`**: Structured metadata cards representing repositories, milestones, or services. `config` may carry `content`, `status`, `tags`, and `url`.
- **`group`**: Visual spatial bounding boxes that cluster related nodes together. Membership is spatial: a node inside the box belongs to the group.
- **`link`**: Edge connector binding two nodes with directional arrows and optional relationship labels. `config.from` and `config.to` (node ids) are required; `config.label` is optional.

Plain edges can also live in the top-level `connections` array (`from`, `to`, optional `id` and `label`).

---

## 3. Schema Reference

See [`schema.json`](./schema.json) for the full JSON Schema (draft-07) validation spec. Coordinates and sizes are terminal cells: `x`/`width` are columns, `y`/`height` are rows.

### Schema changes (2026-11)

Writing the [examples](./examples) exposed gaps in the first schema. These rules are stricter than before:

| Field | Before | Now |
| --- | --- | --- |
| `x`, `y` | any number | integer (terminal cells) |
| `width`, `height` | any number | integer, `>= 1` |
| `id`, `from`, `to` | any string | non-empty string |
| `config` on `card` | `content` only | `content`, `status` (enum below), `tags` (unique strings), `url` |
| `config` on `link` | optional | required, with `from` and `to` |
| `$schema` at root | not described | optional string, so editors can find the schema |

Card `status` is one of `todo`, `doing`, `blocked`, `done` (task boards) or `active`, `paused`, `archived` (repos and services).

Unknown properties are still allowed everywhere so the TUI can store extra state.

Three rules can't be written in draft-07 JSON Schema, so the validator checks them separately:

- node ids are unique;
- connection ids, when given, are unique;
- every `from`/`to` (connections and `link` nodes) names an existing node.

---

## 4. Tooling

Requires [Bun](https://bun.sh).

```bash
bun install
bun run validate                          # validate every examples/*.json
bun run validate path/to/state.json dir/  # validate specific files or directories
bun run render examples/agent-system.state.json  # preview a canvas in the terminal
bun test
bun run typecheck
```

`validate` prints `✓`/`✗` per file, one `path: problem` line per error, and exits `1` if any file is invalid. Example against [`test/fixtures/broken.state.json`](./test/fixtures/broken.state.json):

```text
✗ test/fixtures/broken.state.json
    nodes[0].config.status: must be equal to one of the allowed values: todo, doing, blocked, done, active, paused, archived
    nodes[2]: missing required property "height"
    nodes[2].type: must be equal to one of the allowed values: note, card, group, link
    nodes[2].x: must be integer
    nodes[3].config: missing required property "to"
    nodes[1].id: duplicate node id "api"
    connections[0].to: references unknown node "ghost"
    connections[1].id: duplicate connection id "c1"

0/1 valid
```

`render` validates first, then draws the canvas 1:1 in terminal cells: groups are dashed frames underneath, edges are elbow lines with arrowheads, cards have heavy borders, and notes have rounded ones. It assumes single-width characters, so CJK text and emoji will misalign.

CI (`.github/workflows/validate.yml`) typechecks, runs the tests, validates the examples, checks that the broken fixture fails, and renders every example on each push and PR.

## 5. Examples

| File | What it maps |
| --- | --- |
| [`tyeetale-repos.state.json`](./examples/tyeetale-repos.state.json) | The 14 tyeetale repos, grouped by purpose |
| [`agent-system.state.json`](./examples/agent-system.state.json) | Owner, orchestrator, and worker agents through the PR merge gate (uses `link` nodes) |
| [`milestone-board.state.json`](./examples/milestone-board.state.json) | Done/Doing/Next board for this repo |
| [`repo-architecture.state.json`](./examples/repo-architecture.state.json) | How the files in this repo depend on each other |
