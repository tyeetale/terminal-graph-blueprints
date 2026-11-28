// Validate .terminalgraph/state.json files against schema.json plus the
// cross-reference rules JSON Schema draft-07 cannot express.
//
//   bun src/validate.ts                 # every examples/*.json
//   bun src/validate.ts a.json dir/     # specific files or directories
import Ajv, { type ErrorObject } from "ajv";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import schema from "../schema.json";

export type Problem = { path: string; message: string };

const ajv = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
const checkSchema = ajv.compile(schema);

/** `/nodes/3/config/status` -> `nodes[3].config.status` */
function formatPath(pointer: string): string {
  if (!pointer) return "(root)";
  return pointer
    .split("/")
    .slice(1)
    .map((seg) => seg.replace(/~1/g, "/").replace(/~0/g, "~"))
    .reduce((acc, seg) => (/^\d+$/.test(seg) ? `${acc}[${seg}]` : acc ? `${acc}.${seg}` : seg), "");
}

// Ajv types ErrorObject.params as Record<string, any> unless the keyword is narrowed.
function describe(err: ErrorObject): string {
  switch (err.keyword) {
    case "enum":
      return `${err.message}: ${err.params.allowedValues.join(", ")}`;
    case "required":
      return `missing required property "${err.params.missingProperty}"`;
    default:
      return err.message ?? err.keyword;
  }
}

function schemaProblems(data: unknown): Problem[] {
  if (checkSchema(data)) return [];
  return (checkSchema.errors ?? [])
    // `if`/`then` emits a summary error on top of the real one; keep the real one.
    .filter((err) => err.keyword !== "if")
    .map((err) => ({ path: formatPath(err.instancePath), message: describe(err) }));
}

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Runs even when the schema check fails, so every input field is narrowed here.
function referenceProblems(data: Json): Problem[] {
  const problems: Problem[] = [];
  const nodes = Array.isArray(data.nodes) ? data.nodes : [];
  const connections = Array.isArray(data.connections) ? data.connections : [];

  const nodeIds = new Set<string>();
  nodes.forEach((node, i) => {
    if (!isRecord(node) || typeof node.id !== "string") return;
    if (nodeIds.has(node.id)) problems.push({ path: `nodes[${i}].id`, message: `duplicate node id "${node.id}"` });
    nodeIds.add(node.id);
  });

  const checkEnds = (ref: Json, at: string) => {
    for (const end of ["from", "to"] as const) {
      const target = ref[end];
      if (typeof target === "string" && !nodeIds.has(target)) {
        problems.push({ path: `${at}.${end}`, message: `references unknown node "${target}"` });
      }
    }
  };

  nodes.forEach((node, i) => {
    if (isRecord(node) && node.type === "link" && isRecord(node.config)) checkEnds(node.config, `nodes[${i}].config`);
  });

  const connectionIds = new Set<string>();
  connections.forEach((conn, i) => {
    if (!isRecord(conn)) return;
    if (typeof conn.id === "string") {
      if (connectionIds.has(conn.id)) {
        problems.push({ path: `connections[${i}].id`, message: `duplicate connection id "${conn.id}"` });
      }
      connectionIds.add(conn.id);
    }
    checkEnds(conn, `connections[${i}]`);
  });
  return problems;
}

/** All problems with a parsed state document; empty means valid. */
export function validateState(data: unknown): Problem[] {
  const problems = schemaProblems(data);
  if (isRecord(data)) problems.push(...referenceProblems(data));
  return problems;
}

/** Read + parse + validate one file. JSON syntax errors are reported as problems. */
export function validateFile(file: string): Problem[] {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    return [{ path: "(file)", message: (err as Error).message }];
  }
  return validateState(data);
}

function expand(arg: string): string[] {
  if (!statSync(arg).isDirectory()) return [arg];
  return readdirSync(arg)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => join(arg, name));
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const targets = args.length ? args : [resolve(import.meta.dir, "../examples")];
  let files: string[];
  try {
    files = targets.flatMap(expand);
  } catch (err) {
    console.error(`error: ${(err as Error).message}`);
    process.exit(2);
  }
  if (!files.length) {
    console.error("error: no .json files found");
    process.exit(2);
  }

  let failed = 0;
  for (const file of files) {
    const shown = relative(process.cwd(), file) || file;
    const problems = validateFile(file);
    if (!problems.length) {
      console.log(`✓ ${shown}`);
      continue;
    }
    failed++;
    console.log(`✗ ${shown}`);
    for (const p of problems) console.log(`    ${p.path}: ${p.message}`);
  }
  console.log(`\n${files.length - failed}/${files.length} valid`);
  process.exit(failed ? 1 : 0);
}
