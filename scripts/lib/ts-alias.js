/**
 * Lets the plain-Node tests (node --experimental-strip-types) import app
 * modules that import each other the way the app does: "@/lib/x" → src/lib/x.ts
 * (or .tsx, or index.ts). Require this before the first dynamic import().
 */
const { registerHooks } = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const src = path.join(__dirname, "..", "..", "src");

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const base = path.join(src, specifier.slice(2));
      for (const f of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
        if (fs.existsSync(f)) return next(pathToFileURL(f).href, context);
      }
    }
    return next(specifier, context);
  },
});
