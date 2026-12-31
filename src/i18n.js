// Bangla / English. English text is the key, so a missing translation still reads properly.
import { BN } from "./bn.js";
let lang = "en";
export const setLang = (l) => (lang = l === "bn" ? "bn" : "en");
export const getLang = () => lang;
export function t(key, vars) {
  const s = (lang === "bn" && BN[key]) || key;
  if (!vars) return s;
  const out = s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  return lang === "en" && /^[1১]$/.test(vars.n) ? out.replace(/(^|\s)([1১]) (day|payment|month|record|instalment|item|entrie)s\b/, (m, a, n, w) => `${a}${n} ${w === "entrie" ? "entry" : w}`) : out;
}
/** For t() around something that is not plain text, like an animated amount: splits on {x}. */
export function tx(key, vars) {
  const s = (lang === "bn" && BN[key]) || key;
  return s.split(/(\{\w+\})/).map((p) => (/^\{\w+\}$/.test(p) ? vars[p.slice(1, -1)] : p));
}
