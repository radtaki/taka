// Core data + money logic. No React in here, so it is easy to test or reuse.

import { getLang, t } from "./i18n.js";

export const STORAGE_KEY = "simple-money.v1";

export const CURRENCIES = [
  { code: "BDT", symbol: "৳", locale: "en-IN" },
  { code: "INR", symbol: "₹", locale: "en-IN" },
  { code: "USD", symbol: "$", locale: "en-US" },
  { code: "EUR", symbol: "€", locale: "en-IE" },
  { code: "GBP", symbol: "£", locale: "en-GB" },
  { code: "PKR", symbol: "Rs", locale: "en-IN" },
];

// Keyword lists drive the "type anything" quick add. First match wins.
export const CATEGORIES = [
  { id: "food", name: "Food & Dining", words: "lunch dinner breakfast food restaurant coffee tea cafe snack snacks pizza burger biryani kacchi foodpanda eat eating meal chicken fuchka juice dessert cake খাবার নাস্তা দুপুরের রাতের সকালের চা কফি বিরিয়ানি কাচ্চি রেস্টুরেন্ট ফুচকা সিঙ্গারা পিজ্জা বার্গার মিষ্টি khabar nasta cha singara mishti" },
  { id: "groceries", name: "Groceries", words: "grocery groceries bazar bazaar vegetables veg rice fish meat milk egg eggs fruit fruits supermarket shwapno chaldal oil onion sugar bread butter biscuit cheese noodles soap shampoo detergent পাউরুটি বিস্কুট সাবান শ্যাম্পু বাজার চাল ডাল মাছ মাংস মুরগি ডিম দুধ সবজি তেল পেঁয়াজ আলু চিনি ফল মুদি chal dal mach mangsho murgi dim dudh shobji tel peyaj alu chini potato chicken beef lentil flour atta আটা মরিচ রসুন" },
  { id: "transport", name: "Transport", words: "uber pathao rickshaw cng bus taxi fuel petrol octane diesel train metro fare ride bike parking toll obhai flight car রিকশা রিক্সা সিএনজি বাস ট্রেন মেট্রো ভাড়া উবার পাঠাও তেলের পেট্রোল লঞ্চ riksha bhara vara launch leguna লেগুনা" },
  { id: "bills", name: "Bills", words: "electricity electric bill bills internet wifi phone mobile recharge gas water flexiload utility utilities netbill বিদ্যুৎ বিল ইন্টারনেট ওয়াইফাই গ্যাস পানি মোবাইল রিচার্জ ফ্লেক্সিলোড biddut desco dpdc wasa titas" },
  { id: "home", name: "Rent & Home", words: "rent maid house home furniture repair cleaning landlord বাসা বাসাভাড়া বুয়া দারোয়ান bua basa darwan ghor cook গৃহকর্মী" },
  { id: "shopping", name: "Shopping", words: "clothes shirt tshirt pants shoes dress daraz amazon shopping bag watch gadget headphones panjabi saree কাপড় জামা জুতা শার্ট প্যান্ট শাড়ি পাঞ্জাবি শপিং দারাজ jama juta kapor" },
  { id: "health", name: "Health", words: "medicine medicines doctor pharmacy hospital clinic gym checkup dentist medical test ঔষধ ওষুধ ডাক্তার হাসপাতাল ফার্মেসি টেস্ট oshudh osudh daktar" },
  { id: "fun", name: "Fun & Travel", words: "movie cinema netflix spotify game games concert subscription youtube party outing trip travel hotel tour সিনেমা ঘুরতে বেড়াতে আড্ডা ghurte adda" },
  { id: "education", name: "Education", words: "book books course tuition school college university class exam fee fees udemy stationery বই স্কুল কলেজ কোচিং টিউশন ফি খাতা পরীক্ষা boi coaching khata" },
  { id: "family", name: "Family & Gifts", words: "gift gifts family mom dad mother father donation charity zakat wedding eid sadaqah মা বাবা আম্মু আব্বু ভাই বোন উপহার ঈদ যাকাত দান সদকা ammu abbu jakat salami সালামি" },
  { id: "fees", name: "Mobile money fees", words: "cashout charge ক্যাশআউট চার্জ" },
  { id: "other", name: "Other", words: "" },
];
export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
const BUILT_IN = [...CATEGORIES];

/** Adds the person's own categories to the shared list (just before "Other"). */
export function syncCategories(custom = []) {
  const mine = custom.map((c) => ({ id: c.id, name: c.name, words: c.words || "", custom: true }));
  CATEGORIES.splice(0, CATEGORIES.length, ...mine, ...BUILT_IN);
  for (const k of Object.keys(CATEGORY_BY_ID)) delete CATEGORY_BY_ID[k];
  for (const c of CATEGORIES) CATEGORY_BY_ID[c.id] = c;
}

// ---------- dates ----------
const dateLocale = () => (getLang() === "bn" ? "bn-BD" : "en-US");
const pad = (n) => String(n).padStart(2, "0");
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const validDate = (iso) => typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso);
export const today = () => toISO(new Date());
export const monthKey = (iso) => String(iso || "").slice(0, 7);
export const currentMonth = () => monthKey(today());
export const monthIndex = (key) => {
  const [y, m] = key.split("-").map(Number);
  return y * 12 + (m - 1);
};
export const keyFromIndex = (i) => `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
export const addMonths = (key, n) => keyFromIndex(monthIndex(key) + n);
export const monthLabel = (key, short = false) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(dateLocale(), short ? { month: "short" } : { month: "long", year: "numeric" });
};
export const daysInMonth = (key) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m, 0).getDate();
};
export const dayLabel = (iso) => {
  if (!validDate(iso)) return t("No date");
  if (iso === today()) return t("Today");
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (iso === toISO(y)) return t("Yesterday");
  const [yy, mm, dd] = iso.split("-").map(Number);
  return new Date(yy, mm - 1, dd).toLocaleDateString(dateLocale(), { weekday: "short", month: "short", day: "numeric" });
};

// ---------- money ----------
export const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export function makeFormatter(code, digits = "latin", hidden = false) {
  const cur = CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
  const locale = digits === "bangla" ? "bn-BD" : cur.locale;
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, minimumFractionDigits: 0 });
  const fmt = (n, { sign = false } = {}) => {
    if (hidden) return `${cur.symbol}••••`;
    const v = Math.round((Number(n) || 0) * 100) / 100;
    const s = `${cur.symbol}${nf.format(Math.abs(v))}`;
    if (v < 0) return `−${s}`;
    return sign && v > 0 ? `+${s}` : s;
  };
  fmt.symbol = cur.symbol;
  fmt.bangla = digits === "bangla";
  fmt.digit = (n) => (digits === "bangla" ? String(n).replace(/\d/g, (d) => BN_DIGITS[d]) : String(n));
  return fmt;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[০-৯]/g, (d) => BN_DIGITS.indexOf(d)).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const sum = (arr, f = (x) => x.amount) => arr.reduce((a, x) => a + f(x), 0);

// ---------- state ----------
export const defaultState = () => ({
  version: 1,
  onboarded: false,
  isSample: false,
  settings: {
    currency: "BDT",
    startingBalance: 0,
    budget: {
      mode: "percent", // "fixed" | "percent"
      fixedAmount: 30000,
      percent: 50,
      spreadMonths: 1,
      min: "",
      max: "",
    },
    savingsGoal: "",
    digits: "latin",
    lang: "en",
    voiceLang: "bn-BD",
    voiceAuto: true,
    hidden: false,
    feeRates: null,
    zakat: null,
  },
  expenses: [],
  income: [],
  savings: [],
  accounts: [],
  learned: {},
  // Added later. Older saved data simply starts with these empty.
  transfers: [], // { id, amount, from, to, date, note, trx }
  loans: [], // { id, dir: "lent" | "borrowed", person, amount, date, due, note, before, repayments: [{ id, amount, date, accountId }] }
  bills: [], // { id, name, amount, category, day, accountId }. Paid months = expenses carrying billId + billMonth.
  expected: [], // { id, client, amount, due, note }. Money in = income carrying expectedId.
  plans: [], // { id, type: "dps" | "somiti", name, amount, day, start, count, turn, payout, paidBefore, closed }
  planEntries: [], // { id, planId, kind: "pay" | "receive", month, amount, date, accountId }
  goals: [], // { id, name, target, by }. Saved so far = savings carrying goalId.
  customCats: [],
  lastBackup: null,
});
const LISTS = ["expenses", "income", "savings", "accounts", "transfers", "loans", "bills", "expected", "plans", "planEntries", "goals", "customCats"];

/** Fills in anything missing. Never removes or rewrites an entry. */
export function normalize(parsed) {
  const base = defaultState();
  const p = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  const out = {
    ...base,
    ...p,
    settings: { ...base.settings, ...(p.settings || {}), budget: { ...base.settings.budget, ...(p.settings?.budget || {}) } },
    learned: p.learned && typeof p.learned === "object" ? p.learned : {},
  };
  for (const k of LISTS) if (!Array.isArray(out[k])) out[k] = [];
  return out;
}
const damaged = (p) => !p || typeof p !== "object" || Array.isArray(p) || LISTS.some((k) => p[k] !== undefined && !Array.isArray(p[k]));

const SAFETY_KEY = `${STORAGE_KEY}.safety`;
const DAMAGED_KEY = `${STORAGE_KEY}.damaged`;
let lastRaw = null; // what this tab last read or wrote, to notice changes from another tab

export const loadProblem = { damaged: false };
export function loadState() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    lastRaw = raw;
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (damaged(parsed)) throw new Error("damaged");
    return normalize(parsed);
  } catch {
    if (raw) {
      // Unreadable: keep an untouched copy before anything new is saved.
      loadProblem.damaged = true;
      try {
        localStorage.setItem(`${DAMAGED_KEY}.${Date.now()}`, raw);
        lastRaw = raw;
      } catch {
        loadProblem.blockSave = true; // no room for a copy, so never overwrite the original
      }
      try {
        return normalize(JSON.parse(raw));
      } catch {
        /* not JSON at all */
      }
    }
    return defaultState();
  }
}
export function damagedCopies() {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(DAMAGED_KEY)).map((k) => localStorage.getItem(k));
  } catch {
    return [];
  }
}

/** Returns false when the browser refused, so the app can say so. */
export function saveState(state) {
  if (loadProblem.blockSave) return false;
  try {
    const raw = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, raw);
    lastRaw = raw;
    return true;
  } catch {
    return false;
  }
}

/** The saved data if another tab changed it since this tab last looked, else null. */
export function changedElsewhere() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw || raw === lastRaw) return null;
    const parsed = JSON.parse(raw);
    if (damaged(parsed)) return null;
    lastRaw = raw;
    return normalize(parsed);
  } catch {
    return null;
  }
}

// ---------- safety copies: made before anything replaces all data ----------
export const entryCount = (s) => LISTS.reduce((a, k) => a + (Array.isArray(s?.[k]) ? s[k].length : 0), 0);
export function safetyCopies() {
  try {
    const l = JSON.parse(localStorage.getItem(SAFETY_KEY) || "[]");
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}
/** true when the copy is stored (or there was nothing to keep). */
export function keepSafetyCopy(state, reason) {
  if (!entryCount(state)) return true;
  const list = [{ at: Date.now(), reason, sample: !!state.isSample, state }, ...safetyCopies()];
  // Real data is never pushed out by sample data. Keep the 5 newest real copies and 1 sample copy.
  const real = list.filter((c) => !c.sample).slice(0, 5);
  const sample = list.filter((c) => c.sample).slice(0, 1);
  try {
    localStorage.setItem(SAFETY_KEY, JSON.stringify([...real, ...sample].sort((a, b) => b.at - a.at)));
    return true;
  } catch {
    return false;
  }
}
export function clearSafetyCopies() {
  try {
    localStorage.removeItem(SAFETY_KEY);
    Object.keys(localStorage).filter((k) => k.startsWith(DAMAGED_KEY)).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

/** Reads a backup file. Throws if it is not one. */
export function readBackup(text) {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.expenses) || damaged(data)) throw new Error("not a backup");
  for (const k of ["expenses", "income", "savings"]) {
    if ((data[k] || []).some((x) => !x || typeof x !== "object" || !Number.isFinite(Number(x.amount)))) throw new Error("not a backup");
  }
  const s = normalize(data);
  for (const k of LISTS) s[k] = s[k].map((x) => ({ ...x, id: x.id || uid(), ...(x.amount !== undefined ? { amount: Number(x.amount) } : {}) }));
  return { ...s, onboarded: true };
}

// ---------- totals ----------
export const inMonth = (list, key) => list.filter((x) => monthKey(x.date) === key);

export const loanPaid = (l) => sum(l.repayments || []);
export const loanLeft = (l) => Math.max(0, l.amount - loanPaid(l));
/** Effect of dhar on your cash. "before" = it happened before you set up Taka, so only repayments move money. */
const loanCash = (l) => {
  const s = l.dir === "lent" ? -1 : 1;
  return (l.before ? 0 : s * l.amount) - s * loanPaid(l);
};
const planCash = (e) => (e.kind === "receive" ? e.amount : -e.amount);

export function totals(state) {
  const income = sum(state.income);
  const spent = sum(state.expenses);
  const saved = sum(state.savings);
  const dhar = sum(state.loans, loanCash);
  const plans = sum(state.planEntries, planCash);
  const available = num(state.settings.startingBalance) + income - spent - saved + dhar + plans;
  const owedToMe = sum(state.loans.filter((l) => l.dir === "lent"), loanLeft);
  const iOwe = sum(state.loans.filter((l) => l.dir === "borrowed"), loanLeft);
  return { income, spent, saved, available, owedToMe, iOwe, inPlans: Math.max(0, -plans) };
}

export function accountBalance(state, acc) {
  const at = (l) => l.filter((x) => x.accountId === acc.id);
  let b = num(acc.opening) + sum(at(state.income)) - sum(at(state.expenses));
  b += sum(at(state.planEntries), planCash);
  for (const x of state.transfers) b += (x.to === acc.id ? x.amount : 0) - (x.from === acc.id ? x.amount : 0);
  for (const l of state.loans) {
    const s = l.dir === "lent" ? -1 : 1;
    if (l.accountId === acc.id && !l.before) b += s * l.amount;
    b -= s * sum(at(l.repayments || []));
  }
  return b;
}

export function byCategory(expenses) {
  const map = {};
  for (const e of expenses) map[e.category] = (map[e.category] || 0) + e.amount;
  return Object.entries(map)
    .map(([id, amount]) => ({ id, amount, cat: CATEGORY_BY_ID[id] || CATEGORY_BY_ID.other }))
    .sort((a, b) => b.amount - a.amount);
}

// ---------- budget ----------
/**
 * Budget for one month.
 * fixed:   the same amount every month.
 * percent: every income adds (amount × its %) to the budget, optionally spread
 *          over N months, then clamped to the optional floor / cap.
 * Each income keeps the % and spread that were in force when it was added
 * (budgetPct / spread on the record), so changing the setting later does not
 * silently rewrite past months.
 */
export function budgetFor(state, key) {
  const b = state.settings.budget;
  const spent = sum(inMonth(state.expenses, key));
  if (b.mode === "fixed") {
    const total = num(b.fixedAmount);
    return { mode: "fixed", total, raw: total, parts: [], spent, left: total - spent, capped: false, floored: false };
  }
  const mi = monthIndex(key);
  const parts = [];
  for (const inc of state.income) {
    if (!validDate(inc.date)) continue;
    const pct = inc.budgetPct ?? num(b.percent);
    const spread = Math.max(1, inc.spread ?? num(b.spreadMonths) ?? 1);
    if (!pct) continue;
    const offset = mi - monthIndex(monthKey(inc.date));
    if (offset < 0 || offset >= spread) continue;
    parts.push({ income: inc, share: (inc.amount * pct) / 100 / spread, pct, spread, offset });
  }
  const raw = sum(parts, (p) => p.share);
  let total = raw;
  const min = b.min === "" ? null : num(b.min);
  const max = b.max === "" ? null : num(b.max);
  let floored = false;
  let capped = false;
  if (min !== null && total < min) {
    total = min;
    floored = true;
  }
  if (max !== null && max > 0 && total > max) {
    total = max;
    capped = true;
  }
  return { mode: "percent", total, raw, parts, spent, left: total - spent, capped, floored, min, max };
}

export function budgetStatus(bud) {
  if (bud.total <= 0) return bud.spent > 0 ? "over" : "empty";
  const r = bud.spent / bud.total;
  if (r > 1) return "over";
  if (r >= 0.85) return "close";
  return "ok";
}

// ---------- sample data ----------
export function sampleState() {
  const s = defaultState();
  s.onboarded = true;
  s.isSample = true;
  s.settings.startingBalance = 20000;
  s.settings.budget = { mode: "percent", fixedAmount: 30000, percent: 50, spreadMonths: 2, min: "15000", max: "45000" };
  s.settings.savingsGoal = "150000";
  const accs = [
    { id: uid(), name: "Bank", opening: 18000 },
    { id: uid(), name: "bKash", opening: 4500 },
    { id: uid(), name: "Cash", opening: 2500 },
  ];
  s.accounts = accs;
  const cm = currentMonth();
  const dayIn = (key, d) => `${key}-${pad(Math.min(d, daysInMonth(key)))}`;
  const nowDay = new Date().getDate();
  // Sporadic freelance income: months ago, day, amount, source
  const inc = [
    [5, 4, 85000, "Logo project · Dhaka Bites"],
    [4, 21, 30000, "Website fixes"],
    [3, 2, 120000, "App design · Northwind"],
    [2, 27, 25000, "Social media posts"],
    [1, 9, 70000, "Brand identity · Kolpo"],
    [0, Math.max(1, nowDay - 6), 60000, "Landing page · Shohoz Trips"],
  ];
  for (const [ago, d, amount, source] of inc) {
    const key = addMonths(cm, -ago);
    s.income.push({ id: uid(), amount, source, date: dayIn(key, d), accountId: accs[ago % 2].id, budgetPct: 50, spread: 2 });
  }
  const exp = [
    ["Rent", "home", 9000, 1, 0],
    ["Groceries bazar", "groceries", 3200, 3, 2],
    ["Lunch with team", "food", 650, 5, 1],
    ["Pathao rides", "transport", 480, 6, 1],
    ["Internet bill", "bills", 1200, 7, 0],
    ["Mobile recharge", "bills", 300, 8, 1],
    ["Coffee", "food", 220, 9, 2],
    ["Medicine", "health", 860, 11, 2],
    ["Netflix", "fun", 650, 12, 0],
    ["Fish & vegetables", "groceries", 1850, 14, 2],
    ["Uber", "transport", 390, 15, 1],
    ["New shirt", "shopping", 1900, 16, 0],
    ["Dinner out", "food", 1450, 18, 1],
    ["Course on Udemy", "education", 1100, 20, 0],
    ["Gift for mom", "family", 2500, 22, 1],
    ["Electricity", "bills", 1650, 24, 0],
  ];
  for (let ago = 5; ago >= 0; ago--) {
    const key = addMonths(cm, -ago);
    const jitter = 0.75 + ((ago * 37) % 50) / 100;
    for (const [note, category, amount, d, acc] of exp) {
      if (ago === 0 && d > nowDay) continue;
      if ((d + ago) % 5 === 0 && category !== "home") continue; // vary month to month
      s.expenses.push({ id: uid(), amount: Math.round((amount * jitter) / 10) * 10, category, note, date: dayIn(key, d), accountId: accs[acc].id });
    }
  }
  const sv = [
    [5, 6, 8000, "From logo project"],
    [3, 4, 20000, "Big month, put some away"],
    [1, 10, 12000, ""],
    [1, 25, -3000, "Laptop repair"],
  ];
  for (const [ago, d, amount, note] of sv) s.savings.push({ id: uid(), amount, note, date: dayIn(addMonths(cm, -ago), d) });
  // Newer features, so every screen has something to look at.
  const soon = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return toISO(d);
  };
  const [bank, bkash, cash] = accs;
  s.transfers = [
    { id: uid(), amount: 30000, from: bank.id, to: cash.id, date: dayIn(addMonths(cm, -3), 5), note: "ATM" },
    { id: uid(), amount: 10000, from: bkash.id, to: cash.id, date: dayIn(addMonths(cm, -1), 12), note: "Cash out" },
  ];
  s.expenses.push({ id: uid(), amount: 185, category: "fees", note: "Cash out fee", date: dayIn(addMonths(cm, -1), 12), accountId: bkash.id });
  const rice = [[4, 350, 5], [2, 365, 5], [1, 390, 5]];
  for (const [ago, amount, n] of rice) s.expenses.push({ id: uid(), amount, category: "groceries", note: "Rice", qty: { n, unit: "kg" }, date: dayIn(addMonths(cm, -ago), 13), accountId: cash.id });
  s.expenses.push({ id: uid(), amount: 150, category: "groceries", note: "Eggs", qty: { n: 12, unit: "pc" }, date: dayIn(addMonths(cm, -1), 4), accountId: cash.id });
  const last = Math.min(28, nowDay + 3);
  s.bills = [
    { id: uid(), name: "Internet", amount: 1200, category: "bills", day: last, accountId: bank.id },
    { id: uid(), name: "Maid", amount: 3000, category: "home", day: 28, accountId: cash.id },
  ];
  s.loans = [
    { id: uid(), dir: "lent", person: "Rahim", amount: 5000, date: soon(-20), due: soon(4), note: "", before: false, repayments: [{ id: uid(), amount: 2000, date: soon(-6), accountId: null }] },
    { id: uid(), dir: "borrowed", person: "Bhaiya", amount: 3000, date: soon(-12), due: "", note: "", before: false, repayments: [] },
  ];
  const paidLate = uid();
  s.expected = [
    { id: paidLate, client: "Kolpo", amount: 70000, due: dayIn(addMonths(cm, -1), 3), note: "Brand identity" },
    { id: uid(), client: "Kolpo", amount: 25000, due: soon(12), note: "Packaging" },
    { id: uid(), client: "Northwind", amount: 18000, due: soon(-5), note: "App icons" },
  ];
  s.income.find((x) => x.source.includes("Kolpo")).expectedId = paidLate;
  const dps = uid(), som = uid();
  s.plans = [
    { id: dps, type: "dps", name: "Bank DPS", amount: 2000, day: 10, start: addMonths(cm, -2), count: 36, paidBefore: 0 },
    { id: som, type: "somiti", name: "Office somiti", amount: 1500, day: 25, start: addMonths(cm, -2), count: 10, turn: addMonths(cm, 2), payout: 15000, paidBefore: 0 },
  ];
  for (const [planId, amount, d] of [[dps, 2000, 10], [som, 1500, 25]])
    for (const ago of [2, 1]) s.planEntries.push({ id: uid(), planId, kind: "pay", month: addMonths(cm, -ago), amount, date: dayIn(addMonths(cm, -ago), d), accountId: null });
  const goal = uid();
  s.goals = [{ id: goal, name: "Eid shopping", target: 20000, by: soon(75) }];
  s.savings.push({ id: uid(), amount: 5000, note: "Eid shopping", goalId: goal, date: dayIn(addMonths(cm, -1), 11) });
  return s;
}
