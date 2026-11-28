// Preview a .terminalgraph/state.json as a box-drawing canvas, without the TUI.
//
//   bun src/render.ts examples/tyeetale-repos.state.json
//
// Node coordinates are terminal cells, drawn 1:1. Groups are dashed frames drawn
// underneath; connections (and `link` nodes) are routed as orthogonal elbows;
// cards (heavy border) and notes (rounded border) are drawn on top by zIndex.
// Text is assumed to be single-width; wide glyphs will misalign columns.
import { readFileSync } from "node:fs";
import type { GraphNode, GraphState } from "./types";
import { validateState } from "./validate";

type Rect = { x: number; y: number; w: number; h: number };
type Point = { x: number; y: number };
type Edge = { from: string; to: string; label?: string };

const UP = 1;
const DOWN = 2;
const LEFT = 4;
const RIGHT = 8;
const LINE_CHARS: Record<number, string> = {
  [UP]: "│", [DOWN]: "│", [UP | DOWN]: "│",
  [LEFT]: "─", [RIGHT]: "─", [LEFT | RIGHT]: "─",
  [DOWN | RIGHT]: "┌", [DOWN | LEFT]: "┐", [UP | RIGHT]: "└", [UP | LEFT]: "┘",
  [UP | DOWN | RIGHT]: "├", [UP | DOWN | LEFT]: "┤",
  [DOWN | LEFT | RIGHT]: "┬", [UP | LEFT | RIGHT]: "┴",
  [UP | DOWN | LEFT | RIGHT]: "┼",
};

const BORDERS = {
  card: { tl: "┏", tr: "┓", bl: "┗", br: "┛", h: "━", v: "┃" },
  note: { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" },
  group: { tl: "┌", tr: "┐", bl: "└", br: "┘", h: "╌", v: "╎" },
};

/** Margin around the drawing so connectors leaving an edge box stay on the canvas. */
const PAD = 2;

class Canvas {
  readonly cells: string[][];
  readonly lines: Uint8Array;

  constructor(readonly width: number, readonly height: number) {
    this.cells = Array.from({ length: height }, () => Array<string>(width).fill(" "));
    this.lines = new Uint8Array(width * height);
  }

  put(x: number, y: number, ch: string) {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.cells[y][x] = ch;
  }

  text(x: number, y: number, s: string) {
    [...s].forEach((ch, i) => this.put(x + i, y, ch));
  }

  /** Mark the orthogonal segment a→b in the line layer, joining with whatever is already there. */
  segment(a: Point, b: Point) {
    const stepX = Math.sign(b.x - a.x);
    const stepY = Math.sign(b.y - a.y);
    const forward = stepX > 0 ? RIGHT : stepX < 0 ? LEFT : stepY > 0 ? DOWN : UP;
    const backward = forward === RIGHT ? LEFT : forward === LEFT ? RIGHT : forward === DOWN ? UP : DOWN;
    for (let p = { ...a }; p.x !== b.x || p.y !== b.y; ) {
      this.mark(p, forward);
      p = { x: p.x + stepX, y: p.y + stepY };
      this.mark(p, backward);
    }
  }

  private mark(p: Point, bit: number) {
    if (p.x >= 0 && p.y >= 0 && p.x < this.width && p.y < this.height) this.lines[p.y * this.width + p.x] |= bit;
  }

  /** Composite the line layer onto the cells. */
  flushLines() {
    this.lines.forEach((mask, i) => {
      if (mask) this.cells[Math.floor(i / this.width)][i % this.width] = LINE_CHARS[mask];
    });
    this.lines.fill(0);
  }

  toString(): string {
    const rows = this.cells.map((row) => row.join("").trimEnd());
    while (rows.length && !rows[0]) rows.shift();
    while (rows.length && !rows[rows.length - 1]) rows.pop();
    const indent = Math.min(...rows.filter(Boolean).map((r) => r.length - r.trimStart().length));
    return rows.map((r) => r.slice(indent)).join("\n");
  }
}

function clip(s: string, max: number): string {
  const chars = [...s];
  if (max <= 0) return "";
  return chars.length <= max ? s : `${chars.slice(0, max - 1).join("")}…`;
}

/** Greedy word wrap; words longer than the width are hard-split. */
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      while ([...word].length > width) {
        if (line) out.push(line);
        line = "";
        out.push([...word].slice(0, width).join(""));
        word = [...word].slice(width).join("");
      }
      if (!word) continue;
      if (!line) line = word;
      else if ([...line].length + 1 + [...word].length <= width) line += ` ${word}`;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

function drawBox(canvas: Canvas, node: GraphNode, r: Rect) {
  const kind = node.type === "card" || node.type === "group" ? node.type : "note";
  const b = BORDERS[kind];
  if (r.w < 2 || r.h < 2) {
    canvas.text(r.x, r.y, clip(node.title, r.w));
    return;
  }
  const innerW = r.w - 2;
  const innerH = r.h - 2;
  if (kind !== "group") {
    for (let y = 1; y <= innerH; y++) canvas.text(r.x + 1, r.y + y, " ".repeat(innerW));
  }
  canvas.text(r.x, r.y, b.tl + b.h.repeat(innerW) + b.tr);
  canvas.text(r.x, r.y + r.h - 1, b.bl + b.h.repeat(innerW) + b.br);
  for (let y = 1; y <= innerH; y++) {
    canvas.put(r.x, r.y + y, b.v);
    canvas.put(r.x + r.w - 1, r.y + y, b.v);
  }
  // `━ Title ━`, or just the clipped title when the border is too narrow for padding.
  if (innerW >= 4) canvas.text(r.x + 2, r.y, ` ${clip(node.title, innerW - 3)} `);
  else canvas.text(r.x + 1, r.y, clip(node.title, innerW));

  const textW = Math.max(1, innerW - 2);
  const body: string[] = [];
  const config = node.config ?? {};
  if (node.type === "card") {
    const meta = [config.status && `[${config.status}]`, ...(config.tags ?? []).map((t) => `#${t}`)]
      .filter(Boolean)
      .join(" ");
    if (meta) body.push(...wrap(meta, textW));
  }
  if (config.content) body.push(...wrap(config.content, textW));
  // Groups only label their first row so member nodes stay visible.
  const rows = kind === "group" ? Math.min(1, innerH) : innerH;
  body.slice(0, rows).forEach((line, i) => {
    const last = i === rows - 1 && body.length > rows;
    canvas.text(r.x + 2, r.y + 1 + i, last ? clip(`${line} …`, textW) : clip(line, textW));
  });
}

/** Route a→b as an elbow between facing sides. Returns the arrow tip and label anchor. */
function route(canvas: Canvas, a: Rect, b: Rect): { tip: Point; arrow: string; label: Point } {
  const acx = a.x + Math.floor(a.w / 2);
  const acy = a.y + Math.floor(a.h / 2);
  const bcx = b.x + Math.floor(b.w / 2);
  const bcy = b.y + Math.floor(b.h / 2);
  const hGap = b.x >= a.x + a.w + 2 || b.x + b.w + 2 <= a.x;
  const vGap = b.y >= a.y + a.h + 2 || b.y + b.h + 2 <= a.y;
  // Cells are ~2x taller than wide, so weight vertical distance double.
  const horizontal = hGap && (!vGap || Math.abs(bcx - acx) >= 2 * Math.abs(bcy - acy));

  if (horizontal) {
    const right = bcx > acx;
    const start = { x: right ? a.x + a.w : a.x - 1, y: acy };
    const tip = { x: right ? b.x - 1 : b.x + b.w, y: bcy };
    const midX = Math.round((start.x + tip.x) / 2);
    canvas.segment(start, { x: midX, y: start.y });
    canvas.segment({ x: midX, y: start.y }, { x: midX, y: tip.y });
    canvas.segment({ x: midX, y: tip.y }, tip);
    const label =
      start.y === tip.y
        ? { x: Math.min(start.x, tip.x) + 1, y: start.y - 1 }
        : { x: midX + 1, y: Math.round((start.y + tip.y) / 2) };
    return { tip, arrow: right ? "▶" : "◀", label };
  }

  const down = bcy > acy;
  const start = { x: acx, y: down ? a.y + a.h : a.y - 1 };
  const tip = { x: bcx, y: down ? b.y - 1 : b.y + b.h };
  const midY = Math.round((start.y + tip.y) / 2);
  canvas.segment(start, { x: start.x, y: midY });
  canvas.segment({ x: start.x, y: midY }, { x: tip.x, y: midY });
  canvas.segment({ x: tip.x, y: midY }, tip);
  return { tip, arrow: down ? "▼" : "▲", label: { x: start.x + 2, y: start.y } };
}

/** Render a schema-valid state as a multi-line string. */
export function renderState(state: GraphState): string {
  const boxes = state.nodes.filter((n) => n.type !== "link");
  if (!boxes.length) return "";
  const minX = Math.min(...boxes.map((n) => n.x));
  const minY = Math.min(...boxes.map((n) => n.y));
  const maxX = Math.max(...boxes.map((n) => n.x + n.width));
  const maxY = Math.max(...boxes.map((n) => n.y + n.height));
  const canvas = new Canvas(maxX - minX + 2 * PAD, maxY - minY + 2 * PAD);
  const placed = boxes
    .map((node) => ({ node, rect: { x: node.x - minX + PAD, y: node.y - minY + PAD, w: node.width, h: node.height } }))
    .sort((a, b) => (a.node.zIndex ?? 0) - (b.node.zIndex ?? 0));
  const rects = new Map<string, Rect>(placed.map((p) => [p.node.id, p.rect]));

  for (const { node, rect } of placed) if (node.type === "group") drawBox(canvas, node, rect);

  const edges: Edge[] = [
    ...state.connections,
    ...state.nodes.flatMap((n) =>
      n.type === "link" && n.config?.from && n.config.to
        ? [{ from: n.config.from, to: n.config.to, label: n.config.label ?? n.title }]
        : [],
    ),
  ];
  const ends: { tip: Point; arrow: string; label: Point; text?: string }[] = [];
  for (const edge of edges) {
    const a = rects.get(edge.from);
    const b = rects.get(edge.to);
    if (a && b && a !== b) ends.push({ ...route(canvas, a, b), text: edge.label });
  }
  canvas.flushLines();
  for (const end of ends) {
    canvas.put(end.tip.x, end.tip.y, end.arrow);
    if (end.text) canvas.text(end.label.x, end.label.y, end.text);
  }

  for (const { node, rect } of placed) if (node.type !== "group") drawBox(canvas, node, rect);
  return canvas.toString();
}

if (import.meta.main) {
  const file = process.argv[2];
  if (!file) {
    console.error("usage: bun src/render.ts <state.json>");
    process.exit(2);
  }
  const data: unknown = JSON.parse(readFileSync(file, "utf8"));
  const problems = validateState(data);
  if (problems.length) {
    console.error(`${file} is not a valid terminal graph state:`);
    for (const p of problems) console.error(`    ${p.path}: ${p.message}`);
    process.exit(1);
  }
  // validateState() just accepted it, so it matches the schema GraphState mirrors.
  const state = data as GraphState;
  console.log(renderState(state));
}
