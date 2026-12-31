// Everything that looks ahead: what is due, what is safe to spend, prices, goals, answers.
import {
  CATEGORY_BY_ID, addMonths, currentMonth, monthKey, monthIndex, daysInMonth, today, toISO, validDate, sum, uid, num, totals, budgetFor,
  inMonth, byCategory, loanLeft, monthLabel, dayLabel,
} from "./lib.js";
import { nf, learnFrom } from "./parse.js";
import { t } from "./i18n.js";

export const addDays = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return toISO(new Date(y, m - 1, d + n));
};
export const daysBetween = (a, b) => {
  const u = (s) => Date.UTC(...s.split("-").map((x, i) => Number(x) - (i === 1 ? 1 : 0)));
  return Math.round((u(b) - u(a)) / 864e5);
};
const dateIn = (key, day) => `${key}-${String(Math.min(Math.max(1, num(day) || 1), daysInMonth(key))).padStart(2, "0")}`;

// ---------- adding things (and taking them back) ----------
export const findAccount = (state, name) => {
  const n = String(name || "").toLowerCase();
  return state.accounts.find((a) => a.name.toLowerCase() === n) || state.accounts.find((a) => a.name.toLowerCase().includes(n)) || null;
};
export const openLoan = (state, dir, person) => {
  const p = nf(person || "").toLowerCase();
  const l = state.loans.filter((x) => x.dir === dir && loanLeft(x) > 0);
  return (p && l.find((x) => nf(x.person).toLowerCase() === p)) || (p && l.find((x) => nf(x.person).toLowerCase().includes(p))) || (l.length === 1 && !p ? l[0] : null);
};

/** Adds parsed entries. Returns the new state and the ids, so Undo removes exactly those. */
export function applyEntries(state, entries, accountId = null) {
  let s = state;
  const ids = [];
  const b = s.settings.budget;
  for (const e of entries) {
    const id = uid();
    const base = { id, amount: e.amount, date: e.date, accountId: e.accountId !== undefined ? e.accountId : accountId };
    if (e.trx) base.trx = e.trx;
    if (e.kind === "income") {
      const pct = e.countsToBudget === false ? 0 : num(b.percent);
      const rec = { ...base, source: e.note || t("Income"), budgetPct: pct, spread: Math.max(1, num(b.spreadMonths) || 1) };
      if (e.expectedId) rec.expectedId = e.expectedId;
      s = { ...s, income: [rec, ...s.income] };
    } else if (e.kind === "lent" || e.kind === "borrowed") {
      s = { ...s, loans: [{ ...base, dir: e.kind, person: e.person || t("Someone"), due: e.due || "", note: e.note || "", before: !!e.before, repayments: [] }, ...s.loans] };
    } else if (e.kind === "repay") {
      const loan = s.loans.find((l) => l.id === e.loanId) || openLoan(s, e.dir, e.person);
      if (!loan) continue;
      s = { ...s, loans: s.loans.map((l) => (l.id === loan.id ? { ...l, repayments: [...(l.repayments || []), base] } : l)) };
    } else if (e.kind === "transfer") {
      const { accountId: _a, ...rest } = base;
      s = { ...s, transfers: [{ ...rest, from: e.from || null, to: e.to || null, note: e.note || "" }, ...s.transfers] };
    } else {
      const rec = { ...base, category: e.category || "other", note: e.note || CATEGORY_BY_ID[e.category]?.name || t("Expense") };
      if (e.qty) rec.qty = e.qty;
      if (e.billId) Object.assign(rec, { billId: e.billId, billMonth: e.billMonth });
      s = { ...s, expenses: [rec, ...s.expenses] };
      if (e.learn) s = { ...s, learned: learnFrom(s.learned, e.note, e.category) };
    }
    ids.push(id);
  }
  return { state: s, ids };
}
export function removeIds(state, ids) {
  const gone = new Set(ids);
  const out = { ...state };
  for (const k of ["expenses", "income", "savings", "transfers", "loans", "planEntries"]) out[k] = state[k].filter((x) => !gone.has(x.id));
  out.loans = out.loans.map((l) => ({ ...l, repayments: (l.repayments || []).filter((r) => !gone.has(r.id)) }));
  return out;
}

/** Wallet SMS -> entries. Moving your own money is a transfer; only the fee is spending. */
export function smsToEntries(state, list) {
  const seen = new Set([...state.expenses, ...state.income, ...state.transfers, ...state.loans, ...state.loans.flatMap((l) => l.repayments || [])].map((x) => x.trx).filter(Boolean));
  return list.map((m) => {
    const dup = seen.has(m.trx);
    seen.add(m.trx);
    const acc = findAccount(state, m.wallet);
    const entries = [];
    if (m.kind === "transfer") entries.push({ ...m, from: findAccount(state, m.from)?.id || null, to: findAccount(state, m.to)?.id || null, fromName: m.from, toName: m.to });
    else entries.push({ ...m, accountId: acc?.id || null });
    if (m.fee > 0) entries.push({ kind: "expense", amount: m.fee, category: "fees", note: t("{x} fee", { x: t(m.note === "Cash out" ? "Cash out" : m.wallet) }), date: m.date, accountId: acc?.id || null, trx: `${m.trx}-fee` });
    return { sms: m, dup, entries };
  });
}

// ---------- bills ----------
export const billPaid = (state, bill, key) => state.expenses.find((e) => e.billId === bill.id && e.billMonth === key);
export function billsDue(state, until) {
  const cm = currentMonth();
  const out = [];
  for (const b of state.bills) {
    for (let k = addMonths(cm, -1); k <= monthKey(until); k = addMonths(k, 1)) {
      if (b.start ? k < b.start : k < cm) continue;
      const date = dateIn(k, b.day);
      if (date <= until && !billPaid(state, b, k)) out.push({ type: "bill", id: `${b.id}${k}`, ref: b, month: k, date, amount: num(b.amount), title: b.name });
    }
  }
  return out;
}

// ---------- DPS and somiti ----------
export function planInfo(state, p) {
  const mine = state.planEntries.filter((e) => e.planId === p.id);
  const pays = mine.filter((e) => e.kind === "pay");
  const got = mine.find((e) => e.kind === "receive");
  const count = Math.max(0, num(p.count));
  const done = num(p.paidBefore) + pays.length;
  const end = count ? addMonths(p.start, Math.max(0, count - num(p.paidBefore) - 1)) : null;
  const unpaid = [];
  for (let k = p.start; k <= addMonths(currentMonth(), 3) && (!end || k <= end) && unpaid.length < 60; k = addMonths(k, 1)) if (!pays.some((e) => e.month === k)) unpaid.push(k);
  return { pays, got, count, done, end, unpaid, paidIn: num(p.paidBefore) * num(p.amount) + sum(pays) };
}
export function plansDue(state, until) {
  const out = [];
  for (const p of state.plans) {
    if (p.closed) continue;
    for (const k of planInfo(state, p).unpaid) {
      const date = dateIn(k, p.day);
      if (date <= until) out.push({ type: "plan", id: `${p.id}${k}`, ref: p, month: k, date, amount: num(p.amount), title: p.name });
    }
  }
  return out;
}

// ---------- money you are waiting for ----------
export const receivedFor = (state, x) => state.income.filter((i) => i.expectedId === x.id);
export const expectedLeft = (state, x) => (x.closed ? 0 : Math.max(0, num(x.amount) - sum(receivedFor(state, x))));
/** How late a client usually is, in days, from finished payments. null = no history. */
export function clientLateness(state, client) {
  const n = nf(client || "").toLowerCase().trim();
  const late = state.expected
    .filter((x) => nf(x.client).toLowerCase().trim() === n && validDate(x.due) && expectedLeft(state, x) === 0)
    .map((x) => receivedFor(state, x).map((i) => i.date).filter(validDate).sort().pop() && daysBetween(x.due, receivedFor(state, x).map((i) => i.date).sort().pop()))
    .filter((d) => d !== undefined && d !== false);
  return late.length ? Math.round(late.reduce((a, b) => a + b, 0) / late.length) : null;
}

/** Things that need money or attention soon, oldest first. */
export function comingUp(state, days = 14) {
  const until = addDays(today(), days);
  const out = [...billsDue(state, until), ...plansDue(state, until)];
  for (const l of state.loans) {
    if (validDate(l.due) && l.due <= until && loanLeft(l) > 0) out.push({ type: l.dir === "lent" ? "owed" : "owe", id: l.id, ref: l, date: l.due, amount: loanLeft(l), title: l.person });
  }
  for (const x of state.expected) {
    if (validDate(x.due) && x.due <= until && expectedLeft(state, x) > 0) out.push({ type: "expected", id: x.id, ref: x, date: x.due, amount: expectedLeft(state, x), title: x.client });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

// ---------- safe to spend ----------
/**
 * What you can spend per day until the next payment is likely to arrive.
 * Money you are only expecting is never counted. The date allows for how late that client usually pays.
 */
export function safeToSpend(state) {
  const now = today();
  const cm = currentMonth();
  const monthEnd = dateIn(cm, 31);
  const next = state.expected.filter((x) => validDate(x.due) && x.due >= now && expectedLeft(state, x) > 0).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  const late = next ? Math.min(45, Math.max(3, clientLateness(state, next.client) ?? 7)) : 0;
  const least = addDays(now, 6);
  let until = next ? addDays(next.due, late) : monthEnd;
  if (until < least) until = least;
  const days = daysBetween(now, until) + 1;
  const t_ = totals(state);
  const due = [
    ...billsDue(state, until),
    ...plansDue(state, until),
    ...state.loans.filter((l) => l.dir === "borrowed" && validDate(l.due) && l.due <= until && loanLeft(l) > 0).map((l) => ({ type: "owe", id: l.id, amount: loanLeft(l), title: l.person, date: l.due })),
  ];
  const reserved = sum(due);
  const free = t_.available - reserved;
  const byCash = free / days;
  const bud = budgetFor(state, cm);
  const monthDays = daysBetween(now, monthEnd) + 1;
  const billsLeft = sum(due.filter((d) => d.type === "bill" && d.date <= monthEnd));
  const byBudget = bud.total > 0 ? (bud.left - billsLeft) / monthDays : null;
  const limit = byBudget !== null && byBudget < byCash ? "budget" : "cash";
  const perDay = Math.max(0, limit === "budget" ? byBudget : byCash);
  return { perDay, limit, until, days, reserved, due, free, available: t_.available, next, late, monthDays, billsLeft };
}

/** How long today's money lasts if nothing else comes in. null until there is a week of history. */
export function runway(state) {
  const now = today();
  const dated = state.expenses.filter((e) => validDate(e.date) && e.date <= now);
  if (!dated.length) return null;
  const first = dated.reduce((a, e) => (e.date < a ? e.date : a), now);
  const span = Math.min(90, daysBetween(first, now) + 1);
  if (span < 7) return null;
  const from = addDays(now, 1 - span);
  const daily = sum(dated.filter((e) => e.date >= from && !e.billId)) / span;
  const monthly = sum(state.bills, (b) => num(b.amount)) + sum(state.plans.filter((p) => !p.closed && planInfo(state, p).unpaid.length), (p) => num(p.amount));
  const perDay = daily + monthly / 30.4;
  if (perDay <= 0) return null;
  const days = Math.max(0, Math.floor(totals(state).available / perDay));
  return { days, perDay, until: addDays(now, Math.min(days, 3650)) };
}

// ---------- bazar price memory ----------
const SAME = [
  ["rice", "chal", "চাল"], ["egg", "eggs", "dim", "ডিম"], ["potato", "potatoes", "alu", "আলু"], ["onion", "onions", "peyaj", "piyaj", "পেঁয়াজ"], ["fish", "mach", "মাছ"],
  ["chicken", "murgi", "মুরগি", "মুরগী"], ["beef", "gorur mangsho", "গরুর মাংস"], ["oil", "tel", "তেল", "soybean oil", "সয়াবিন তেল"], ["milk", "dudh", "দুধ"],
  ["lentil", "lentils", "dal", "ডাল"], ["sugar", "chini", "চিনি"], ["flour", "atta", "আটা"], ["garlic", "roshun", "রসুন"], ["ginger", "ada", "আদা"], ["tomato", "tomatoes", "টমেটো"],
].map((l) => l.map(nf));
export const itemKey = (note) => {
  const n = nf(note || "").toLowerCase().trim();
  return SAME.find((l) => l.includes(n))?.[0] || n;
};
export const unitPrice = (e) => (e.qty?.n > 0 ? e.amount / e.qty.n : null);
export function priceBook(state) {
  const map = {};
  for (const e of state.expenses) {
    if (!unitPrice(e) || !validDate(e.date)) continue;
    const k = `${itemKey(e.note)}|${e.qty.unit}`;
    (map[k] ||= { key: itemKey(e.note), unit: e.qty.unit, rows: [] }).rows.push({ id: e.id, date: e.date, price: unitPrice(e), note: e.note });
  }
  return Object.values(map)
    .map((x) => {
      const rows = x.rows.sort((a, b) => (a.date < b.date ? -1 : 1));
      const last = rows[rows.length - 1], first = rows[0];
      return { ...x, rows, name: last.note, last, first, low: Math.min(...rows.map((r) => r.price)), change: rows.length > 1 ? (last.price / first.price - 1) * 100 : null };
    })
    .sort((a, b) => (a.last.date < b.last.date ? 1 : -1));
}
export function priceHint(state, e) {
  const p = unitPrice(e);
  if (!p) return null;
  const rec = priceBook(state).find((x) => x.key === itemKey(e.note) && x.unit === e.qty.unit);
  const old = rec?.rows.filter((r) => r.id !== e.id).pop();
  return { price: p, unit: e.qty.unit, old, change: old ? (p / old.price - 1) * 100 : null };
}

// ---------- quick repeats ----------
export function frequent(state, max = 4) {
  const from = addDays(today(), -95);
  const map = {};
  for (const e of state.expenses) {
    if (!validDate(e.date) || e.date < from || e.billId || ["fees", "bills", "home"].includes(e.category) || e.qty) continue;
    const k = nf(e.note || "").toLowerCase();
    const m = (map[k] ||= { note: e.note, category: e.category, n: 0, date: "", amount: 0 });
    m.n++;
    if (e.date > m.date) Object.assign(m, { date: e.date, amount: e.amount, category: e.category, note: e.note });
  }
  return Object.values(map).filter((m) => m.n >= 3 && m.note).sort((a, b) => b.n - a.n).slice(0, max);
}

// ---------- mobile money fees ----------
// Published rates found in December 2026. They change, so every one can be edited in the app.
export const FEE_RATES = [
  { id: "bkash", name: "bKash agent", rate: 18.5 },
  { id: "bkashPriyo", name: "bKash Priyo agent", rate: 14.9 },
  { id: "nagadApp", name: "Nagad app", rate: 12.99 },
  { id: "nagadUssd", name: "Nagad *167#", rate: 15 },
];
export const feeRates = (state) => FEE_RATES.map((r) => ({ ...r, rate: state.settings.feeRates?.[r.id] ?? r.rate }));

// ---------- goals ----------
export function goalInfo(state, g) {
  const saved = sum(state.savings.filter((s) => s.goalId === g.id));
  const left = Math.max(0, num(g.target) - saved);
  const days = validDate(g.by) ? daysBetween(today(), g.by) : null;
  const months = days === null ? null : Math.max(1, Math.ceil(days / 30.4));
  return { saved, left, days, perMonth: months ? left / months : null, pct: num(g.target) > 0 ? Math.min(100, Math.max(0, (saved / num(g.target)) * 100)) : 0 };
}

/** Next Ramadan and Eids. Calculated, then moved a day because Bangladesh is usually a day after Saudi Arabia. The moon decides. */
export function festivals() {
  const f = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", timeZone: "UTC" });
  const want = { "9/1": "Ramadan", "10/1": "Eid-ul-Fitr", "12/10": "Eid-ul-Adha" };
  const out = [];
  const [y, m, d] = today().split("-").map(Number);
  for (let i = 0; i < 390 && out.length < 3; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const p = Object.fromEntries(f.formatToParts(dt).map((x) => [x.type, x.value]));
    const name = want[`${p.month}/${p.day}`];
    if (name && !out.some((o) => o.name === name)) out.push({ name, date: addDays(dt.toISOString().slice(0, 10), 1) });
  }
  const boishakh = `${m > 4 || (m === 4 && d > 14) ? y + 1 : y}-04-14`;
  return [...out, { name: "Pohela Boishakh", date: boishakh }].sort((a, b) => (a.date < b.date ? -1 : 1));
}

// ---------- zakat ----------
export function zakat(state, f) {
  const v = totals(state);
  const wealth = Math.max(0, v.available) + Math.max(0, v.saved) + v.inPlans + v.owedToMe + num(f.gold) + num(f.other);
  const net = Math.max(0, wealth - v.iOwe - num(f.debts));
  const nisab = num(f.silver) * 52.5; // 52.5 bhori (tola) of silver
  return { v, net, nisab, due: nisab > 0 && net >= nisab ? net * 0.025 : 0 };
}

// ---------- the month as a note ----------
export function monthStats(state, key) {
  const exp = inMonth(state.expenses, key);
  const bud = budgetFor(state, key);
  const cats = byCategory(exp);
  const income = sum(inMonth(state.income, key));
  const saved = sum(inMonth(state.savings, key));
  const spent = sum(exp);
  const daysGone = key === currentMonth() ? Number(today().slice(8)) : daysInMonth(key);
  const active = new Set(exp.map((e) => e.date)).size;
  return {
    key, spent, income, saved, entries: exp.length, free: Math.max(0, daysGone - active),
    used: bud.total > 0 ? (spent / bud.total) * 100 : null,
    savedPct: income > 0 && saved > 0 ? (saved / income) * 100 : null,
    top: cats[0] ? { ...cats[0], pct: (cats[0].amount / spent) * 100 } : null,
  };
}

// ---------- answers ----------
export function answer(state, q, fmt) {
  const monthLast = dateIn(currentMonth(), 31);
  const now = today();
  const cm = currentMonth();
  if (q.type === "afford") {
    if (!q.amount) return { title: t("Tell me the price too"), lines: [t("For example: can I buy shoes for 2500?")] };
    const a = safeToSpend(state);
    const next = { ...state, expenses: [{ id: "x", amount: q.amount, category: "other", date: now }, ...state.expenses] };
    const b = safeToSpend(next);
    const drop = a.perDay > 0 ? 1 - b.perDay / a.perDay : 1;
    const verdict = q.amount > a.free ? "no" : b.perDay <= 0 || drop > 0.5 ? "careful" : "yes";
    return {
      tone: verdict,
      title: { yes: t("Yes, you can"), careful: t("You can, but it will be tight"), no: t("Better to wait") }[verdict],
      lines: [
        verdict === "no" ? t("After bills and dues you have {x} free.", { x: fmt(Math.max(0, a.free)) }) : t("Your safe daily amount goes from {a} to {b}, until {d}.", { a: fmt(Math.floor(a.perDay)), b: fmt(Math.floor(b.perDay)), d: dayLabel(b.limit === "budget" ? monthLast : b.until) }),
      ],
    };
  }
  if (q.type === "left") {
    const s = safeToSpend(state);
    return { title: t("{x} a day is safe", { x: fmt(Math.floor(s.perDay)) }), lines: [t("You have {x}. {y} is set aside for what is due until {d}.", { x: fmt(s.available), y: fmt(s.reserved), d: dayLabel(s.until) })] };
  }
  if (q.type === "dues") {
    const v = totals(state);
    return {
      title: t("People owe you {x}", { x: fmt(v.owedToMe) }),
      lines: [...state.loans.filter((l) => l.dir === "lent" && loanLeft(l) > 0).map((l) => `${l.person}: ${fmt(loanLeft(l))}`), t("You owe {x}", { x: fmt(v.iOwe) })],
    };
  }
  if (q.type === "price") {
    const rec = priceBook(state).find((p) => p.key === itemKey(q.item));
    if (!rec) return { title: t("No price saved for that yet"), lines: [t("Add it with a weight, like “rice 5kg 400”, and Taka remembers the price.")] };
    return { title: t("{x} per {u}", { x: fmt(rec.last.price), u: t(rec.unit) }), lines: [t("{n} on {d}. Lowest you paid: {x}.", { n: rec.name, d: dayLabel(rec.last.date), x: fmt(rec.low) })] };
  }
  const ranges = {
    today: [now, now, t("Today")],
    yesterday: [addDays(now, -1), addDays(now, -1), t("Yesterday")],
    week: [addDays(now, -6), now, t("Last 7 days")],
    month: [`${cm}-01`, `${cm}-31`, monthLabel(cm)],
    lastMonth: [`${addMonths(cm, -1)}-01`, `${addMonths(cm, -1)}-31`, monthLabel(addMonths(cm, -1))],
    year: [`${now.slice(0, 4)}-01-01`, `${now.slice(0, 4)}-12-31`, now.slice(0, 4)],
  };
  const [a, b, label] = ranges[q.period];
  const list = (q.type === "earned" ? state.income : state.expenses).filter((e) => e.date >= a && e.date <= b && (!q.category || q.type === "earned" || e.category === q.category));
  const lines = [];
  if (q.type === "spent" && !q.category) for (const c of byCategory(list).slice(0, 3)) lines.push(`${t(c.cat.name)}: ${fmt(c.amount)}`);
  else lines.push(t("{n} entries", { n: fmt.digit(list.length) }));
  return { title: fmt(sum(list)), sub: [label, q.category && t(CATEGORY_BY_ID[q.category].name), q.type === "earned" ? t("earned") : t("spent")].filter(Boolean).join(" · "), lines };
}
export { monthIndex };
