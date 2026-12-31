// Collects every string that goes through t() or tx(), for the "all Bangla present" check.
import { readFileSync, readdirSync } from "node:fs";
const DIR = new URL("../src/", import.meta.url);
export function usedKeys() {
  const keys = new Set();
  for (const f of readdirSync(DIR).filter((x) => /\.jsx?$/.test(x) && x !== "bn.js" && x !== "i18n.js")) {
    const s = readFileSync(new URL(f, DIR), "utf8");
    for (const m of s.matchAll(/\btx?\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse(`"${m[1]}"`));
    for (const m of s.matchAll(/\btx?\(([^"()]*\?\s*"(?:[^"\\]|\\.)*"\s*:\s*"(?:[^"\\]|\\.)*")/g)) for (const q of m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) keys.add(q[1]);
  }
  return [...keys];
}
