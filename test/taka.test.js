import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// A tiny localStorage so the saving code can run in Node.
const box = new Map();
let full = false;
globalThis.localStorage = {
  getItem: (k) => (box.has(k) ? box.get(k) : null),
  setItem: (k, v) => {
    if (full) throw new Error("QuotaExceededError");
    box.set(k, String(v));
  },
  removeItem: (k) => box.delete(k),
  key: (i) => [...box.keys()][i] ?? null,
  get length() {
    return box.size;
  },
};

const lib = await import("../src/lib.js");
const { parseEntries, parseQuestion, parseSMS, looksLikeSMS } = await import("../src/parse.js");
const plan = await import("../src/plan.js");
const { BN } = await import("../src/bn.js");
const { setLang } = await import("../src/i18n.js");
const { toCSV } = await import("../src/files.js");
const { usedKeys } = await import("./keys.js");

const KEY = "simple-money.v1";
const today = lib.today();
beforeEach(() => {
  box.clear();
  full = false;
});

// What the app saved before any of the newer features existed.
const OLD = {
  version: 1,
  onboarded: true,
  settings: { currency: "BDT", digits: "latin", startingBalance: 5000, savingsGoal: 90000, budget: { mode: "percent", fixedAmount: 25000, percent: 50, spreadMonths: 1, min: "", max: "40000" } },
  accounts: [{ id: "a1", name: "bKash", opening: 1000 }],
  income: [{ id: "i1", amount: 20000, source: "Client", date: "2026-09-02", accountId: "a1", budgetPct: 50, spreadMonths: 1 }],
  expenses: [
    { id: "e1", amount: 250, category: "food", note: "lunch", date: "2026-09-03", accountId: "a1" },
    { id: "e2", amount: 60, category: "transport", note: "rickshaw", date: "2026-09-03", accountId: null },
  ],
  savings: [{ id: "s1", amount: 3000, note: "", date: "2026-09-04" }],
  learned: { lunch: "food" },
};

test("data saved by the old version loads with every entry unchanged", () => {
  box.set(KEY, JSON.stringify(OLD));
  const s = lib.loadState();
  for (const k of ["accounts", "income", "expenses", "savings"]) assert.deepEqual(s[k], OLD[k], k);
  assert.deepEqual(s.settings.budget, OLD.settings.budget);
  assert.equal(s.settings.savingsGoal, 90000);
  assert.equal(lib.totals(s).available, 5000 + 20000 - 310 - 3000);
  assert.equal(lib.accountBalance(s, s.accounts[0]), 1000 + 20000 - 250);
  assert.equal(lib.saveState(s), true);
  const again = JSON.parse(box.get(KEY));
  for (const k of ["accounts", "income", "expenses", "savings"]) assert.deepEqual(again[k], OLD[k], k);
});

test("damaged data is kept, not overwritten", () => {
  box.set(KEY, '{"version":1,"expenses":[{"id"');
  lib.loadState();
  lib.saveState(lib.defaultState());
  assert.ok([...box].some(([k, v]) => k.startsWith(`${KEY}.damaged`) && v === '{"version":1,"expenses":[{"id"'));
});

test("a full or blocked browser store is reported", () => {
  full = true;
  assert.equal(lib.saveState(lib.defaultState()), false);
});

test("a broken backup is refused, a good one comes back whole", () => {
  assert.throws(() => lib.readBackup('{"version":1,"settings":{}}'));
  assert.throws(() => lib.readBackup("hello"));
  assert.deepEqual(lib.readBackup(JSON.stringify(OLD)).expenses, OLD.expenses);
});

const short = (text) => parseEntries(text).map((e) => [e.kind, e.amount, e.category]);
test("one sentence can hold several entries, in English and Bangla", () => {
  assert.deepEqual(short("lunch 250, rickshaw 60 and coffee 120"), [["expense", 250, "food"], ["expense", 60, "transport"], ["expense", 120, "food"]]);
  assert.deepEqual(short("দুপুরের খাবার ২৫০ টাকা রিকশা ৬০ টাকা চা ২০ টাকা"), [["expense", 250, "food"], ["expense", 60, "transport"], ["expense", 20, "food"]]);
  assert.deepEqual(short("আজকে বাজারে পাঁচশো টাকা আর রিকশায় পঞ্চাশ টাকা খরচ করলাম"), [["expense", 500, "groceries"], ["expense", 50, "transport"]]);
  assert.deepEqual(short("দুপুরের খাবার ২৫০ টাকা রিকশা ৬০ টাকা চাল ৫ কেজি ৪৫০").map((x) => x[1]), [250, 60, 450]);
  assert.deepEqual(short("lunch 250 taka rickshaw 60 taka tea 20").map((x) => x[1]), [250, 60, 20]);
  assert.deepEqual(short("rice and fish 800"), [["expense", 800, "groceries"]]);
});
test("amounts the old version read wrongly", () => {
  assert.equal(parseEntries("5kg rice 400")[0].amount, 400);
  assert.equal(parseEntries("2 lakh rent")[0].amount, 200000);
  assert.equal(parseEntries("১০০ lunch")[0].amount, 100);
  assert.equal(parseEntries("salary to maid 3000")[0].kind, "expense");
  assert.equal(parseEntries("got salary 50000")[0].kind, "income");
  assert.equal(parseEntries("dinner 400")[0].date, today);
  assert.equal(parseEntries("yesterday dinner 400")[0].date, plan.addDays(today, -1));
});
test("dhar and questions are recognised", () => {
  const [a] = parseEntries("রহিমকে ৫০০ টাকা ধার দিলাম");
  assert.deepEqual([a.kind, a.amount], ["lent", 500]);
  assert.equal(parseEntries("borrowed 1000 from karim")[0].kind, "borrowed");
  assert.equal(parseEntries("rahim returned 300")[0].kind, "repay");
  assert.ok(parseQuestion("can I buy shoes for 2500?"));
  assert.ok(parseQuestion("এই মাসে খাবারে কত খরচ"));
  assert.equal(parseQuestion("lunch 250"), null);
});

const SMS = `Cash Out Tk 500.0 to 01XXXXXXXXX successful. Fee Tk 9.25. Balance Tk 100. TrxID DK563YZW8E at 05/11/2026 23:07. Priyo Cash Out fee is lower.
You have received Tk 200.00 from 01XXXXXXXXX. Ref 0. Fee Tk 0.00. Balance Tk 212.74. TrxID DK593YKJET at 05/11/2026 22:56`;
test("wallet messages: cash out is a move plus a fee, and is never added twice", () => {
  assert.ok(looksLikeSMS(SMS));
  const s0 = lib.normalize(OLD);
  const list = plan.smsToEntries(s0, parseSMS(SMS));
  assert.equal(list.length, 2);
  const { state } = plan.applyEntries(s0, list.flatMap((x) => x.entries));
  assert.equal(lib.sum(state.expenses) - 310, 9.25);
  assert.equal(lib.totals(state).available, lib.totals(s0).available - 9.25 + 200);
  assert.ok(plan.smsToEntries(state, parseSMS(SMS)).every((x) => x.dup));
});

test("dhar changes the balance but not spending, and undo removes it", () => {
  const s0 = lib.normalize(OLD);
  const { state, ids } = plan.applyEntries(s0, [{ kind: "lent", amount: 500, person: "Rahim", date: today }]);
  assert.equal(lib.totals(state).available, lib.totals(s0).available - 500);
  assert.equal(state.expenses.length, s0.expenses.length);
  assert.equal(lib.totals(plan.removeIds(state, ids)).available, lib.totals(s0).available);
});

test("safe to spend never counts money that has not arrived", () => {
  const s = lib.sampleState();
  const safe = plan.safeToSpend(s);
  const more = { ...s, expected: s.expected.map((x) => ({ ...x, amount: x.amount * 10 })) };
  assert.ok(safe.perDay > 0);
  assert.equal(plan.safeToSpend(more).free, safe.free);
});

test("CSV keeps commas and stops formulas", () => {
  const s = lib.normalize({ ...OLD, expenses: [{ ...OLD.expenses[0], note: "=SUM(A1), tea" }] });
  assert.match(toCSV(s), /"'=SUM\(A1\), tea"/);
});

test("every text in the app has Bangla, with the same blanks to fill", () => {
  const blanks = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
  assert.deepEqual(usedKeys().filter((k) => !BN[k]), []);
  assert.deepEqual(lib.CATEGORIES.filter((c) => !BN[c.name]), []);
  assert.deepEqual(Object.keys(BN).filter((k) => blanks(k) !== blanks(BN[k])), []);
  setLang("en");
});
