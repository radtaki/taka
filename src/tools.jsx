// The "More" screens and the two planning cards on Home.
import React, { useEffect, useRef, useState } from "react";
import {
  Landmark, HandCoins, CalendarClock, Hourglass, Users, Moon, ShoppingBasket, Smartphone, Image as ImageIcon, Scale, Check, Trash2, ChevronLeft, Copy, MessageCircle, Share2,
} from "lucide-react";
import {
  CATEGORIES, accountBalance, addMonths, currentMonth, dayLabel, inMonth, loanLeft, loanPaid, monthLabel, num, sum, today, totals, uid, validDate,
} from "./lib.js";
import {
  addDays, billPaid, clientLateness, comingUp, daysBetween, expectedLeft, feeRates, festivals, goalInfo, planInfo, priceBook, receivedFor, runway, safeToSpend, zakat,
} from "./plan.js";
import { Field, Modal, MoneyInput, Empty } from "./ui.jsx";
import { Money, Guilloche } from "./visuals.jsx";
import { drawNote } from "./note.js";
import { shareFile } from "./files.js";
import { t, getLang } from "./i18n.js";

// ======================================================================
// Home: safe to spend + what is coming
// ======================================================================
export function SafeCard({ state, fmt, actions }) {
  const [open, setOpen] = useState(false);
  const s = safeToSpend(state);
  const run = runway(state);
  if (!state.income.length && !num(state.settings.startingBalance)) return null;
  const budgetSet = s.limit === "budget";
  return (
    <section className="card safe-card">
      <div className="safe-main">
        <div>
          <p className="label">{t("Safe to spend each day")}</p>
          <p className="big">
            <Money value={Math.floor(s.perDay)} fmt={fmt} />
          </p>
          <p className="muted small">
            {s.perDay <= 0
              ? s.free <= 0
                ? t("Everything you have is needed for what is due until {d}.", { d: dayLabel(s.until) })
                : t("Your budget for this month is used up.")
              : budgetSet
                ? t("From your budget, after bills still to pay, for the {n} days left this month.", { n: fmt.digit(s.monthDays) })
                : s.next
                  ? t("Lasts until {d}, when {c} has usually paid.", { d: dayLabel(s.until), c: s.next.client })
                  : t("Lasts until {d}.", { d: dayLabel(s.until) })}
          </p>
        </div>
        {run && (
          <div className="runway">
            <p className="label">{t("If nobody pays you")}</p>
            <p className="mid num">{run.days > 730 ? t("2 years +") : t("{n} days", { n: fmt.digit(run.days) })}</p>
            <p className="tiny muted">{t("is how long your money lasts")}</p>
          </div>
        )}
      </div>
      <button className="link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t("Hide the sums") : t("See how it is worked out")}
      </button>
      {open && (
        <ul className="sums">
          <li>
            <span>{t("Money you have now")}</span>
            <b className="num">{fmt(s.available)}</b>
          </li>
          {s.due.map((d) => (
            <li key={d.id}>
              <span>
                {d.title} · {dayLabel(d.date)}
              </span>
              <b className="num">{fmt(-d.amount)}</b>
            </li>
          ))}
          <li className="sum-total">
            <span>{t("Free for {n} days", { n: fmt.digit(s.days) })}</span>
            <b className="num">{fmt(s.free)}</b>
          </li>
          {s.next && <li className="muted">{t("{c} should pay {x} on {d}. Taka allows {n} more days and doesn't count that money yet.", { c: s.next.client, x: fmt(expectedLeft(state, s.next)), d: dayLabel(s.next.due), n: fmt.digit(s.late) })}</li>}
          {budgetSet && <li className="muted">{t("Your monthly budget is lower than this, so the budget decides.")}</li>}
        </ul>
      )}
      {!state.bills.length && (
        <button className="link-btn" onClick={() => actions.go("bills")}>
          {t("Add your regular bills to make this exact")} →
        </button>
      )}
    </section>
  );
}

const DUE_TEXT = { bill: "Bill", plan: "Instalment", owed: "Owes you", owe: "You owe", expected: "Should pay you" };
export function ComingUp({ state, fmt, actions, max = 99 }) {
  const [pay, setPay] = useState(null);
  const list = comingUp(state);
  if (!list.length) return null;
  const now = today();
  return (
    <section className="card">
      <div className="card-head">
        <h2 className="h2">{t("Coming up")}</h2>
        {list.length > max && (
          <button className="link-btn" onClick={() => actions.go("more")}>
            {t("{n} more", { n: fmt.digit(list.length - max) })}
          </button>
        )}
      </div>
      <ul className="txn-list">
        {list.slice(0, max).map((x) => {
          const inn = x.type === "owed" || x.type === "expected";
          return (
            <li key={x.type + x.id} className="src-row">
              <span className="txn-main">
                <span className="txn-title">{x.title}</span>
                <span className={`tiny ${x.date < now ? "neg" : "muted"}`}>
                  {t(DUE_TEXT[x.type])} · {x.date < now ? t("{n} days late", { n: fmt.digit(daysBetween(x.date, now)) }) : dayLabel(x.date)}
                </span>
              </span>
              <span className={`num txn-amt ${inn ? "pos" : ""}`}>{fmt(x.amount)}</span>
              <button className="btn sm" onClick={() => setPay(x)}>
                {inn ? t("Got it") : t("Paid")}
              </button>
            </li>
          );
        })}
      </ul>
      {pay && <PayModal state={state} fmt={fmt} actions={actions} due={pay} onClose={() => setPay(null)} />}
    </section>
  );
}

/** One form for "this was paid": bill, instalment, dhar or a client payment. */
function PayModal({ state, fmt, actions, due, onClose }) {
  const [amount, setAmount] = useState(String(Math.round(due.amount * 100) / 100));
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState(due.ref.accountId || "");
  const [err, setErr] = useState("");
  const inn = due.type === "owed" || due.type === "expected" || due.type === "receive";
  const save = (e) => {
    e.preventDefault();
    const a = num(amount);
    if (a <= 0) return setErr(t("Enter an amount first."));
    if (!validDate(date)) return setErr(t("Pick a date."));
    const acc = accountId || null;
    if ((due.type === "owed" || due.type === "owe") && a > loanLeft(due.ref) + 0.001) return setErr(t("Only {x} is left on this.", { x: fmt(loanLeft(due.ref)) }));
    if (due.type === "bill") actions.commit([{ kind: "expense", amount: a, category: due.ref.category, note: due.ref.name, date, accountId: acc, billId: due.ref.id, billMonth: due.month }]);
    else if (due.type === "expected") actions.commit([{ kind: "income", amount: a, note: [due.ref.client, due.ref.note].filter(Boolean).join(" · "), date, accountId: acc, expectedId: due.ref.id }]);
    else if (due.type === "plan" || due.type === "receive") {
      const rec = { id: uid(), planId: due.ref.id, kind: due.type === "plan" ? "pay" : "receive", month: due.month, amount: a, date, accountId: acc };
      actions.update((s) => ({ ...s, planEntries: [rec, ...s.planEntries] }));
      actions.notify(t("{x} saved", { x: fmt(a) }), { label: t("Undo"), run: () => actions.update((s) => ({ ...s, planEntries: s.planEntries.filter((x) => x.id !== rec.id) })) });
    } else actions.commit([{ kind: "repay", loanId: due.ref.id, dir: due.ref.dir, amount: a, date, accountId: acc }]);
    onClose();
  };
  return (
    <Modal title={due.title} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="grid-2">
          <Field label={inn ? t("How much came in") : t("How much you paid")} id="pay-amount">
            <MoneyInput id="pay-amount" symbol={fmt.symbol} value={amount} onChange={setAmount} autoFocus />
          </Field>
          <Field label={t("Date")} id="pay-date">
            <input id="pay-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <AccountPick state={state} id="pay-acc" label={inn ? t("Into") : t("Paid from")} value={accountId} onChange={setAccountId} />
        {due.type === "expected" && <p className="muted small">{t("If it is less than agreed, the rest stays on the list.")}</p>}
        {err && <p className="field-error">{err}</p>}
        <button className="btn primary" type="submit">
          {t("Save")}
        </button>
      </form>
    </Modal>
  );
}

function AccountPick({ state, id, label, value, onChange }) {
  if (!state.accounts.length) return null;
  return (
    <Field label={label} id={id}>
      <select id={id} value={value || ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("All money (no account)")}</option>
        {state.accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

// ======================================================================
// More
// ======================================================================
const Page = ({ title, lead, actions, children }) => (
  <div className="stack">
    <div className="page-head">
      <h1 className="h1">{title}</h1>
      <button className="link-btn" onClick={() => actions.go("more")}>
        <ChevronLeft size={15} aria-hidden /> {t("More")}
      </button>
    </div>
    {lead && <p className="muted lead">{lead}</p>}
    {children}
  </div>
);

export function MoreView({ state, fmt, actions }) {
  const v = totals(state);
  const waiting = sum(state.expected, (x) => expectedLeft(state, x));
  const fees = sum(inMonth(state.expenses, currentMonth()).filter((e) => e.category === "fees"));
  const book = priceBook(state);
  const nextFest = festivals()[0];
  const line = {
    accounts: state.accounts.length ? fmt(sum(state.accounts, (a) => accountBalance(state, a))) : t("Bank, bKash, cash"),
    dhar: v.owedToMe || v.iOwe ? t("{a} to get · {b} to give", { a: fmt(v.owedToMe), b: fmt(v.iOwe) }) : t("Who owes whom"),
    payments: waiting ? t("{x} on the way", { x: fmt(waiting) }) : t("Money clients owe you"),
    bills: state.bills.length ? t("{x} a month", { x: fmt(sum(state.bills, (b) => num(b.amount))) }) : t("Rent, internet, tuition"),
    plans: v.inPlans ? t("{x} put in", { x: fmt(v.inPlans) }) : t("Instalments and turns"),
    goals: nextFest ? t("{f} in {n} days", { f: t(nextFest.name), n: fmt.digit(daysBetween(today(), nextFest.date)) }) : "",
    prices: book.length ? t("{n} items remembered", { n: fmt.digit(book.length) }) : t("What rice cost last time"),
    fees: fees ? t("{x} this month", { x: fmt(fees) }) : t("Find the cheaper cash out"),
    note: monthLabel(currentMonth()),
    zakat: t("A simple estimate"),
  };
  return (
    <div className="stack">
      <div className="page-head">
        <h1 className="h1">{t("More")}</h1>
      </div>
      <div className="more-grid">
        {[{ id: "accounts", label: "Accounts", icon: Landmark }, ...TOOLS].map((x) => (
          <button key={x.id} className="more-item" onClick={() => actions.go(x.id)}>
            <span className="cat-icon" aria-hidden>
              <x.icon size={18} />
            </span>
            <span className="txn-main">
              <span className="more-name">{t(x.label)}</span>
              <span className="tiny muted">{line[x.id]}</span>
            </span>
          </button>
        ))}
      </div>
      <ComingUp state={state} fmt={fmt} actions={actions} />
    </div>
  );
}

const Del = ({ onClick, label }) => {
  const [sure, setSure] = useState(false);
  return sure ? (
    <button type="button" className="btn danger sm" onClick={onClick}>
      {t("Remove?")}
    </button>
  ) : (
    <button type="button" className="icon-btn sm" aria-label={label || t("Delete")} onClick={() => setSure(true)}>
      <Trash2 size={15} />
    </button>
  );
};

// ---------- dhar ----------
function DharView({ state, fmt, actions }) {
  const blank = { dir: "lent", person: "", amount: "", due: "", date: today(), before: false, accountId: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pay, setPay] = useState(null);
  const v = totals(state);
  const set = (k) => (x) => setF({ ...f, [k]: x });
  const add = (e) => {
    e.preventDefault();
    if (!f.person.trim()) return setErr(t("Write the person's name."));
    if (num(f.amount) <= 0) return setErr(t("Enter an amount first."));
    if (!validDate(f.date)) return setErr(t("Pick a date."));
    actions.commit([{ kind: f.dir, amount: num(f.amount), person: f.person.trim(), due: f.due, date: f.date, before: f.before, accountId: f.accountId || null }]);
    setF(blank);
    setErr("");
  };
  const open = state.loans.filter((l) => loanLeft(l) > 0);
  const done = state.loans.filter((l) => loanLeft(l) <= 0);
  const remind = (l) =>
    getLang() === "bn" ? `${l.person}, কেমন আছো? ${dayLabel(l.date)} তারিখের ${fmt(loanLeft(l))} টাকাটা সুবিধামতো দিয়ে দিলে উপকার হতো। ধন্যবাদ।` : `Hi ${l.person}, hope you're well. When it suits you, could you return the ${fmt(loanLeft(l))} from ${dayLabel(l.date)}? Thank you.`;
  return (
    <Page title={t("Dhar")} actions={actions} lead={t("Money you lent or borrowed. It is not counted as spending or income.")}>
      <div className="tiles two">
        <div className="tile static tile-in">
          <span className="label">{t("You will get")}</span>
          <span className="tile-value">
            <Money value={v.owedToMe} fmt={fmt} />
          </span>
        </div>
        <div className="tile static">
          <span className="label">{t("You have to give")}</span>
          <span className="tile-value">
            <Money value={v.iOwe} fmt={fmt} />
          </span>
        </div>
      </div>
      {open.length > 0 && (
        <section className="card">
          <ul className="txn-list">
            {open.map((l) => (
              <li key={l.id} className="item">
                <div className="src-row">
                  <span className="txn-main">
                    <span className="txn-title">{l.person}</span>
                    <span className="tiny muted">
                      {l.dir === "lent" ? t("Owes you") : t("You owe")} · {dayLabel(l.date)}
                      {validDate(l.due) && ` · ${t("due {d}", { d: dayLabel(l.due) })}`}
                      {loanPaid(l) > 0 && ` · ${t("{a} of {b} returned", { a: fmt(loanPaid(l)), b: fmt(l.amount) })}`}
                    </span>
                  </span>
                  <b className={`num ${l.dir === "lent" ? "pos" : "neg"}`}>{fmt(loanLeft(l))}</b>
                </div>
                <div className="btn-row">
                  <button className="btn sm" onClick={() => setPay({ type: l.dir === "lent" ? "owed" : "owe", ref: l, amount: loanLeft(l), title: l.person })}>
                    <Check size={14} aria-hidden /> {l.dir === "lent" ? t("Got some back") : t("Gave some back")}
                  </button>
                  {l.dir === "lent" && <Remind text={remind(l)} actions={actions} />}
                  <Del onClick={() => actions.remove("loans", l.id)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <form className="card form" onSubmit={add}>
        <h2 className="h2">{t("Add dhar")}</h2>
        <div className="seg" role="radiogroup">
          {[["lent", t("I gave")], ["borrowed", t("I took")]].map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={f.dir === k} className={f.dir === k ? "on" : ""} onClick={() => set("dir")(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="grid-2">
          <Field label={t("Person")} id="d-person">
            <input id="d-person" value={f.person} onChange={(e) => set("person")(e.target.value)} />
          </Field>
          <Field label={t("Amount")} id="d-amount">
            <MoneyInput id="d-amount" symbol={fmt.symbol} value={f.amount} onChange={set("amount")} />
          </Field>
          <Field label={t("Date")} id="d-date">
            <input id="d-date" type="date" value={f.date} onChange={(e) => set("date")(e.target.value)} />
          </Field>
          <Field label={t("Return by (optional)")} id="d-due">
            <input id="d-due" type="date" value={f.due} onChange={(e) => set("due")(e.target.value)} />
          </Field>
        </div>
        <AccountPick state={state} id="d-acc" label={f.dir === "lent" ? t("Paid from") : t("Into")} value={f.accountId} onChange={set("accountId")} />
        <label className="check">
          <input id="d-before" type="checkbox" checked={f.before} onChange={(e) => set("before")(e.target.checked)} />
          <span>{t("This happened before I started using Taka, so leave my balance as it is")}</span>
        </label>
        {err && <p className="field-error">{err}</p>}
        <button className="btn primary" type="submit">
          {t("Save")}
        </button>
      </form>
      {done.length > 0 && (
        <section className="card">
          <h2 className="h2">{t("Settled")}</h2>
          <ul className="txn-list">
            {done.map((l) => (
              <li key={l.id} className="src-row">
                <span className="txn-main">
                  <span className="txn-title">{l.person}</span>
                  <span className="tiny muted">{dayLabel(l.date)}</span>
                </span>
                <span className="num muted">{fmt(l.amount)}</span>
                <Del onClick={() => actions.remove("loans", l.id)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {pay && <PayModal state={state} fmt={fmt} actions={actions} due={pay} onClose={() => setPay(null)} />}
    </Page>
  );
}

function Remind({ text, actions }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      actions.notify(t("Message copied"));
    } catch {
      actions.notify(text);
    }
  };
  return (
    <>
      <button type="button" className="btn sm" onClick={copy}>
        <Copy size={14} aria-hidden /> {t("Copy reminder")}
      </button>
      <a className="btn sm" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
        <MessageCircle size={14} aria-hidden /> WhatsApp
      </a>
    </>
  );
}

// ---------- payments you are waiting for ----------
function PaymentsView({ state, fmt, actions }) {
  const blank = { client: "", amount: "", due: addDays(today(), 14), note: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pay, setPay] = useState(null);
  const now = today();
  const set = (k) => (x) => setF({ ...f, [k]: x });
  const open = state.expected.filter((x) => expectedLeft(state, x) > 0).sort((a, b) => ((a.due || "9") < (b.due || "9") ? -1 : 1));
  const done = state.expected.filter((x) => expectedLeft(state, x) <= 0);
  const add = (e) => {
    e.preventDefault();
    if (!f.client.trim()) return setErr(t("Write the person's name."));
    if (num(f.amount) <= 0) return setErr(t("Enter an amount first."));
    actions.update((s) => ({ ...s, expected: [{ id: uid(), client: f.client.trim(), amount: num(f.amount), due: f.due, note: f.note.trim() }, ...s.expected] }));
    actions.notify(t("{x} saved", { x: fmt(num(f.amount)) }));
    setF(blank);
    setErr("");
  };
  const remind = (x) => {
    const what = x.note ? (getLang() === "bn" ? `“${x.note}” কাজের ` : ` for “${x.note}”`) : "";
    const amt = fmt(expectedLeft(state, x));
    return getLang() === "bn"
      ? `আসসালামু আলাইকুম ${x.client}, আশা করি ভালো আছেন। ${what}${amt} পেমেন্টটা${validDate(x.due) ? ` ${dayLabel(x.due)} তারিখে পাওয়ার কথা ছিল` : " এখনো বাকি আছে"}। কবে নাগাদ পেতে পারি জানালে উপকৃত হব। ধন্যবাদ।`
      : `Hello ${x.client}, hope you're well. A quick note about the ${amt} payment${what}${validDate(x.due) ? `, due ${dayLabel(x.due)}` : ""}. Could you let me know when I can expect it? Thank you.`;
  };
  const clients = [...new Set(state.expected.map((x) => x.client))].map((c) => [c, clientLateness(state, c)]).filter(([, d]) => d !== null);
  return (
    <Page title={t("Payments on the way")} actions={actions} lead={t("Work you have done and not been paid for. It joins your budget only when it arrives.")}>
      {open.length > 0 && (
        <section className="card">
          <div className="sum-row">
            <div>
              <p className="label">{t("You are waiting for")}</p>
              <p className="big">
                <Money value={sum(open, (x) => expectedLeft(state, x))} fmt={fmt} />
              </p>
            </div>
          </div>
          <ul className="txn-list">
            {open.map((x) => {
              const late = validDate(x.due) && x.due < now;
              return (
                <li key={x.id} className="item">
                  <div className="src-row">
                    <span className="txn-main">
                      <span className="txn-title">{[x.client, x.note].filter(Boolean).join(" · ")}</span>
                      <span className={`tiny ${late ? "neg" : "muted"}`}>
                        {!validDate(x.due) ? t("No date") : late ? t("{n} days late", { n: fmt.digit(daysBetween(x.due, now)) }) : t("due {d}", { d: dayLabel(x.due) })}
                        {receivedFor(state, x).length > 0 && ` · ${t("{x} already came", { x: fmt(sum(receivedFor(state, x))) })}`}
                      </span>
                    </span>
                    <b className="num">{fmt(expectedLeft(state, x))}</b>
                  </div>
                  <div className="btn-row">
                    <button className="btn sm" onClick={() => setPay({ type: "expected", ref: x, amount: expectedLeft(state, x), title: x.client })}>
                      <Check size={14} aria-hidden /> {t("Got it")}
                    </button>
                    <Remind text={remind(x)} actions={actions} />
                    <Del onClick={() => actions.remove("expected", x.id)} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <form className="card form" onSubmit={add}>
        <h2 className="h2">{t("Add a payment you expect")}</h2>
        <div className="grid-2">
          <Field label={t("Who will pay")} id="x-client">
            <input id="x-client" value={f.client} onChange={(e) => set("client")(e.target.value)} />
          </Field>
          <Field label={t("Amount")} id="x-amount">
            <MoneyInput id="x-amount" symbol={fmt.symbol} value={f.amount} onChange={set("amount")} />
          </Field>
          <Field label={t("Promised date")} id="x-due">
            <input id="x-due" type="date" value={f.due} onChange={(e) => set("due")(e.target.value)} />
          </Field>
          <Field label={t("What for (optional)")} id="x-note">
            <input id="x-note" value={f.note} onChange={(e) => set("note")(e.target.value)} />
          </Field>
        </div>
        {err && <p className="field-error">{err}</p>}
        <button className="btn primary" type="submit">
          {t("Save")}
        </button>
      </form>
      {clients.length > 0 && (
        <section className="card">
          <h2 className="h2">{t("How clients usually pay")}</h2>
          <ul className="txn-list">
            {clients.map(([c, d]) => (
              <li key={c} className="src-row">
                <span className="txn-main txn-title">{c}</span>
                <span className={d > 0 ? "neg" : "pos"}>{d > 0 ? t("about {n} days late", { n: fmt.digit(d) }) : d < 0 ? t("about {n} days early", { n: fmt.digit(-d) }) : t("on time")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {done.length > 0 && (
        <section className="card">
          <h2 className="h2">{t("Already paid")}</h2>
          <ul className="txn-list">
            {done.map((x) => (
              <li key={x.id} className="src-row">
                <span className="txn-main">
                  <span className="txn-title">{x.client}</span>
                  <span className="tiny muted">{x.note}</span>
                </span>
                <span className="num pos">{fmt(num(x.amount))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {pay && <PayModal state={state} fmt={fmt} actions={actions} due={pay} onClose={() => setPay(null)} />}
    </Page>
  );
}

// ---------- bills ----------
function BillsView({ state, fmt, actions }) {
  const blank = { name: "", amount: "", category: "bills", day: "1", accountId: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pay, setPay] = useState(null);
  const cm = currentMonth();
  const set = (k) => (x) => setF({ ...f, [k]: x });
  const add = (e) => {
    e.preventDefault();
    const day = Math.round(num(f.day));
    if (!f.name.trim()) return setErr(t("Give it a name."));
    if (num(f.amount) <= 0) return setErr(t("Enter an amount first."));
    if (day < 1 || day > 31) return setErr(t("The day is between 1 and 31."));
    const start = day >= Number(today().slice(8)) ? cm : addMonths(cm, 1);
    actions.update((s) => ({ ...s, bills: [...s.bills, { id: uid(), name: f.name.trim(), amount: num(f.amount), category: f.category, day, accountId: f.accountId || null, start }] }));
    actions.notify(t("{x} added", { x: f.name.trim() }));
    setF(blank);
    setErr("");
  };
  return (
    <Page title={t("Regular bills")} actions={actions} lead={t("Taka sets this money aside before it tells you what is safe to spend.")}>
      {state.bills.length > 0 && (
        <section className="card">
          <ul className="txn-list">
            {[...state.bills]
              .sort((a, b) => a.day - b.day)
              .map((b) => {
                const paid = billPaid(state, b, cm);
                return (
                  <li key={b.id} className="src-row">
                    <span className="txn-main">
                      <span className="txn-title">{b.name}</span>
                      <span className="tiny muted">
                        {t("Day {n} of the month", { n: fmt.digit(b.day) })}
                        {paid && ` · ${t("paid {d}", { d: dayLabel(paid.date) })}`}
                      </span>
                    </span>
                    <span className="num txn-amt">{fmt(num(b.amount))}</span>
                    {paid ? (
                      <Check size={18} className="pos" aria-label={t("Paid")} />
                    ) : (
                      <button className="btn sm" onClick={() => setPay({ type: "bill", ref: b, month: cm, amount: num(b.amount), title: b.name })}>
                        {t("Paid")}
                      </button>
                    )}
                    <Del onClick={() => actions.remove("bills", b.id)} />
                  </li>
                );
              })}
          </ul>
        </section>
      )}
      <form className="card form" onSubmit={add}>
        <h2 className="h2">{t("Add a bill")}</h2>
        <div className="chips wrap">
          {[["Rent", "home"], ["Internet", "bills"], ["Electricity", "bills"], ["Gas", "bills"], ["Maid", "home"], ["Tuition fee", "education"], ["Mobile recharge", "bills"], ["Money for family", "family"]].map(([n, c]) => (
            <button key={n} type="button" className="chip" onClick={() => setF({ ...f, name: t(n), category: c })}>
              {t(n)}
            </button>
          ))}
        </div>
        <div className="grid-2">
          <Field label={t("Name")} id="b-name">
            <input id="b-name" value={f.name} onChange={(e) => set("name")(e.target.value)} />
          </Field>
          <Field label={t("Amount")} id="b-amount">
            <MoneyInput id="b-amount" symbol={fmt.symbol} value={f.amount} onChange={set("amount")} />
          </Field>
          <Field label={t("Day of the month")} id="b-day">
            <input id="b-day" inputMode="numeric" value={f.day} onChange={(e) => set("day")(e.target.value)} />
          </Field>
          <Field label={t("Category")} id="b-cat">
            <select id="b-cat" value={f.category} onChange={(e) => set("category")(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.name)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <AccountPick state={state} id="b-acc" label={t("Paid from")} value={f.accountId} onChange={set("accountId")} />
        {err && <p className="field-error">{err}</p>}
        <button className="btn primary" type="submit">
          {t("Add a bill")}
        </button>
      </form>
      {pay && <PayModal state={state} fmt={fmt} actions={actions} due={pay} onClose={() => setPay(null)} />}
    </Page>
  );
}

// ---------- DPS and somiti ----------
function PlansView({ state, fmt, actions }) {
  const cm = currentMonth();
  const blank = { type: "dps", name: "", amount: "", day: "10", count: "", paidBefore: "", turn: "", payout: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pay, setPay] = useState(null);
  const set = (k) => (x) => setF({ ...f, [k]: x });
  const add = (e) => {
    e.preventDefault();
    const day = Math.round(num(f.day));
    if (!f.name.trim()) return setErr(t("Give it a name."));
    if (num(f.amount) <= 0) return setErr(t("Enter an amount first."));
    if (day < 1 || day > 31) return setErr(t("The day is between 1 and 31."));
    if (num(f.count) && num(f.paidBefore) >= num(f.count)) return setErr(t("All instalments are already paid."));
    const p = { id: uid(), type: f.type, name: f.name.trim(), amount: num(f.amount), day, start: day >= Number(today().slice(8)) ? cm : addMonths(cm, 1), count: num(f.count), paidBefore: num(f.paidBefore), turn: f.type === "somiti" ? f.turn : "", payout: num(f.payout) };
    actions.update((s) => ({ ...s, plans: [...s.plans, p] }));
    actions.notify(t("{x} added", { x: p.name }));
    setF(blank);
    setErr("");
  };
  const close = (p, closed) => actions.update((s) => ({ ...s, plans: s.plans.map((x) => (x.id === p.id ? { ...x, closed } : x)) }));
  return (
    <Page title={t("DPS and somiti")} actions={actions} lead={t("Money you put away in instalments. It leaves your spending money but is not counted as spent.")}>
      {state.plans.map((p) => {
        const i = planInfo(state, p);
        const next = i.unpaid[0];
        const expect = num(p.payout) || (p.type === "somiti" ? num(p.amount) * i.count : i.paidIn);
        return (
          <section key={p.id} className={`card ${p.closed ? "is-off" : ""}`}>
            <div className="card-head">
              <h2 className="h2">{p.name}</h2>
              <span className="pill">{p.type === "dps" ? "DPS" : t("Somiti")}</span>
            </div>
            <div className="meter savings">
              <span style={{ width: `${i.count ? Math.min(100, (i.done / i.count) * 100) : 100}%` }} />
            </div>
            <p className="meter-caption">
              {i.count ? t("{a} of {b} instalments", { a: fmt.digit(i.done), b: fmt.digit(i.count) }) : t("{n} instalments", { n: fmt.digit(i.done) })} · {t("{x} put in", { x: fmt(i.paidIn) })}
              {i.end && ` · ${t("ends {m}", { m: monthLabel(i.end) })}`}
            </p>
            {p.type === "somiti" && p.turn && !i.got && <p className="note">{t("Your turn is {m}. You will get about {x}.", { m: monthLabel(p.turn), x: fmt(expect) })}</p>}
            {i.got && <p className="note">{t("You received {x} on {d}.", { x: fmt(i.got.amount), d: dayLabel(i.got.date) })}</p>}
            {i.pays.length > 0 && (
              <details>
                <summary>{t("Payments")}</summary>
                <ul className="txn-list">
                  {i.pays.map((e) => (
                    <li key={e.id} className="src-row">
                      <span className="txn-main tiny">{monthLabel(e.month)}</span>
                      <span className="num">{fmt(e.amount)}</span>
                      <Del onClick={() => actions.remove("planEntries", e.id)} />
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="btn-row">
              {next && !p.closed && (
                <button className="btn primary sm" onClick={() => setPay({ type: "plan", ref: p, month: next, amount: num(p.amount), title: `${p.name} · ${monthLabel(next)}` })}>
                  <Check size={14} aria-hidden /> {t("Paid for {m}", { m: monthLabel(next) })}
                </button>
              )}
              {!i.got && !p.closed && (
                <button className="btn sm" onClick={() => setPay({ type: "receive", ref: p, month: cm, amount: expect, title: p.name })}>
                  {p.type === "dps" ? t("Got the money back") : t("I got the pot")}
                </button>
              )}
              {state.planEntries.some((e) => e.planId === p.id) ? (
                <button className="btn sm" onClick={() => close(p, !p.closed)}>
                  {p.closed ? t("Open again") : t("Close")}
                </button>
              ) : (
                <Del onClick={() => actions.remove("plans", p.id)} />
              )}
            </div>
          </section>
        );
      })}
      <form className="card form" onSubmit={add}>
        <h2 className="h2">{t("Add a DPS or somiti")}</h2>
        <div className="seg" role="radiogroup">
          {[["dps", "DPS"], ["somiti", t("Somiti")]].map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={f.type === k} className={f.type === k ? "on" : ""} onClick={() => set("type")(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="grid-2">
          <Field label={t("Name")} id="p-name">
            <input id="p-name" value={f.name} onChange={(e) => set("name")(e.target.value)} />
          </Field>
          <Field label={t("Each instalment")} id="p-amount">
            <MoneyInput id="p-amount" symbol={fmt.symbol} value={f.amount} onChange={set("amount")} />
          </Field>
          <Field label={t("Day of the month")} id="p-day">
            <input id="p-day" inputMode="numeric" value={f.day} onChange={(e) => set("day")(e.target.value)} />
          </Field>
          <Field label={t("How many instalments")} id="p-count">
            <input id="p-count" inputMode="numeric" value={f.count} onChange={(e) => set("count")(e.target.value)} placeholder={fmt.digit(f.type === "dps" ? 36 : 12)} />
          </Field>
          <Field label={t("Paid before Taka (optional)")} id="p-before">
            <input id="p-before" inputMode="numeric" value={f.paidBefore} onChange={(e) => set("paidBefore")(e.target.value)} placeholder={fmt.digit(0)} />
          </Field>
          {f.type === "somiti" && (
            <Field label={t("Month of your turn (optional)")} id="p-turn">
              <select id="p-turn" value={f.turn} onChange={(e) => set("turn")(e.target.value)}>
                <option value="">{t("Don't know yet")}</option>
                {Array.from({ length: 24 }, (_, i) => addMonths(cm, i)).map((k) => (
                  <option key={k} value={k}>
                    {monthLabel(k)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t("You will get in total (optional)")} id="p-payout">
            <MoneyInput id="p-payout" symbol={fmt.symbol} value={f.payout} onChange={set("payout")} />
          </Field>
        </div>
        {err && <p className="field-error">{err}</p>}
        <button className="btn primary" type="submit">
          {t("Save")}
        </button>
      </form>
      {pay && <PayModal state={state} fmt={fmt} actions={actions} due={pay} onClose={() => setPay(null)} />}
    </Page>
  );
}

// ---------- Eid and other goals ----------
function GoalsView({ state, fmt, actions }) {
  const blank = { name: "", target: "", by: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [put, setPut] = useState({});
  const fest = festivals();
  const add = (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setErr(t("Give it a name."));
    if (num(f.target) <= 0) return setErr(t("Enter an amount first."));
    actions.update((s) => ({ ...s, goals: [...s.goals, { id: uid(), name: f.name.trim(), target: num(f.target), by: f.by }] }));
    setF(blank);
    setErr("");
  };
  const save = (g) => {
    const a = num(put[g.id]);
    if (a <= 0) return;
    const rec = { id: uid(), amount: a, note: g.name, date: today(), goalId: g.id };
    actions.update((s) => ({ ...s, savings: [rec, ...s.savings] }));
    actions.notify(t("{x} moved to savings", { x: fmt(a) }), { label: t("Undo"), run: () => actions.update((s) => ({ ...s, savings: s.savings.filter((x) => x.id !== rec.id) })) });
    setPut({ ...put, [g.id]: "" });
  };
  const presets = [...fest.filter((x) => x.name !== "Ramadan"), { name: "Wedding season", date: "" }, { name: "School admission", date: `${Number(today().slice(0, 4)) + 1}-01-01` }];
  return (
    <Page title={t("Eid and goals")} actions={actions} lead={t("Big costs come every year. Save a little each month so they don't become dhar.")}>
      <div className="fest">
        {fest.map((x) => (
          <span key={x.name}>
            <b>{t(x.name)}</b>
            <span className="tiny muted">
              {dayLabel(x.date)} · {t("{n} days", { n: fmt.digit(daysBetween(today(), x.date)) })}
            </span>
          </span>
        ))}
      </div>
      <p className="muted small">{t("Ramadan and Eid dates are estimates. The moon decides, and they can move by a day.")}</p>
      {state.goals.map((g) => {
        const i = goalInfo(state, g);
        return (
          <section key={g.id} className="card">
            <div className="card-head">
              <h2 className="h2">{g.name}</h2>
              <span className="muted small">{validDate(g.by) && (i.days >= 0 ? t("{n} days left", { n: fmt.digit(i.days) }) : dayLabel(g.by))}</span>
            </div>
            <div className="meter savings">
              <span style={{ width: `${i.pct}%` }} />
            </div>
            <p className="meter-caption">
              {t("{a} of {b}", { a: fmt(i.saved), b: fmt(num(g.target)) })}
              {i.left > 0 && i.perMonth && i.days > 0 ? ` · ${t("save {x} a month to get there", { x: fmt(Math.ceil(i.perMonth)) })}` : ""}
              {i.left === 0 && ` · ${t("Done!")}`}
            </p>
            <div className="btn-row">
              <span className="acc-edit">
                <MoneyInput id={`g-${g.id}`} symbol={fmt.symbol} value={put[g.id] || ""} onChange={(v) => setPut({ ...put, [g.id]: v })} />
                <button className="btn primary sm" onClick={() => save(g)}>
                  {t("Put in savings")}
                </button>
              </span>
              <Del onClick={() => actions.remove("goals", g.id)} />
            </div>
          </section>
        );
      })}
      <form className="card form" onSubmit={add}>
        <h2 className="h2">{t("Add a goal")}</h2>
        <div className="chips wrap">
          {presets.map((x) => (
            <button key={x.name} type="button" className="chip" onClick={() => setF({ ...f, name: t(x.name), by: x.date })}>
              {t(x.name)}
            </button>
          ))}
        </div>
        <div className="grid-2">
          <Field label={t("Name")} id="g-name">
            <input id="g-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label={t("How much you need")} id="g-target">
            <MoneyInput id="g-target" symbol={fmt.symbol} value={f.target} onChange={(v) => setF({ ...f, target: v })} />
          </Field>
          <Field label={t("Needed by (optional)")} id="g-by">
            <input id="g-by" type="date" value={f.by} onChange={(e) => setF({ ...f, by: e.target.value })} />
          </Field>
        </div>
        {err && <p className="field-error">{err}</p>}
        <button className="btn primary" type="submit">
          {t("Add a goal")}
        </button>
      </form>
    </Page>
  );
}

// ---------- bazar prices ----------
function PricesView({ state, fmt, actions }) {
  const book = priceBook(state);
  const r1 = (n) => Math.round(n * 10) / 10;
  return (
    <Page title={t("Bazar prices")} actions={actions} lead={t("Write the weight when you add something, like “rice 5kg 400” or “ডিম ১ ডজন ১৫০”. Taka remembers what you paid and tells you when the price moves.")}>
      <section className="card">
        {book.length ? (
          <ul className="txn-list">
            {book.map((x) => (
              <li key={x.key + x.unit} className="src-row">
                <span className="txn-main">
                  <span className="txn-title">{x.name}</span>
                  <span className="tiny muted">
                    {dayLabel(x.last.date)} · {t("lowest {x}", { x: fmt(r1(x.low)) })}
                  </span>
                </span>
                <Spark rows={x.rows} />
                <span className="right">
                  <b className="num">
                    {fmt(r1(x.last.price))}/{t(x.unit)}
                  </b>
                  {x.change !== null && (
                    <span className={`tiny num block ${x.change > 0.5 ? "neg" : x.change < -0.5 ? "pos" : "muted"}`}>
                      {x.change > 0 ? "+" : x.change < 0 ? "−" : ""}
                      {fmt.digit(Math.abs(Math.round(x.change)))}% {t("since {m}", { m: monthLabel(x.first.date.slice(0, 7), true) })}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty text={t("No prices yet.")} />
        )}
      </section>
    </Page>
  );
}
function Spark({ rows }) {
  if (rows.length < 2) return null;
  const p = rows.slice(-8).map((r) => r.price);
  const lo = Math.min(...p), hi = Math.max(...p);
  const pts = p.map((v, i) => `${3 + (i / (p.length - 1)) * 54},${hi === lo ? 11 : 19 - ((v - lo) / (hi - lo)) * 16}`);
  return (
    <svg className="spark" viewBox="0 0 60 22" aria-hidden="true">
      <polyline points={pts.join(" ")} />
      <circle cx={pts[pts.length - 1].split(",")[0]} cy={pts[pts.length - 1].split(",")[1]} r="2.6" />
    </svg>
  );
}

// ---------- mobile money fees ----------
function FeesView({ state, fmt, actions }) {
  const [amount, setAmount] = useState("5000");
  const rates = feeRates(state);
  const list = state.expenses.filter((e) => e.category === "fees");
  const year = sum(list.filter((e) => e.date >= addDays(today(), -365)));
  const cost = (r) => (num(amount) * num(r.rate)) / 1000;
  const best = Math.min(...rates.map(cost));
  const setRate = (id, v) => actions.update((s) => ({ ...s, settings: { ...s.settings, feeRates: { ...(s.settings.feeRates || {}), [id]: v } } }));
  const months = Array.from({ length: 6 }, (_, i) => addMonths(currentMonth(), -i)).map((k) => [k, sum(inMonth(list, k))]).filter(([, a]) => a > 0);
  return (
    <Page title={t("Mobile money fees")} actions={actions} lead={t("What bKash and Nagad really cost you.")}>
      <section className="card">
        <p className="label">{t("Fees in the last 12 months")}</p>
        <p className="big">
          <Money value={year} fmt={fmt} />
        </p>
        {months.length > 0 ? (
          <ul className="sums">
            {months.map(([k, a]) => (
              <li key={k}>
                <span>{monthLabel(k)}</span>
                <b className="num">{fmt(a)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">{t("Paste your cash out messages and the fees are added up here.")}</p>
        )}
        <button className="btn" onClick={() => actions.openSms()}>
          {t("Paste bKash or Nagad SMS")}
        </button>
      </section>
      <section className="card form">
        <h2 className="h2">{t("Cash out: which is cheaper?")}</h2>
        <Field label={t("How much do you want to cash out?")} id="fee-amount">
          <MoneyInput id="fee-amount" symbol={fmt.symbol} value={amount} onChange={setAmount} />
        </Field>
        <ul className="txn-list">
          {rates.map((r) => (
            <li key={r.id} className={`src-row ${num(amount) > 0 && cost(r) === best ? "is-best" : ""}`}>
              <span className="txn-main">
                <span className="txn-title">{r.name}</span>
                <span className="tiny muted rate">
                  <input id={`rate-${r.id}`} aria-label={t("{x} rate per 1000", { x: r.name })} inputMode="decimal" value={r.rate} onChange={(e) => setRate(r.id, e.target.value.replace(/[^\d.]/g, ""))} /> {t("per 1000")}
                </span>
              </span>
              <b className="num">{fmt(cost(r))}</b>
            </li>
          ))}
        </ul>
        <p className="muted small">{t("Rates as published online in December 2026. They change, and the Priyo rate has a monthly limit. Correct them here and check the final amount in the app before you confirm.")}</p>
      </section>
    </Page>
  );
}

// ---------- the month as a banknote ----------
function NoteView({ state, fmt, actions }) {
  const [key, setKey] = useState(currentMonth());
  const [show, setShow] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    const draw = () => live && ref.current && drawNote(ref.current, state, key, fmt, show && !fmt.hidden);
    draw();
    document.fonts?.load('800 40px "Anek Bangla"', "৳ট1").then(draw, () => {});
    return () => {
      live = false;
    };
  }, [state, key, show, fmt]);
  const share = () => ref.current.toBlob((b) => b && shareFile(`taka-${key}.png`, b, "Taka").then((r) => r === "saved" && actions.notify(t("Picture saved"))), "image/png");
  return (
    <Page title={t("Month note")} actions={actions} lead={t("Your month as a banknote. Amounts stay hidden unless you turn them on.")}>
      <canvas ref={ref} className="note-canvas" width="1080" height="1350" role="img" aria-label={t("Summary of {m}", { m: monthLabel(key) })} />
      <div className="btn-row">
        <select id="note-month" aria-label={t("Month")} className="plain-select" value={key} onChange={(e) => setKey(e.target.value)}>
          {Array.from({ length: 12 }, (_, i) => addMonths(currentMonth(), -i)).map((k) => (
            <option key={k} value={k}>
              {monthLabel(k)}
            </option>
          ))}
        </select>
        <button className="btn" aria-pressed={show} onClick={() => setShow(!show)}>
          {show ? t("Hide amounts") : t("Show amounts")}
        </button>
        <button className="btn primary" onClick={share}>
          <Share2 size={16} aria-hidden /> {t("Share")}
        </button>
      </div>
    </Page>
  );
}

// ---------- zakat ----------
function ZakatView({ state, fmt, actions }) {
  const f = { silver: "", gold: "", other: "", debts: "", ...(state.settings.zakat || {}) };
  const set = (k) => (v) => actions.update((s) => ({ ...s, settings: { ...s.settings, zakat: { ...f, [k]: v } } }));
  const z = zakat(state, f);
  const rows = [["Spending money", z.v.available], ["Savings", z.v.saved], ["In DPS and somiti", z.v.inPlans], ["Dhar you will get back", z.v.owedToMe], ["Dhar you have to give", -z.v.iOwe]].filter(([, a]) => a);
  return (
    <Page title={t("Zakat estimate")} actions={actions} lead={t("A starting point only. Ask a scholar about your own case, such as DPS, business stock or gold you wear.")}>
      <section className="card">
        <p className="label">{t("Estimated zakat")}</p>
        <p className="big">
          <Money value={Math.round(z.due)} fmt={fmt} />
        </p>
        <p className="muted small">
          {!z.nisab ? t("Enter today's silver price to see it.") : z.due ? t("2.5% of {x}, if you have had it for one lunar year.", { x: fmt(z.net) }) : t("You have {x}, below the limit of {n}.", { x: fmt(z.net), n: fmt(z.nisab) })}
        </p>
        <ul className="sums">
          {rows.map(([l, a]) => (
            <li key={l}>
              <span>{t(l)}</span>
              <b className="num">{fmt(a)}</b>
            </li>
          ))}
        </ul>
      </section>
      <section className="card form">
        <div className="grid-2">
          {[["silver", "Price of 1 bhori silver today"], ["gold", "Value of your gold and silver"], ["other", "Other money or business stock"], ["debts", "Other debts due now"]].map(([k, l]) => (
            <Field key={k} label={t(l)} id={`z-${k}`}>
              <MoneyInput id={`z-${k}`} symbol={fmt.symbol} value={f[k]} onChange={set(k)} />
            </Field>
          ))}
        </div>
        <p className="muted small">{t("The limit (nisab) used here is 52.5 bhori of silver.")}</p>
      </section>
    </Page>
  );
}

export const TOOLS = [
  { id: "dhar", label: "Dhar", icon: HandCoins, view: DharView },
  { id: "payments", label: "Payments on the way", icon: Hourglass, view: PaymentsView },
  { id: "bills", label: "Regular bills", icon: CalendarClock, view: BillsView },
  { id: "plans", label: "DPS and somiti", icon: Users, view: PlansView },
  { id: "goals", label: "Eid and goals", icon: Moon, view: GoalsView },
  { id: "prices", label: "Bazar prices", icon: ShoppingBasket, view: PricesView },
  { id: "fees", label: "Mobile money fees", icon: Smartphone, view: FeesView },
  { id: "note", label: "Month note", icon: ImageIcon, view: NoteView },
  { id: "zakat", label: "Zakat estimate", icon: Scale, view: ZakatView },
];
