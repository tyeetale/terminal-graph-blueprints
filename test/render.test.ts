import { describe, expect, test } from "bun:test";
import { renderState, wrap } from "../src/render";
import type { GraphState } from "../src/types";

describe("wrap", () => {
  test("wraps on words and hard-splits long words", () => {
    expect(wrap("one two three", 7)).toEqual(["one two", "three"]);
    expect(wrap("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrap("a\nb", 10)).toEqual(["a", "b"]);
  });
});

describe("renderState", () => {
  test("draws groups, cards, notes, and labelled connections", () => {
    const state: GraphState = {
      nodes: [
        { id: "g", title: "Svc", type: "group", x: 0, y: 0, width: 40, height: 7, zIndex: -1 },
        { id: "a", title: "API", type: "card", x: 2, y: 1, width: 12, height: 4, config: { status: "done" } },
        { id: "b", title: "DB", type: "note", x: 24, y: 1, width: 12, height: 4, config: { content: "pg" } },
      ],
      connections: [{ from: "a", to: "b", label: "sql" }],
    };
    expect(renderState(state)).toBe(
      [
        "┌╌ Svc ╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┐",
        "╎ ┏━ API ━━━━┓          ╭─ DB ─────╮   ╎",
        "╎ ┃ [done]   ┃ sql      │ pg       │   ╎",
        "╎ ┃          ┃─────────▶│          │   ╎",
        "╎ ┗━━━━━━━━━━┛          ╰──────────╯   ╎",
        "╎                                      ╎",
        "└╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┘",
      ].join("\n"),
    );
  });

  test("routes link nodes and joins shared line cells", () => {
    const state: GraphState = {
      nodes: [
        { id: "a", title: "A", type: "card", x: 0, y: 0, width: 5, height: 3 },
        { id: "b", title: "B", type: "card", x: 0, y: 6, width: 5, height: 3 },
        { id: "c", title: "C", type: "card", x: 10, y: 6, width: 5, height: 3 },
        { id: "l", title: "", type: "link", x: 0, y: 0, width: 1, height: 1, config: { from: "a", to: "c" } },
      ],
      connections: [{ from: "a", to: "b" }],
    };
    expect(renderState(state)).toBe(
      ["┏A━━┓", "┃   ┃", "┗━━━┛", "  │", "  ├─────────┐", "  ▼         ▼", "┏B━━┓     ┏C━━┓", "┃   ┃     ┃   ┃", "┗━━━┛     ┗━━━┛"].join(
        "\n",
      ),
    );
  });

  test("an empty canvas renders nothing", () => {
    expect(renderState({ nodes: [], connections: [] })).toBe("");
  });
});
