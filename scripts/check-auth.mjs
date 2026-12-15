// npm run check:auth
//
// Server actions and route handlers are public endpoints: proxy.ts may not
// cover them, so each one must check the session itself. This fails if any
// of them doesn't call requireUserId(), requireCaller() or requireMember() (or a variant, such
// as a 401 one for route handlers) as its first statement.
//
// It checks:
//   - every exported function in a file that starts with "use server"
//   - every function with an inline "use server" directive
//   - every exported GET, POST, PUT, PATCH or DELETE in a route.ts
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOTS = ["app", "lib", "components"];
const GUARD = /^((const|let)\s+(\w+|\{[\w\s,]+\})\s*=\s*)?await\s+require(UserId|Caller|Member)\w*\(\)/;

function* sourceFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (/\.(ts|tsx)$/.test(entry.name)) yield path;
  }
}

/** The first statement after the `{` at `index`, skipping comments and directives. */
function firstStatement(source, index) {
  const lines = source.slice(index + 1).split("\n");
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("//") || line.startsWith("/*") || line.startsWith("*")) continue;
    if (/^["']use server["'];?$/.test(line)) continue;
    return line;
  }
  return "";
}

/** The `{` that opens the body of the function declared at `start`. */
function bodyStart(source, start) {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "{" && depth === 0) return i;
  }
  return -1;
}

const problems = [];
let checked = 0;

for (const root of ROOTS) {
  for (const file of sourceFiles(root)) {
    const source = readFileSync(file, "utf8");
    const name = relative(".", file).replaceAll("\\", "/");
    const fileIsActions = /^\s*(\/\/.*\n|\/\*[\s\S]*?\*\/\s*)*["']use server["']/.test(source);
    const isRoute = /(^|\/)route\.(ts|tsx)$/.test(name);

    const entries = [];
    if (fileIsActions) {
      for (const m of source.matchAll(/export\s+(?:default\s+)?(?:async\s+function\s+(\w*)|const\s+(\w+)\s*=\s*async\b)/g)) {
        entries.push({ at: m.index, label: m[1] || m[2] || "default" });
      }
    }
    if (isRoute) {
      for (const m of source.matchAll(/export\s+(?:async\s+function\s+|const\s+)(GET|POST|PUT|PATCH|DELETE)\b/g)) {
        entries.push({ at: m.index, label: m[1] });
      }
    }
    if (!fileIsActions) {
      // Inline directives: the function body that holds "use server".
      for (const m of source.matchAll(/^[ \t]+["']use server["'];?\s*$/gm)) {
        const open = source.lastIndexOf("{", m.index);
        entries.push({ at: open, label: `inline action near line ${source.slice(0, m.index).split("\n").length}`, open });
      }
    }

    for (const entry of entries) {
      checked++;
      const open = entry.open ?? bodyStart(source, entry.at);
      const statement = open === -1 ? "" : firstStatement(source, open);
      if (!GUARD.test(statement)) {
        problems.push(`${name}: ${entry.label} starts with "${statement.slice(0, 60)}", not requireUserId(), requireCaller() or requireMember()`);
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`check:auth failed. Every server action and route handler must start with requireUserId(), requireCaller() or requireMember():\n`);
  for (const problem of problems) console.error(`  ✗ ${problem}`);
  process.exit(1);
}
console.log(`check:auth passed: ${checked} server action(s) and route handler(s), all guarded.`);
