import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { validateFile, validateState } from "../src/validate";

const examplesDir = join(import.meta.dir, "../examples");
const examples = readdirSync(examplesDir).filter((f) => f.endsWith(".json"));

describe("examples", () => {
  test("there are at least three", () => {
    expect(examples.length).toBeGreaterThanOrEqual(3);
  });
  for (const file of examples) {
    test(`${file} is valid`, () => {
      expect(validateFile(join(examplesDir, file))).toEqual([]);
    });
  }
});

describe("broken fixture", () => {
  test("reports every schema and reference problem", () => {
    const problems = validateFile(join(import.meta.dir, "fixtures/broken.state.json"));
    expect(problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      "nodes[0].config.status: must be equal to one of the allowed values: todo, doing, blocked, done, active, paused, archived",
      'nodes[2]: missing required property "height"',
      "nodes[2].type: must be equal to one of the allowed values: note, card, group, link",
      "nodes[2].x: must be integer",
      'nodes[3].config: missing required property "to"',
      'nodes[1].id: duplicate node id "api"',
      'connections[0].to: references unknown node "ghost"',
      'connections[1].id: duplicate connection id "c1"',
    ]);
  });
});

describe("validateState", () => {
  test("requires nodes and connections", () => {
    expect(validateState({})).toEqual([
      { path: "(root)", message: 'missing required property "nodes"' },
      { path: "(root)", message: 'missing required property "connections"' },
    ]);
  });

  test("link nodes must carry config", () => {
    const state = {
      nodes: [{ id: "l", title: "l", type: "link", x: 0, y: 0, width: 1, height: 1 }],
      connections: [],
    };
    expect(validateState(state)).toEqual([{ path: "nodes[0]", message: 'missing required property "config"' }]);
  });

  test("reports JSON syntax errors instead of throwing", () => {
    const problems = validateFile(join(import.meta.dir, "../README.md"));
    expect(problems).toHaveLength(1);
    expect(problems[0].path).toBe("(file)");
  });
});
