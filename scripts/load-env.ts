import fs from "node:fs";
import path from "node:path";

/**
 * Loads Next-style env files for standalone scripts.
 *
 * `.env.local` is loaded first and wins over `.env`, matching Next.js server
 * precedence. Values already supplied by the shell always win.
 */
export function loadScriptEnv(cwd = process.cwd()): void {
  for (const file of [".env.local", ".env"]) {
    const filePath = path.join(cwd, file);
    if (!fs.existsSync(filePath)) continue;

    const contents = fs.readFileSync(filePath, "utf8");
    for (const rawLine of contents.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;

      const separator = line.indexOf("=");
      if (separator < 0) continue;

      const key = line.slice(0, separator).trim().replace(/^export\s+/, "");
      if (!key || process.env[key] !== undefined) continue;

      let value = line.slice(separator + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}
