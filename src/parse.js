// Turns what people type, say or paste into entries. No React, no storage: easy to test.
// Understands English, Bangla and Banglish, number words, "2 lakh", "5kg rice 400", several
// purchases in one sentence, dhar, and wallet / bank SMS.
import { CATEGORIES, CATEGORY_BY_ID, today, toISO, num } from "./lib.js";

export const nf = (s) => String(s).normalize("NFC");
const words = (s) => nf(s).split(/\s+/).filter(Boolean);
const setOf = (s) => new Set(words(s));
export const latinDigits = (s) => String(s).replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d));

// ---------- numbers ----------
const SMALL = {};
const addNums = (start, list) => words(list).forEach((w, i) => w.split("/").forEach((x) => (SMALL[x] = start + i)));
addNums(0, "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen");
["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"].forEach((w, i) => (SMALL[w] = (i + 2) * 10));
addNums(0, "শূন্য এক দুই তিন চার পাঁচ/পাচ ছয়/ছয় সাত আট নয়/নয় দশ এগারো/এগার বারো/বার তেরো/তের চৌদ্দ পনেরো/পনের ষোলো/ষোল সতেরো/সতের আঠারো/আঠার উনিশ");
addNums(20, "বিশ/কুড়ি একুশ বাইশ তেইশ চব্বিশ পঁচিশ/পচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ/উনত্রিশ ত্রিশ/তিরিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ/উনচল্লিশ");
addNums(40, "চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ/উনপঞ্চাশ পঞ্চাশ একান্ন বায়ান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট/উনষাট");
addNums(60, "ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর/উনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি/উনআশি");
addNums(80, "আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি অষ্টাশি/আটাশি ঊননব্বই/উননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই");
Object.assign(SMALL, { dosh: 10, bish: 20, trish: 30, tirish: 30, chollish: 40, ponchash: 50, panchash: 50, shottor: 70, ashi: 80, nobboi: 90 });
// Too easily confused with ordinary words ("at", "sat"), so only read as numbers before sho / hajar / lakh.
const BANGLISH = { ek: 1, dui: 2, du: 2, tin: 3, char: 4, pach: 5, panch: 5, choy: 6, chhoy: 6, soy: 6, shat: 7, sat: 7, at: 8, aat: 8, noy: 9, noi: 9, der: 1.5, arai: 2.5, aray: 2.5 };
const FRACTION = Object.fromEntries(Object.entries({ দেড়: 1.5, আড়াই: 2.5 }).map(([k, v]) => [nf(k), v]));
const SHIFT = Object.fromEntries(Object.entries({ সাড়ে: 0.5, share: 0.5, saare: 0.5, সোয়া: 0.25, পৌনে: -0.25 }).map(([k, v]) => [nf(k), v]));
const MULT = {};
words("hundred sho shoto shô শ শো শত").forEach((w) => (MULT[w] = 100));
words("thousand hajar hazar hajaar hazaar হাজার").forEach((w) => (MULT[w] = 1e3));
words("lakh lakhs lac lacs লাখ লক্ষ").forEach((w) => (MULT[w] = 1e5));
words("crore crores koti কোটি").forEach((w) => (MULT[w] = 1e7));

const CURRENCY = setOf("৳ $ € £ ₹ tk tk. taka takar takay bdt rs rs. inr usd eur gbp dollar dollars rupee rupees টাকা টাকার টাকায় টাকায় /- /=");
const UNITS = {};
const unit = (list, u, f) => words(list).forEach((w) => (UNITS[w] = [u, f]));
unit("kg kgs kilo kilos কেজি", "kg", 1);
unit("g gm gms gram grams গ্রাম", "kg", 0.001);
unit("l ltr liter litre liters litres লিটার", "L", 1);
unit("ml মিলি", "L", 0.001);
unit("pc pcs piece pieces ta ti টা টি পিস", "pc", 1);
unit("dozen ডজন", "pc", 12);
unit("hali হালি", "pc", 4);
const COUNTERS = setOf("people person persons days day din দিন months month mas মাস years hours hour gb mb km times x % am pm জন minute minutes th st nd rd");

// ---------- word lists ----------
const STOP = setOf(
  "got on for at the a an of to from in my i me we some spent spend bought buy paid pay gave cost costs was is it with and today yesterday " +
    "khoroch korlam korechi korsi kinlam kinsi kinechi dilam diyechi disi laglo lagse legeche gelo holo hoise ami amar jonno theke " +
    "আমি আমার আমরা খরচ করলাম করেছি করছি কিনলাম কিনেছি কিনছি দিলাম দিয়েছি দিছি দিসি লাগলো লাগল লেগেছে লাগছে গেল গেলো হলো হল হয়েছে জন্য থেকে এর মধ্যে"
);
const SEPARATORS = setOf(", ; + & and then plus ar ebong tarpor tarpore আর এবং ও তারপর তারপরে");
const INCOME = setOf("salary income received freelance invoice refund cashback earned pelam peyechi paisi beton বেতন আয় পেলাম পেয়েছি পাইছি পাইসি ইনকাম স্যালারি এসেছে");
const PAY_OUT = setOf("dilam diyechi disi dichi দিলাম দিয়েছি দিছি দিসি gave");
const STAFF = setOf("maid driver bua cook guard staff teacher tutor cleaner darwan nanny বুয়া বুয়ার ড্রাইভার ড্রাইভারের দারোয়ান দারোয়ানের খালা খালার শিক্ষকের কাজের");
const DHAR = setOf("dhar udhar howlat haolat korjo lent lend borrowed borrow ধার উধার হাওলাত কর্জ");
const GIVE = setOf("lent lend gave give dilam diyechi disi dichi to ke দিলাম দিয়েছি দিছি দিসি");
const TAKE = setOf("borrowed borrow took nilam niyechi nisi nichi from theke নিলাম নিয়েছি নিছি নিসি থেকে");
const BACK = setOf("returned repaid repay back ferot firot shodh ফেরত শোধ");
const THEY_GAVE = setOf("dilo diyeche dise pelam peyechi me দিলো দিল দিয়েছে দিছে পেলাম পেয়েছি");
const DHAR_NOISE = setOf("kach kache kas কাছ কাছে ke কে er theke থেকে back money loan টাকাটা");

const MONTHS = {};
"jan feb mar apr may jun jul aug sep oct nov dec".split(" ").forEach((w, i) => (MONTHS[w] = i));
"january february march april may june july august september october november december".split(" ").forEach((w, i) => (MONTHS[w] = i));
words("জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর").forEach((w, i) => (MONTHS[w] = i));
const DAYS = {};
"sunday monday tuesday wednesday thursday friday saturday".split(" ").forEach((w, i) => (DAYS[w] = i));
words("রবিবার সোমবার মঙ্গলবার বুধবার বৃহস্পতিবার শুক্রবার শনিবার").forEach((w, i) => (DAYS[w] = i));
"robibar shombar mongolbar budhbar brihospotibar shukrobar shonibar".split(" ").forEach((w, i) => (DAYS[w] = i));
const REL = {};
words("today aj aaj ajke aajke আজ আজকে আজকের").forEach((w) => (REL[w] = 0));
words("yesterday gotokal gotokalke kal kalke গতকাল গতকালকে গতকালের কাল কালকে").forEach((w) => (REL[w] = 1));
words("porshu parshu gotoporshu পরশু গতপরশু").forEach((w) => (REL[w] = 2));

// ---------- categories ----------
const TOKENS = /[a-z\u0980-\u09ff]+/g;
export const textWords = (s) => nf(s).toLowerCase().match(TOKENS) || [];
const BN = /[\u0980-\u09ff]/;
const hits = (w, list) =>
  list.some((k) => w === k || (w.length > 3 && w.replace(/s$/, "") === k) || (BN.test(k) && k.length >= 3 && w.startsWith(k) && w.length - k.length <= 3));

const RENT = setOf("ভাড়া bhara vara rent");
const HOUSE = setOf("বাসা বাসার ঘর ঘরের বাড়ি বাড়ির মেস basa bashar ghor bari mess house home flat");
export function guessCategory(text, learned = {}) {
  const ws = textWords(text);
  if (ws.some((w) => RENT.has(w)) && ws.some((w) => HOUSE.has(w))) return "home";
  for (const w of ws) if (Object.hasOwn(learned, w) && CATEGORY_BY_ID[learned[w]]) return learned[w];
  for (const c of CATEGORIES) {
    if (!c.words) continue;
    const list = words(c.words.toLowerCase());
    if (ws.some((w) => hits(w, list))) return c.id;
  }
  return "other";
}

/** Remember a correction: next time these words go to this category. */
export function learnFrom(learned, note, category) {
  const next = { ...learned };
  for (const w of textWords(note)) if (w.length > 2 && !STOP.has(w)) next[w] = category;
  return next;
}

// ---------- tokens ----------
function tokenize(text) {
  const s = latinDigits(nf(text))
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/(\d)\/[-=]/g, "$1 tk")
    .replace(/\d{1,3}(?:,\d{2,3})+(?!\d)/g, (m) => m.replace(/,/g, ""))
    .replace(/([৳$€£₹])/g, " $1 ")
    .replace(/[,;\n।]+/g, " , ")
    .replace(/\.(?=\s|$)/g, " ")
    .replace(/\s[-–—]\s?(?=\d)/g, " ")
    .replace(/[?!"“”()]/g, " ");
  const out = [];
  for (const raw of s.split(/\s+/).filter(Boolean)) {
    const low = raw.toLowerCase();
    let m;
    if ((m = low.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/)) && +m[1] <= 31 && +m[2] <= 12 && +m[2] > 0) {
      out.push({ raw, w: low, dmy: [+m[1], +m[2] - 1, m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null] });
    } else if ((m = low.match(/^\+?(\d+(?:\.\d+)?|\.\d+)(.*)$/))) {
      const v = parseFloat(m[1]);
      const suf = m[2].replace(/[.\-]+$/, "");
      const phone = !suf && /^\+?(88)?01\d{9}$/.test(low);
      if (phone) out.push({ raw, w: low });
      else if (!suf) out.push({ raw, w: low, v });
      else if (suf === "k") out.push({ raw, w: low, v: v * 1000, strong: true, closed: true });
      else if (CURRENCY.has(suf)) out.push({ raw, w: low, v, cur: true, closed: true });
      else if (MULT[suf]) out.push({ raw: m[1], w: m[1], v }, { raw: suf, w: suf });
      else if (UNITS[suf] || COUNTERS.has(suf)) out.push({ raw: m[1], w: m[1], v }, { raw: suf, w: suf });
      else out.push({ raw, w: low });
    } else if (/^[+]\S/.test(raw)) out.push({ raw: "+", w: "+" }, { raw: raw.slice(1), w: low.slice(1) });
    else out.push({ raw, w: low });
  }
  return joinNumbers(out);
}

function wordValue(w, next) {
  if (Object.hasOwn(SMALL, w)) return SMALL[w];
  if (Object.hasOwn(FRACTION, w)) return FRACTION[w];
  if (Object.hasOwn(BANGLISH, w) && next && MULT[next]) return BANGLISH[w];
  // একশ, দুইশো, পাঁচশত, eksho, dersho
  const m = w.match(/^(.+?)(শত|শো|শ|sho)$/);
  if (m) {
    const stem = m[1] === "দু" ? "দুই" : m[1] === nf("ছ") ? nf("ছয়") : m[1] === "ন" ? nf("নয়") : m[1];
    const v = SMALL[stem] ?? FRACTION[stem] ?? BANGLISH[stem];
    if (v && v < 20) return v * 100;
  }
  return null;
}

/** "two hundred and fifty", "দুই হাজার পাঁচশ", "2 lakh 50 hajar" become one number token. */
function joinNumbers(toks) {
  const out = [];
  for (let i = 0; i < toks.length; ) {
    let total = 0, cur = null, last = Infinity, strong = false, j = i, shift = 0;
    const isNum = (k) => toks[k] && !toks[k].closed && (toks[k].v !== undefined || wordValue(toks[k].w, toks[k + 1]?.w) !== null);
    while (j < toks.length) {
      const tk = toks[j];
      if (tk.closed || tk.dmy) break;
      if (SHIFT[tk.w] !== undefined && j === i && isNum(j + 1)) { shift = SHIFT[tk.w]; j++; continue; }
      if (tk.w === "and" && j > i && MULT[toks[j - 1].w] && SMALL[toks[j + 1]?.w] !== undefined) { j++; continue; }
      const v = tk.v !== undefined ? tk.v : wordValue(tk.w, toks[j + 1]?.w);
      if (v !== null) {
        if (cur === null) { if (v >= last) break; cur = v + shift; shift = 0; }
        else if (cur >= 20 && v < 10 && cur % 10 === 0 && tk.v === undefined && toks[j - 1].v === undefined) cur += v;
        else if (cur >= 100 && cur % 100 === 0 && v < 100 && tk.v === undefined) cur += v;
        else break;
        j++;
        continue;
      }
      const mult = MULT[tk.w];
      if (mult && (cur !== null || (j === i && /^(hundred|thousand|হাজার|লাখ)$/.test(tk.w)))) {
        strong = true;
        if (mult === 100) cur = (cur ?? 1) * 100;
        else { total += (cur ?? 1) * mult; cur = null; last = mult; }
        j++;
        continue;
      }
      break;
    }
    if (j > i && (cur !== null || total)) {
      const used = toks.slice(i, j);
      out.push({ raw: used.map((x) => x.raw).join(" "), w: "#", v: Math.round((total + (cur ?? 0)) * 100) / 100, strong });
      i = j;
    } else {
      out.push(toks[i]);
      i++;
    }
  }
  // mark currency, quantities
  for (let i = 0; i < out.length; i++) {
    const a = out[i];
    if (a.v === undefined) continue;
    const n = out[i + 1]?.w;
    if (n && CURRENCY.has(n) && n !== "৳") a.cur = true;
    if (/^[৳$€£₹]$|^(tk|bdt|rs)\.?$/.test(out[i - 1]?.w || "") && !(out[i - 2]?.v !== undefined && !a.cur)) a.cur = true;
    if (!a.cur && !a.strong && n && UNITS[n]) { a.qty = true; out[i + 1].used = true; }
    if (!a.cur && !a.strong && n && COUNTERS.has(n)) a.count = true;
  }
  return out;
}

// ---------- dates ----------
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return toISO(d); };
function dayMonth(d, m, y) {
  const now = new Date();
  let dt = new Date(y ?? now.getFullYear(), m, d);
  if (dt.getMonth() !== m) return null;
  if (y == null && dt > now) dt = new Date(now.getFullYear() - 1, m, d);
  return toISO(dt);
}
function takeDate(toks) {
  for (let i = 0; i < toks.length; i++) {
    const a = toks[i], b = toks[i + 1], c = toks[i + 2];
    const cut = (n, date) => date && { date, rest: [...toks.slice(0, i), ...toks.slice(i + n)] };
    let r = null;
    if (a.dmy) r = cut(1, dayMonth(...a.dmy));
    else if (a.w === "day" && b?.w === "before" && c?.w === "yesterday") r = cut(3, daysAgo(2));
    else if (a.v > 0 && a.v < 60 && b && /^(days?|din|দিন)$/.test(b.w) && c && /^(ago|age|আগে)$/.test(c.w)) r = cut(3, daysAgo(a.v));
    else if (a.v >= 1 && a.v <= 31 && !a.cur && !a.strong && b && MONTHS[b.w] !== undefined) r = cut(2, dayMonth(a.v, MONTHS[b.w]));
    else if (/^\d+(st|nd|rd|th)$/.test(a.w) && b && MONTHS[b.w] !== undefined) r = cut(2, dayMonth(parseInt(a.w, 10), MONTHS[b.w]));
    else if (MONTHS[a.w] !== undefined && b?.v >= 1 && b.v <= 31 && !b.cur && !b.strong && Number.isInteger(b.v) && toks.some((x, k) => k !== i + 1 && x.v !== undefined && !x.qty && !x.count)) r = cut(2, dayMonth(b.v, MONTHS[a.w]));
    else if (REL[a.w] !== undefined) r = cut(1, daysAgo(REL[a.w]));
    else if (DAYS[a.w] !== undefined) r = cut(1, daysAgo((new Date().getDay() - DAYS[a.w] + 7) % 7));
    if (r) return r;
  }
  return { date: null, rest: toks };
}

/** বাজারে -> বাজার, রিকশায় -> রিকশা: only for words Taka knows. */
function bareWord(w) {
  if (!BN.test(w)) return w;
  const stem = nf(w).replace(new RegExp(`(${nf("ে|য়|তে|ের|র")})$`), "");
  return stem !== w && CATEGORIES.some((c) => words(c.words).includes(stem)) && !CATEGORIES.some((c) => words(c.words).includes(w)) ? stem : w;
}

// ---------- one entry ----------
const isAmount = (x) => x.v > 0 && !x.qty && !x.count;
const pickAmount = (toks) => {
  const c = toks.filter(isAmount);
  const best = (l) => l.reduce((a, b) => (b.v > a.v ? b : a), l[0]);
  return best(c.filter((x) => x.cur)) || best(c.filter((x) => x.strong)) || best(c);
};
const meaningful = (toks) => toks.some((x) => x.v === undefined && !x.used && !STOP.has(x.w) && !CURRENCY.has(x.w) && x.w !== "+");

function buildEntry(toks, learned, plus) {
  const { date, rest } = takeDate(toks);
  const amt = pickAmount(rest);
  const has = (set) => rest.some((x) => set.has(x.w));
  const text = ` ${rest.map((x) => x.w).join(" ")} `;
  const qi = rest.findIndex((x) => x.qty && UNITS[rest[rest.indexOf(x) + 1]?.w]);
  let qty = null;
  if (qi >= 0) {
    const [u, f] = UNITS[rest[qi + 1].w];
    qty = { n: Math.round(rest[qi].v * f * 1000) / 1000, unit: u };
  }
  const entry = { kind: "expense", amount: amt?.v || 0, date: date || today(), dated: !!date, note: "", category: "other", qty };

  const noteFrom = (drop) => {
    let n = rest
      .filter((x) => x !== amt && !x.used && !x.qty && !CURRENCY.has(x.w) && x.w !== "+" && !STOP.has(x.w) && !drop?.has(x.w))
      .map((x) => bareWord(x.raw))
      .join(" ")
      .replace(/^[-–—:]+|[-–—:]+$/g, "")
      .trim();
    return n.charAt(0).toUpperCase() + n.slice(1);
  };

  const dhar = has(DHAR);
  const back = has(BACK);
  if (dhar || (back && !/ refund /.test(text) && (has(THEY_GAVE) || has(PAY_OUT) || / (paid|gave|repaid|returned) /.test(text)))) {
    let who = noteFrom(new Set([...DHAR, ...GIVE, ...TAKE, ...BACK, ...THEY_GAVE, ...DHAR_NOISE]));
    who = who.replace(/(\S{2,})কে(?=\s|$)/u, "$1").replace(/(\S{2,})ের(?=\s|$)/u, "$1");
    entry.person = who || "";
    if (back) {
      entry.kind = "repay";
      entry.dir = / (i|ami|আমি) /.test(text) || (has(PAY_OUT) && !has(THEY_GAVE)) || / (paid|repaid) /.test(text) ? "borrowed" : "lent";
      if (/ (gave|paid) me /.test(text) || (/ (returned|gave) /.test(text) && !/ (i|to) /.test(text))) entry.dir = "lent";
    } else {
      const give = / (lent|lend) /.test(text) || (has(GIVE) && !/ (borrowed|borrow|took) /.test(text) && !has(setOf("nilam niyechi nisi nichi নিলাম নিয়েছি নিছি নিসি")));
      entry.kind = give ? "lent" : has(TAKE) ? "borrowed" : "lent";
    }
    return entry;
  }

  entry.note = noteFrom();
  const paidOut = has(PAY_OUT) || has(STAFF) || (/ (salary|beton) /.test(text) && / (to|paid) /.test(text) && !/ (got|was|client) paid /.test(text));
  const paidIn = has(INCOME) || / got paid | payment from | paid me | client paid /.test(text);
  if (plus || (paidIn && !paidOut)) entry.kind = "income";
  entry.category = guessCategory(rest.map((x) => x.w).join(" "), learned);
  if (qty && qty.unit !== "pc" && entry.category === "food") entry.category = "groceries"; // raw chicken by the kilo
  return entry;
}

// ---------- several entries ----------
/** "lunch 250, rickshaw 60 and coffee 120" -> three entries. Never drops words: leftovers join a neighbour's note. */
export function parseEntries(text, learned = {}) {
  const toks = tokenize(text);
  if (!toks.length) return [];
  const plus = toks[0].w === "+" || /^\s*\+/.test(text);
  // 1. split on commas and joining words
  let segs = [[]];
  for (const x of toks) {
    if (SEPARATORS.has(x.w) && x.v === undefined) {
      if (segs[segs.length - 1].length) segs.push(Object.assign([], { sep: x }));
      else segs[segs.length - 1].sep ||= x;
    } else segs[segs.length - 1].push(x);
  }
  segs = segs.filter((s) => s.length);
  // 2. segments without an amount belong to the next one ("rice and fish 800")
  const joined = [];
  let pend = null;
  for (const s of segs) {
    const cur = pend ? Object.assign([...pend, ...(s.sep && s.sep.w !== "," ? [{ raw: s.sep.raw, w: "&&" }] : []), ...s], { sep: pend.sep }) : s;
    if (s.some(isAmount)) {
      joined.push(cur);
      pend = null;
    } else pend = cur;
  }
  if (pend) {
    if (joined.length) joined[joined.length - 1].push(...pend);
    else joined.push(pend);
  }
  // 3. speech has no commas: "lunch 250 taka rickshaw 60 taka"
  const parts = joined.flatMap((s) => splitRun(s, learned));
  const list = parts.map((p) => buildEntry(p, learned, plus));
  for (let i = 1; i < list.length; i++) if (!list[i].dated && list[i - 1].dated) Object.assign(list[i], { date: list[i - 1].date, dated: true });
  return list;
}

function splitRun(seg, learned) {
  const { rest, date } = takeDate(seg);
  const strong = rest.filter((x) => isAmount(x) && (x.cur || x.strong));
  const bare = rest.filter((x) => isAmount(x) && (x.cur || x.strong || x.v >= 10));
  const cutWith = (amts) => {
    const first = rest.indexOf(amts[0]);
    const amountLast = meaningful(rest.slice(0, first));
    const out = [];
    if (amountLast) {
      let from = 0;
      for (const a of amts) {
        let to = rest.indexOf(a) + 1;
        while (rest[to] && CURRENCY.has(rest[to].w) && rest[to].w !== "৳") to++;
        out.push(rest.slice(from, to));
        from = to;
      }
      out[out.length - 1].push(...rest.slice(from));
    } else {
      amts.forEach((a, i) => out.push(rest.slice(i ? rest.indexOf(a) : 0, amts[i + 1] ? rest.indexOf(amts[i + 1]) : undefined)));
    }
    return out;
  };
  let parts = null;
  // Not everyone says "taka" after every amount, so try all amounts first and keep that if every part makes sense.
  if (bare.length > 1) {
    const p = cutWith(bare);
    if (p.every((x) => guessCategory(x.filter((k) => k.v === undefined).map((k) => k.w).join(" "), learned) !== "other")) parts = p;
  }
  if (!parts && strong.length > 1) parts = cutWith(strong);
  if (!parts || parts.some((p) => !meaningful(p))) return [seg];
  if (date) {
    const [y, m, d] = date.split("-").map(Number);
    parts = parts.map((p) => [...p, { raw: "", w: "", dmy: [d, m - 1, y] }]);
  }
  return parts;
}

// ---------- questions ----------
/** "how much on food this month?", "can I buy a 5000 phone?", "এই মাসে খাবারে কত খরচ" */
export function parseQuestion(text, learned = {}) {
  const low = ` ${latinDigits(nf(text)).toLowerCase().replace(/[?!.,]/g, " ").replace(/\s+/g, " ")} `;
  const T = (list) => list.some((x) => low.includes(nf(x)));
  const toks = tokenize(text);
  if (T([" can i buy", " can i afford", " can i spend", " afford ", "kinte par", "কিনতে পার", "খরচ করতে পার", "khoroch korte par"])) {
    return { type: "afford", amount: pickAmount(toks)?.v || 0 };
  }
  const asks = T([" how much", " koto ", " কত", " who owes", " what did i", "price of", " ke amake", " কে "]) || /\?\s*$/.test(text);
  if (!asks) return null;
  if (T([" owe", " dhar", " ধার", " pabo ", " পাবো", " পাব ", " পাবে"])) return { type: "dues" };
  if (T([" price", " dam ", " দাম"])) {
    const drop = setOf("price of the what is was last how much koto dam দাম কত ছিল ছিলো er এর");
    return { type: "price", item: textWords(low).filter((w) => !drop.has(w)).map((w) => w.replace(/(ের|র)$/, "")).join(" ") };
  }
  if (T([" left", " can i ", " have i got", " baki", " বাকি", " ache ", " আছে", " safe"])) return { type: "left" };
  let period = "month";
  if (T([" today", " aj ", " ajke ", " আজ"])) period = "today";
  else if (T([" yesterday", " gotokal", " গতকাল"])) period = "yesterday";
  else if (T([" week", " shoptah", " সপ্তাহ"])) period = "week";
  else if (T([" last month", " goto mas", " গত মাস"])) period = "lastMonth";
  else if (T([" year", " bochor", " বছর"])) period = "year";
  const income = T([" earn", " income", " paid me", " আয়", " ay "]);
  const cat = guessCategory(low.replace(/ (how much|month|bill) /g, " "), learned);
  return { type: income ? "earned" : "spent", period, category: cat === "other" ? null : cat };
}

// ---------- wallet and bank SMS ----------
const OPENERS = /(?:You have received|Money Received|Cash ?Out\b|Cash ?In\b|Payment\b|Send Money|Sent Money|You have sent|Mobile Recharge|Recharge\b|Bill (?:Pay|successfully)|Add Money|Dear (?:Customer|Sir)|Cash WD|BDT\s?[\d,.]+ (?:purchased|spent)|Tk\.?\s?[\d,.]+ (?:purchased|spent|debited|credited)|Your A\/C)/gi;
const MONEY = "(?:Tk\\.?|BDT|৳)\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)";
const clean = (s) => num(String(s).replace(/,/g, "").replace(/\.$/, ""));
export const looksLikeSMS = (text) => {
  const s = latinDigits(text);
  return /(Trx|Txn)\s?(ID|No)?\s*:?\s*[A-Z0-9]{6,}/i.test(s) || (/(Tk\.?|BDT)\s*[\d,]/i.test(s) && /(Balance|\bBal\b|C\/B)/i.test(s));
};

export function parseSMS(text, learned = {}) {
  const s = latinDigits(text).replace(/\r/g, "");
  const starts = [...s.matchAll(OPENERS)].map((m) => m.index);
  if (!starts.length || starts[0] > 0) starts.unshift(0);
  const raw = starts.map((a, i) => s.slice(a, starts[i + 1]));
  // An opener phrase inside a message ("... Payment ...") is not a new message: glue until each has its own ID or balance.
  const msgs = [];
  const complete = (x) => looksLikeSMS(x) && new RegExp(MONEY, "i").test(x);
  for (const r of raw) {
    const prev = msgs.length - 1;
    if (prev < 0 || complete(msgs[prev])) msgs.push(r);
    else if (prev > 0 && complete(r)) msgs[prev - 1] += msgs.splice(prev, 1, r)[0]; // small print after a finished message
    else msgs[prev] += r;
  }
  return msgs.map((m) => oneSMS(m, learned)).filter(Boolean);
}

function smsDate(s) {
  let m = s.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})/);
  let y, mo, d;
  if (m) [d, mo, y] = [+m[1], +m[2] - 1, +m[3]];
  else if ((m = s.match(/(\d{1,2})[- ]([A-Za-z]{3})[A-Za-z]*[- ,]+(\d{4}|\d{2})/)) && MONTHS[m[2].toLowerCase()] !== undefined) [d, mo, y] = [+m[1], MONTHS[m[2].toLowerCase()], +m[3]];
  else return null;
  if (y < 100) y += 2000;
  const dt = new Date(y, mo, d);
  return dt.getMonth() === mo && dt.getDate() === d ? toISO(dt) : null;
}

function oneSMS(msg, learned) {
  if (!looksLikeSMS(msg)) return null;
  const fee = clean(msg.match(/(?:Fee|Charge)\s*:?\s*(?:Tk\.?|BDT|৳)?\s*([\d,]+(?:\.\d+)?)/i)?.[1] || 0);
  const balance = msg.match(new RegExp(`(?:Balance|\\bBal|C\\/B)\\s*:?\\s*${MONEY}`, "i"))?.[1];
  const body = msg.replace(new RegExp(`(?:Balance|\\bBal|C\\/B|Fee|Charge|Comm|Commission)\\s*:?\\s*${MONEY}`, "gi"), " ");
  const amount = clean(body.match(new RegExp(MONEY, "i"))?.[1] || 0);
  if (!amount) return null;
  const trx = msg.match(/(?:Trx|Txn)\s?(?:ID|No)?\s*:?\s*([A-Z0-9]{6,})/i)?.[1]?.toUpperCase();
  const date = smsDate(msg);
  const has = (re) => re.test(body);
  const wallet = /rocket/i.test(msg) ? "Rocket" : /upay/i.test(msg) ? "Upay" : /nagad|uddokta|TxnID/i.test(msg) ? "Nagad" : trx && !/A\/C|card/i.test(msg) ? "bKash" : "Bank";
  const tidy = (x) => (x || "").replace(/\s+/g, " ").replace(/\s*(is )?successful.*$/i, "").replace(/[.,:]$/, "").trim().slice(0, 40);
  let to = tidy(body.replace(/(\d)to\b/g, "$1 to").match(/\b(?:to|Receiver|Uddokta|Merchant(?=\s*:)|at)\b\s*:?\s*([^\n.]*?)(?=\s+(?:is )?successful|\s+on\s+\d|\.|\n|$)/i)?.[1]);
  if (/^merchant$/i.test(to)) to = "";
  const from = tidy(body.match(/\b(?:from|Sender)\b\s*:?\s*([^\n.]+)/i)?.[1]);
  const base = { amount, fee, date: date || today(), guessedDate: !date, trx: trx || `B${amount}|${date || ""}|${balance || ""}`, wallet };
  if (has(/cash ?out/i) || has(/ATM|Cash WD|withdraw/i)) return { ...base, kind: "transfer", from: wallet, to: "Cash", note: "Cash out" };
  if (has(/cash ?in/i)) return { ...base, kind: "transfer", from: "Cash", to: wallet, note: "Cash in" };
  if (has(/add money/i)) return { ...base, kind: "transfer", from: "Bank", to: wallet, note: "Add money" };
  if (has(/received|credited|deposit/i)) return { ...base, kind: "income", note: from ? `From ${from}` : "Received" };
  if (has(/recharge/i)) return { ...base, kind: "expense", category: "bills", note: "Mobile recharge" };
  if (has(/bill/i)) return { ...base, kind: "expense", category: "bills", note: to ? `Bill: ${to}` : "Bill" };
  if (has(/send money|sent/i)) return { ...base, kind: "expense", category: "other", note: to ? `Sent to ${to}` : "Send money" };
  if (has(/payment|purchased|spent|debited/i)) return { ...base, kind: "expense", category: guessCategory(to, learned), note: to || "Payment" };
  return null;
}
