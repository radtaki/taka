import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard, ListOrdered, Wallet, Gauge, PiggyBank, LayoutGrid, Landmark, Settings, Plus, ChevronLeft, ChevronRight, Trash2,
  ArrowDownLeft, ArrowUpRight, ArrowRight, Info, Search, Eye, EyeOff, Pencil,
} from "lucide-react";
import {
  CATEGORY_BY_ID, defaultState, loadState, saveState, makeFormatter, syncCategories, changedElsewhere, keepSafetyCopy, safetyCopies, loadProblem, damagedCopies,
  normalize, today, currentMonth, monthKey, addMonths, monthLabel, daysInMonth, dayLabel, validDate, inMonth, totals, accountBalance, byCategory,
  budgetFor, budgetStatus, uid, num, entryCount,
} from "./lib.js";
import { Money, TakaTank, Guilloche, CoinStack, Microprint, TakaMark } from "./visuals.jsx";
import { flyCoins, rainInto, stamp, burst, visible } from "./fx.js";
import { t, tx, setLang } from "./i18n.js";
import { catIcon, Tile, Field, MoneyInput, Empty, Modal } from "./ui.jsx";
import { applyEntries, removeIds, addDays, daysBetween } from "./plan.js";
import { learnFrom } from "./parse.js";
import { QuickAdd, SmsSheet } from "./quick.jsx";
import { EditModal, SettingsModal, Onboarding } from "./settings.jsx";
import { SafeCard, ComingUp, MoreView, TOOLS } from "./tools.jsx";
import { saveFile } from "./files.js";

const APP_NAME = "Taka";


const TABS = [
  { id: "home", label: "Home", icon: LayoutDashboard },
  { id: "spending", label: "Spending", icon: ListOrdered },
  { id: "income", label: "Income", icon: Wallet },
  { id: "budget", label: "Budget", icon: Gauge },
  { id: "savings", label: "Savings", icon: PiggyBank },
  { id: "more", label: "More", icon: LayoutGrid },
];

const readHash = () => {
  const h = (typeof location !== "undefined" ? location.hash : "").replace("#", "");
  return h === "accounts" || TABS.some((x) => x.id === h) || TOOLS.some((x) => x.id === h) ? h : "home";
};

/** Text shared into the app (Android share sheet) or passed in the link. */
const readShared = () => {
  try {
    const q = new URLSearchParams(location.search);
    const text = q.get("text") || q.get("title") || "";
    if (text) history.replaceState(null, "", location.pathname + location.hash);
    return text;
  } catch {
    return "";
  }
};

export default function App() {
  const [state, setState] = useState(loadState);
  const [tab, setTab] = useState(readHash);
  const [toast, setToast] = useState(null);
  const [editing, setEditing] = useState(null); // { kind, item }
  const [showSettings, setShowSettings] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [sms, setSms] = useState(readShared); // wallet message being read; "" = closed, " " = open and empty
  const [spendFilter, setSpendFilter] = useState(null);
  const [saveFailed, setSaveFailed] = useState(!!loadProblem.blockSave);
  const [damaged, setDamaged] = useState(loadProblem.damaged);
  const [confirmFresh, setConfirmFresh] = useState(false);
  const toastTimer = useRef(null);
  const alreadySaved = useRef(state); // nothing is written until something changes

  setLang(state.settings.lang);
  useMemo(() => syncCategories(state.customCats), [state.customCats]);
  useEffect(() => {
    document.documentElement.lang = state.settings.lang === "bn" ? "bn" : "en";
  }, [state.settings.lang]);

  useEffect(() => {
    if (alreadySaved.current === state) return;
    setSaveFailed(!saveState(state));
  }, [state]);

  // Another tab saved something: show it here instead of overwriting it later.
  useEffect(() => {
    const pull = () => {
      const fresh = changedElsewhere();
      if (!fresh) return;
      alreadySaved.current = fresh;
      setState(fresh);
    };
    const onShow = () => document.visibilityState === "visible" && pull();
    window.addEventListener("storage", pull);
    window.addEventListener("focus", pull);
    window.addEventListener("pageshow", pull);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.removeEventListener("storage", pull);
      window.removeEventListener("focus", pull);
      window.removeEventListener("pageshow", pull);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);

  useEffect(() => {
    const on = () => setTab(readHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const { currency, digits, hidden } = state.settings;
  const fmt = useMemo(() => makeFormatter(currency, digits, hidden), [currency, digits, hidden]);

  const go = (id, filter = null) => {
    setTab(id);
    if (id === "spending") setSpendFilter(filter);
    try {
      history.replaceState(null, "", `#${id}`);
    } catch {
      /* ignore */
    }
    window.scrollTo({ top: 0 });
  };

  const notify = (msg, action) => {
    clearTimeout(toastTimer.current);
    setToast({ msg, action, key: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), action ? 7000 : 2800);
  };

  // ---------- actions ----------
  /** Every change starts from the newest saved data, even if another tab changed it a moment ago. */
  const update = (fn) => {
    const fresh = changedElsewhere();
    setState((s) => fn(fresh || s));
  };

  /** Adds entries. Undo removes only what this call added. Returns how many were stored. */
  const commit = (entries, { accountId = null, quiet = false } = {}) => {
    const fresh = changedElsewhere();
    const { state: next, ids } = applyEntries(fresh || state, entries, accountId);
    setState(next);
    if (quiet || !ids.length) return ids.length;
    const undo = { label: t("Undo"), run: () => update((s) => removeIds(s, ids)) };
    const [e] = entries;
    if (entries.length > 1) notify(t("{n} entries added", { n: fmt.digit(ids.length) }), undo);
    else if (e.kind === "income") {
      const suggest = Math.round(e.amount * 0.2);
      if (e.noSuggest || suggest <= 0) return notify(t("Income of {x} added", { x: fmt(e.amount) }), undo), 1;
      notify(t("Income of {x} added", { x: fmt(e.amount) }), {
        label: t("Save 20% ({x})", { x: fmt(suggest) }),
        run: () => {
          update((s) => ({ ...s, savings: [{ id: uid(), amount: suggest, note: e.note ? t("From {x}", { x: e.note }) : t("From income"), date: today() }, ...s.savings] }));
          notify(t("{x} moved to savings", { x: fmt(suggest) }));
          flyCoins(visible("[data-fx=tank]") || visible("[data-fx-tab=income]"), visible("[data-fx=savings]") || visible("[data-fx-tab=savings]"), { count: 8 });
        },
      });
    } else if (e.kind === "expense") notify(t("Added {x} to {c}", { x: fmt(e.amount), c: t(CATEGORY_BY_ID[e.category]?.name || "Other") }), undo);
    else notify(t("{x} saved", { x: fmt(e.amount) }), undo);
    return ids.length;
  };

  const saveEdit = (kind, item) => {
    const old = state[kind].find((x) => x.id === item.id);
    const learn = kind === "expenses" && old && old.category !== item.category;
    update((s) => ({
      ...s,
      [kind]: s[kind].map((x) => (x.id === item.id ? { ...x, ...item } : x)),
      learned: learn ? learnFrom(s.learned, item.note || "", item.category) : s.learned,
    }));
    setEditing(null);
    notify(t("Saved"));
  };

  const remove = (kind, id) => {
    const at = state[kind].findIndex((x) => x.id === id);
    const item = state[kind][at];
    update((s) => ({ ...s, [kind]: s[kind].filter((x) => x.id !== id) }));
    setEditing(null);
    if (!item) return;
    notify(t("Deleted"), {
      label: t("Undo"),
      run: () =>
        update((s) => {
          if (s[kind].some((x) => x.id === id)) return s;
          const l = [...s[kind]];
          l.splice(Math.min(at, l.length), 0, item);
          return { ...s, [kind]: l };
        }),
    });
  };

  /** Swaps all data (sample, restore, erase) after keeping a safety copy of what was there. */
  const replaceAll = (next, reason) => {
    const old = changedElsewhere() || state;
    if (!keepSafetyCopy(old, reason)) {
      notify(t("Not done: there is no room for a safety copy. Download a backup first."));
      return false;
    }
    alreadySaved.current = null;
    setState(next);
    window.scrollTo({ top: 0 });
    if (next.onboarded && entryCount(old)) notify(t("Done. Your earlier data is kept."), { label: t("Undo"), run: () => setState(old) });
    return true;
  };

  const edit = (kind, item) => setEditing({ kind, item });
  const actions = { commit, update, notify, remove, edit, go, openSms: (text = "") => setSms(text || " "), openAdd: () => setShowAdd(true), replaceAll };

  const alerts = (
    <>
      {saveFailed && (
        <div className="alert" role="alert">
          {t("Taka can't save in this browser right now. New entries will be lost when you close it. Download a backup from Settings.")}
        </div>
      )}
      {damaged && (
        <div className="alert" role="alert">
          <span>{t("Your saved data could not be read. Nothing was deleted: an untouched copy is kept.")}</span>{" "}
          <button className="link-btn" onClick={() => saveFile(`taka-damaged-${today()}.json`, new Blob([damagedCopies().join("\n") || "{}"], { type: "application/json" }))}>
            {t("Download that copy")}
          </button>{" "}
          <button className="link-btn" onClick={() => setDamaged(false)}>
            {t("Hide")}
          </button>
        </div>
      )}
    </>
  );

  if (!state.onboarded) {
    return (
      <>
        {alerts}
        <Onboarding onDone={(s) => (entryCount(state) ? replaceAll(s, "start") : setState(s), window.scrollTo({ top: 0 }))} />
      </>
    );
  }

  const isTool = tab === "accounts" || TOOLS.some((x) => x.id === tab);
  const mainTab = isTool ? "more" : tab;
  const idx = TABS.findIndex((x) => x.id === mainTab);
  const props = { state, fmt, actions };
  const Tool = TOOLS.find((x) => x.id === tab)?.view;
  const view = {
    home: <HomeView {...props} />,
    spending: <SpendingView {...props} filter={spendFilter} setFilter={setSpendFilter} />,
    income: <IncomeView {...props} />,
    budget: <BudgetView {...props} />,
    savings: <SavingsView {...props} />,
    accounts: <AccountsView {...props} />,
    more: <MoreView {...props} />,
  }[tab] || (Tool && <Tool {...props} />);

  const realCopy = state.isSample && safetyCopies().find((c) => !c.sample);
  const backupAge = state.lastBackup ? daysBetween(state.lastBackup, today()) : null;
  const newSince = state.expenses.filter((e) => !state.lastBackup || e.date > state.lastBackup).length;
  const askBackup = !state.isSample && tab === "home" && newSince >= 20 && (backupAge === null || backupAge >= 14) && !(state.settings.backupLater > today());
  const setSetting = (patch) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  const hideBtn = (
    <button className="icon-btn" aria-label={hidden ? t("Show amounts") : t("Hide amounts")} aria-pressed={!!hidden} onClick={() => setSetting({ hidden: !hidden })}>
      {hidden ? <EyeOff size={20} /> : <Eye size={20} />}
    </button>
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <nav className="side-nav" aria-label={t("Main")} style={{ "--idx": idx }}>
          <span className="side-indicator" aria-hidden="true" />
          {TABS.map((x) => (
            <button key={x.id} data-fx-tab={x.id} className={`side-link ${mainTab === x.id ? "is-active" : ""}`} onClick={() => go(x.id)}>
              <x.icon size={18} aria-hidden /> {t(x.label)}
            </button>
          ))}
        </nav>
        <button className="side-link" onClick={() => setSetting({ hidden: !hidden })} aria-pressed={!!hidden}>
          {hidden ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />} {hidden ? t("Show amounts") : t("Hide amounts")}
        </button>
        <button className="side-link" onClick={() => setShowSettings(true)}>
          <Settings size={18} aria-hidden /> {t("Settings")}
        </button>
      </aside>

      <div className="main">
        <header className="topbar">
          <Brand />
          <span className="top-actions">
            {hideBtn}
            <button className="icon-btn" aria-label={t("Settings")} onClick={() => setShowSettings(true)}>
              <Settings size={20} />
            </button>
          </span>
        </header>
        <Microprint text="TAKA ৳ ০১২৩৪৫৬৭৮৯ ৳ SPEND · EARN · SAVE ৳ ১০০ ৳ ৫০০ ৳ ১০০০" />
        {alerts}

        {state.isSample && (
          <div className="sample-banner">
            <Info size={16} aria-hidden />
            <span>{t("You're looking at sample data.")}</span>
            {realCopy ? (
              <button className="link-btn" onClick={() => replaceAll(normalize(realCopy.state), "sample")}>
                {t("Back to my data")}
              </button>
            ) : confirmFresh ? (
              <>
                <button className="link-btn" onClick={() => (setConfirmFresh(false), replaceAll({ ...defaultState(), settings: { ...defaultState().settings, lang: state.settings.lang, digits: state.settings.digits } }, "sample"))}>
                  {t("Yes, clear everything here")}
                </button>
                <button className="link-btn quiet" onClick={() => setConfirmFresh(false)}>
                  {t("Cancel")}
                </button>
              </>
            ) : (
              <button className="link-btn" onClick={() => setConfirmFresh(true)}>
                {t("Start fresh")}
              </button>
            )}
          </div>
        )}
        {askBackup && (
          <div className="sample-banner">
            <Info size={16} aria-hidden />
            <span>{t("{n} entries since your last backup.", { n: fmt.digit(newSince) })}</span>
            <button className="link-btn" onClick={() => setShowSettings(true)}>
              {t("Back up")}
            </button>
            <button className="link-btn quiet" onClick={() => setSetting({ backupLater: addDays(today(), 7) })}>
              {t("Later")}
            </button>
          </div>
        )}

        <main className="content" key={tab}>
          {view}
        </main>
      </div>

      {tab !== "home" && (
        <button className="fab" aria-label={t("Add expense or income")} onClick={() => setShowAdd(true)}>
          <Plus size={26} />
        </button>
      )}

      <nav className="bottom-nav" aria-label={t("Main")} style={{ "--idx": idx }}>
        <span className="bn-indicator" aria-hidden="true">
          <span>৳</span>
        </span>
        {TABS.map((x) => (
          <button key={x.id} data-fx-tab={x.id} className={`bn-item ${mainTab === x.id ? "is-active" : ""}`} onClick={() => go(x.id)} aria-current={mainTab === x.id ? "page" : undefined}>
            <x.icon size={20} aria-hidden />
            <span>{t(x.label)}</span>
          </button>
        ))}
      </nav>

      {showAdd && (
        <Modal title={t("Add")} onClose={() => setShowAdd(false)}>
          <QuickAdd {...props} autoFocus onAdded={() => setShowAdd(false)} />
        </Modal>
      )}
      {sms && <SmsSheet {...props} text={sms} onClose={() => setSms("")} />}
      {editing && <EditModal state={state} fmt={fmt} editing={editing} onSave={saveEdit} onDelete={remove} onClose={() => setEditing(null)} />}
      {showSettings && <SettingsModal state={state} actions={actions} fmt={fmt} onClose={() => setShowSettings(false)} />}

      {toast && (
        <div className="toast" role="status" key={toast.key}>
          <span>{toast.msg}</span>
          {toast.action && (
            <button
              className="toast-action"
              onClick={() => {
                setToast(null);
                toast.action.run();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <TakaMark />
      <span className="wordmark">{APP_NAME.toLowerCase()}</span>
    </div>
  );
}



// ======================================================================
// Home / dashboard
// ======================================================================
function HomeView({ state, fmt, actions }) {
  const key = currentMonth();
  const bud = budgetFor(state, key);
  const sums = totals(state);
  const monthIncome = inMonth(state.income, key).reduce((a, x) => a + x.amount, 0);
  const cats = byCategory(inMonth(state.expenses, key));
  const recent = [...state.expenses.map((e) => ({ ...e, kind: "expenses" })), ...state.income.map((i) => ({ ...i, kind: "income" }))]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, 6);

  return (
    <div className="stack">
      <section className="hero-card">
        <p className="eyebrow">{monthLabel(key)}</p>
        <h1 className="h1 hero-q">
          {tx("What did you {spend}?", { spend: <em key="s">{t("spend")}</em> })}
        </h1>
        <QuickAdd state={state} fmt={fmt} actions={actions} />
      </section>

      <BudgetCard bud={bud} fmt={fmt} monthKeyStr={key} onOpen={() => actions.go("budget")} serial={state.expenses.length + state.income.length} />

      <SafeCard state={state} fmt={fmt} actions={actions} />
      <ComingUp state={state} fmt={fmt} actions={actions} max={4} />

      <div className="tiles">
        <Tile label={t("Spending money")} value={<Money value={sums.available} fmt={fmt} />} hint={t("Income minus spending and savings")} onClick={() => actions.go("income")} negative={sums.available < 0} />
        <Tile label={t("Savings")} value={<Money value={sums.saved} fmt={fmt} />} hint={t("Kept apart from spending")} onClick={() => actions.go("savings")} kind="save" />
        <Tile label={t("Income this month")} value={<Money value={monthIncome} fmt={fmt} />} hint={t("{n} payments", { n: fmt.digit(inMonth(state.income, key).length) })} onClick={() => actions.go("income")} kind="in" />
      </div>

      <section className="card">
        <div className="card-head">
          <h2 className="h2">{t("Where it went")}</h2>
          <button className="link-btn" onClick={() => actions.go("spending")}>
            {t("All spending")}
          </button>
        </div>
        {cats.length ? (
          <CategoryBars cats={cats} fmt={fmt} onPick={(id) => actions.go("spending", id)} />
        ) : (
          <Empty text={t("Nothing spent this month yet. Type something like “lunch 250” above.")} />
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="h2">{t("Last 6 months")}</h2>
        </div>
        <TrendChart state={state} fmt={fmt} />
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="h2">{t("Recent")}</h2>
        </div>
        {recent.length ? (
          <ul className="txn-list">
            {recent.map((r) => (
              <TxnRow key={r.id} item={r} kind={r.kind} state={state} fmt={fmt} onClick={() => actions.edit(r.kind, r)} showDate />
            ))}
          </ul>
        ) : (
          <Empty text={t("Your expenses and income will show up here.")} />
        )}
      </section>
    </div>
  );
}

function BudgetCard({ bud, fmt, monthKeyStr, onOpen, compact, serial = 0 }) {
  const status = budgetStatus(bud);
  const ratioLeft = bud.total > 0 ? Math.max(0, bud.left) / bud.total : 0;
  const isCurrent = monthKeyStr === currentMonth();
  const daysLeft = isCurrent ? daysInMonth(monthKeyStr) - new Date().getDate() + 1 : 0;
  const perDay = isCurrent && bud.left > 0 ? bud.left / daysLeft : 0;
  const statusText = { ok: t("On track"), close: t("Close to limit"), over: t("Over budget"), empty: t("No budget yet") }[status];
  const [y, m] = monthKeyStr.split("-");
  const serialNo = `${fmt.digit(y.slice(2))}·${fmt.digit(m)}·${fmt.digit(String(serial).padStart(4, "0"))}`;

  return (
    <section className={`note-card status-${status}`}>
      <Guilloche className="note-rosette spin-slow" />
      <div className="note-top">
        <span className="note-kicker">{compact ? t("Budget note") : t("This month's budget")}</span>
        <span className="note-serial num">No. {serialNo}</span>
      </div>
      <div className="note-body">
        <TakaTank ratio={ratioLeft} status={status} label={t("{p}% of the budget left", { p: fmt.digit(Math.round(ratioLeft * 100)) })} />
        <div className="note-info">
          <span className={`status-pill s-${status}`}>{statusText}</span>
          <p className="label">{bud.left >= 0 ? t("Left to spend") : t("Overspent by")}</p>
          <p className="big">
            <Money value={Math.abs(bud.left)} fmt={fmt} />
          </p>
          <p className="note-pct num">
            {fmt.digit(Math.round(ratioLeft * 100))}% <span>{t("left")}</span>
          </p>
          {perDay > 0 && (
            <p className="per-day">
              <Money value={Math.floor(perDay)} fmt={fmt} className="mid" />
              <span className="tiny muted">
                {" "}
                {t(daysLeft === 1 ? "a day for {n} day" : "a day for {n} days", { n: fmt.digit(daysLeft) })}
              </span>
            </p>
          )}
        </div>
      </div>
      <p className="meter-caption">
        {tx("{a} spent of {b}", {
          a: <span key="a" className="num">{fmt(bud.spent)}</span>,
          b: <span key="b" className="num">{fmt(bud.total)}</span>,
        })}
        {bud.mode === "percent" && (
          <span className="muted">
            {" "}
            · {t(bud.parts.length === 1 ? "from {n} payment" : "from {n} payments", { n: fmt.digit(bud.parts.length) })}
            {bud.capped ? ` (${t("capped")})` : bud.floored ? ` (${t("minimum")})` : ""}
          </span>
        )}
      </p>
      {bud.mode === "percent" && bud.total === 0 && <p className="note">{t("Your budget grows when you add income. Add a payment and part of it pours into the ৳.")}</p>}
      {onOpen && (
        <button className="link-btn" onClick={onOpen}>
          {t("Change how the budget works")} →
        </button>
      )}
    </section>
  );
}


function CategoryBars({ cats, fmt, onPick }) {
  const total = cats.reduce((a, c) => a + c.amount, 0);
  const max = cats[0]?.amount || 1;
  return (
    <ul className="cat-bars">
      {cats.map((c, i) => {
        const Icon = catIcon(c.id);
        return (
          <li key={c.id} style={{ "--i": i }}>
            <button className="cat-row" onClick={() => onPick?.(c.id)}>
              <span className="cat-icon" aria-hidden>
                <Icon size={16} />
              </span>
              <span className="cat-name">{t(c.cat.name)}</span>
              <span className="cat-amt num">{fmt(c.amount)}</span>
              <span className="cat-pct num muted">{fmt.digit(Math.round((c.amount / total) * 100))}%</span>
              <span className="cat-track" aria-hidden>
                <span style={{ width: `${(c.amount / max) * 100}%` }} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function barPath(x, y, w, h, r) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  const b = y + h;
  return `M${x},${b} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${b} Z`;
}

function TrendChart({ state, fmt }) {
  const cm = currentMonth();
  const months = Array.from({ length: 6 }, (_, i) => addMonths(cm, i - 5));
  const data = months.map((k) => ({
    key: k,
    income: inMonth(state.income, k).reduce((a, x) => a + x.amount, 0),
    spent: inMonth(state.expenses, k).reduce((a, x) => a + x.amount, 0),
    budget: budgetFor(state, k).total,
  }));
  const [sel, setSel] = useState(5);
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.spent]));
  const nice = niceMax(max);
  const W = 560, H = 190, padL = 8, padR = 8, padT = 10, padB = 26;
  const plotH = H - padT - padB;
  const groupW = (W - padL - padR) / data.length;
  const barW = Math.min(22, groupW * 0.28);
  const y = (v) => padT + plotH - (v / nice) * plotH;
  const s = data[sel];

  return (
    <div className="trend">
      <div className="legend">
        <span>
          <i className="sw sw-in" /> {t("Income")}
        </span>
        <span>
          <i className="sw sw-out" /> {t("Spent")}
        </span>
        <span>
          <i className="sw sw-bud" /> {t("Budget")}
        </span>
      </div>
      <p className="trend-readout">
        <strong>{monthLabel(s.key)}</strong>
        <span>
          {t("Income")} <b className="num">{fmt(s.income)}</b>
        </span>
        <span>
          {t("Spent")} <b className="num">{fmt(s.spent)}</b>
        </span>
        <span>
          {t("Budget")} <b className="num">{fmt(s.budget)}</b>
        </span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="trend-svg" role="img" aria-label={t("Income, spending and budget for the last six months")}>
        {[0.5, 1].map((f) => (
          <line key={f} x1={padL} x2={W - padR} y1={y(nice * f)} y2={y(nice * f)} className="grid" />
        ))}
        <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} className="axis" />
        {data.map((d, i) => {
          const cx = padL + groupW * i + groupW / 2;
          return (
            <g key={d.key} onMouseEnter={() => setSel(i)} onClick={() => setSel(i)} className={`tg ${i === sel ? "is-sel" : ""}`}>
              <rect x={cx - groupW / 2} y={padT} width={groupW} height={plotH + padB} className="hit" />
              <path d={barPath(cx - barW - 1, y(d.income), barW, y(0) - y(d.income), 4)} className="bar-in" />
              <path d={barPath(cx + 1, y(d.spent), barW, y(0) - y(d.spent), 4)} className="bar-out" />
              {d.budget > 0 && <line x1={cx - barW - 6} x2={cx + barW + 6} y1={y(Math.min(d.budget, nice))} y2={y(Math.min(d.budget, nice))} className="bud-line" />}
              <text x={cx} y={H - 8} textAnchor="middle" className="tick">
                {monthLabel(d.key, true)}
              </text>
            </g>
          );
        })}
        <text x={W - padR} y={y(nice) - 3} textAnchor="end" className="tick">
          {fmt(nice)}
        </text>
      </svg>
    </div>
  );
}

function niceMax(v) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return n * p;
}

// ======================================================================
// Spending
// ======================================================================
function MonthNav({ value, onChange }) {
  const isCurrent = value === currentMonth();
  return (
    <div className="month-nav">
      <button className="icon-btn" aria-label={t("Previous month")} onClick={() => onChange(addMonths(value, -1))}>
        <ChevronLeft size={20} />
      </button>
      <span className="month-label">{monthLabel(value)}</span>
      <button className="icon-btn" aria-label={t("Next month")} onClick={() => onChange(addMonths(value, 1))} disabled={isCurrent}>
        <ChevronRight size={20} />
      </button>
    </div>
  );
}

function groupByDay(list) {
  const groups = {};
  for (const x of list) (groups[x.date] ||= []).push(x);
  return Object.entries(groups).sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

function SpendingView({ state, fmt, actions, filter, setFilter }) {
  const [key, setKey] = useState(currentMonth());
  const monthExp = inMonth(state.expenses, key);
  const cats = byCategory(monthExp);
  const shown = filter ? monthExp.filter((e) => e.category === filter) : monthExp;
  const total = shown.reduce((a, x) => a + x.amount, 0);
  const bud = budgetFor(state, key);
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const found = query
    ? [...state.expenses.map((e) => ({ ...e, kind: "expenses" })), ...state.income.map((i) => ({ ...i, kind: "income" }))]
        .filter((x) => `${x.note || x.source || ""} ${CATEGORY_BY_ID[x.category]?.name || ""} ${t(CATEGORY_BY_ID[x.category]?.name || "")} ${x.amount}`.toLowerCase().includes(query))
        .sort((a, b) => (a.date < b.date ? 1 : -1))
    : [];
  const undated = state.expenses.filter((e) => !validDate(e.date));

  return (
    <div className="stack">
      <div className="page-head">
        <h1 className="h1">{t("Spending")}</h1>
        <MonthNav value={key} onChange={setKey} />
      </div>

      <label className="search">
        <Search size={17} aria-hidden />
        <input id="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search every month")} aria-label={t("Search every month")} />
      </label>
      {query && (
        <section className="card">
          <div className="day-head">
            <span>{t("{n} found", { n: fmt.digit(found.length) })}</span>
            <span className="num">{fmt(found.reduce((a, x) => a + (x.kind === "income" ? 0 : x.amount), 0))} {t("spent")}</span>
          </div>
          {found.length ? (
            <ul className="txn-list">
              {found.slice(0, 60).map((x) => (
                <TxnRow key={x.id} item={x} kind={x.kind} state={state} fmt={fmt} onClick={() => actions.edit(x.kind, x)} showDate />
              ))}
            </ul>
          ) : (
            <Empty text={t("Nothing matches.")} />
          )}
        </section>
      )}
      {undated.length > 0 && (
        <section className="card">
          <h2 className="h2">{t("These need a date")}</h2>
          <ul className="txn-list">
            {undated.map((e) => (
              <TxnRow key={e.id} item={e} kind="expenses" state={state} fmt={fmt} onClick={() => actions.edit("expenses", e)} />
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <div className="sum-row">
          <div>
            <p className="label">{filter ? t(CATEGORY_BY_ID[filter]?.name || "Other") : t("Total spent")}</p>
            <p className="big">
              <Money value={total} fmt={fmt} />
            </p>
          </div>
          {!filter && bud.total > 0 && (
            <p className="muted right">
              {tx("of {x} budget", { x: <span key="x" className="num">{fmt(bud.total)}</span> })}
            </p>
          )}
        </div>
        {cats.length > 0 && (
          <div className="chips wrap" role="radiogroup" aria-label={t("Filter by category")}>
            <button className={`chip ${!filter ? "on" : ""}`} role="radio" aria-checked={!filter} onClick={() => setFilter(null)}>
              {t("All")}
            </button>
            {cats.map((c) => {
              const Icon = catIcon(c.id);
              return (
                <button key={c.id} role="radio" aria-checked={filter === c.id} className={`chip ${filter === c.id ? "on" : ""}`} onClick={() => setFilter(filter === c.id ? null : c.id)}>
                  <Icon size={14} aria-hidden /> {t(c.cat.name)} <span className="num muted">{fmt(c.amount)}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {!filter && cats.length > 0 && (
        <section className="card">
          <h2 className="h2">{t("By category")}</h2>
          <CategoryBars cats={cats} fmt={fmt} onPick={setFilter} />
        </section>
      )}

      <section className="card">
        {shown.length ? (
          groupByDay(shown).map(([date, items]) => (
            <div key={date} className="day-group">
              <div className="day-head">
                <span>{dayLabel(date)}</span>
                <span className="num">{fmt(items.reduce((a, x) => a + x.amount, 0))}</span>
              </div>
              <ul className="txn-list">
                {items.map((e) => (
                  <TxnRow key={e.id} item={e} kind="expenses" state={state} fmt={fmt} onClick={() => actions.edit("expenses", e)} />
                ))}
              </ul>
            </div>
          ))
        ) : (
          <Empty text={t("No spending in {m}.", { m: monthLabel(key) })} />
        )}
      </section>
    </div>
  );
}

function TxnRow({ item, kind, state, fmt, onClick, showDate }) {
  const isIncome = kind === "income";
  const Icon = isIncome ? ArrowDownLeft : catIcon(item.category);
  const acc = state.accounts.find((a) => a.id === item.accountId);
  const sub = [isIncome ? t("Income") : t(CATEGORY_BY_ID[item.category]?.name || "Other"), item.qty && `${fmt.digit(item.qty.n)} ${t(item.qty.unit)}`, acc?.name, showDate ? dayLabel(item.date) : null].filter(Boolean).join(" · ");
  return (
    <li>
      <button className="txn" onClick={onClick}>
        <span className={`cat-icon ${isIncome ? "is-in" : ""}`} aria-hidden>
          <Icon size={16} />
        </span>
        <span className="txn-main">
          <span className="txn-title">{isIncome ? item.source : item.note}</span>
          <span className="tiny muted">{sub}</span>
        </span>
        <span className={`num txn-amt ${isIncome ? "pos" : ""}`}>{isIncome ? fmt(item.amount, { sign: true }) : fmt(-item.amount)}</span>
      </button>
    </li>
  );
}

// ======================================================================
// Income
// ======================================================================
function IncomeView({ state, fmt, actions }) {
  const b = state.settings.budget;
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState("");
  const [date, setDate] = useState(today());
  const [accountId, setAccountId] = useState("");
  const [counts, setCounts] = useState(true);
  const [err, setErr] = useState("");

  const amt = num(amount);
  const spread = Math.max(1, num(b.spreadMonths) || 1);
  const share = (amt * num(b.percent)) / 100;

  const cm = currentMonth();
  const thisMonth = inMonth(state.income, cm).reduce((a, x) => a + x.amount, 0);
  const last6 = Array.from({ length: 6 }, (_, i) => inMonth(state.income, addMonths(cm, -i)).reduce((a, x) => a + x.amount, 0));
  const avg = last6.reduce((a, x) => a + x, 0) / 6;
  const best = Math.max(...last6);

  const byMonth = {};
  for (const i of state.income) (byMonth[monthKey(i.date)] ||= []).push(i);
  const months = Object.keys(byMonth).sort().reverse();

  const submit = (e) => {
    e.preventDefault();
    if (amt <= 0) return setErr(t("Enter how much you got paid."));
    if (!validDate(date)) return setErr(t("Pick a date."));
    actions.commit([{ kind: "income", amount: amt, note: source.trim(), date, accountId: accountId || null, countsToBudget: counts }]);
    stamp(e.currentTarget, `${t("RECEIVED")} ${fmt(amt)}`, "in");
    rainInto(visible("[data-fx-tab=income]"), { count: 10 });
    setAmount("");
    setSource("");
    setErr("");
  };

  return (
    <div className="stack">
      <div className="page-head">
        <h1 className="h1">{t("Income")}</h1>
      </div>

      <div className="tiles">
        <div className="tile static">
          <span className="label">{t("This month")}</span>
          <span className="tile-value">
            <Money value={Math.round(thisMonth)} fmt={fmt} />
          </span>
        </div>
        <div className="tile static">
          <span className="label">{t("Monthly average")}</span>
          <span className="tile-value">
            <Money value={Math.round(avg)} fmt={fmt} />
          </span>
          <span className="tiny muted">{t("last 6 months")}</span>
        </div>
        <div className="tile static">
          <span className="label">{t("Best month")}</span>
          <span className="tile-value">
            <Money value={Math.round(best)} fmt={fmt} />
          </span>
          <span className="tiny muted">{t("last 6 months")}</span>
        </div>
      </div>

      <form className="card form" onSubmit={submit}>
        <h2 className="h2">{t("Add a payment")}</h2>
        <p className="muted small">{t("Salary, a client paying you, a gift, anything. Add it the day it lands.")}</p>
        <div className="grid-2">
          <Field label={t("Amount")} id="inc-amount">
            <MoneyInput id="inc-amount" symbol={fmt.symbol} value={amount} onChange={setAmount} />
          </Field>
          <Field label={t("From")} id="inc-source">
            <input id="inc-source" value={source} onChange={(e) => setSource(e.target.value)} placeholder={t("Client, job, side project…")} />
          </Field>
          <Field label={t("Date")} id="inc-date">
            <input id="inc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          {state.accounts.length > 0 && (
            <Field label={t("Into account (optional)")} id="inc-acc">
              <select id="inc-acc" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">{t("No account")}</option>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {b.mode === "percent" && (
          <label className="check">
            <input id="inc-counts" type="checkbox" checked={counts} onChange={(e) => setCounts(e.target.checked)} />
            <span>
              {tx("Add {p} to my budget", { p: <b key="p">{fmt.digit(b.percent)}%</b> })}
              {amt > 0 && counts && (
                <>
                  {" "}
                  = <b className="num">{fmt(share)}</b>
                  {spread > 1 && <>, {t("{x} a month for {n} months", { x: fmt(share / spread), n: fmt.digit(spread) })}</>}
                </>
              )}
            </span>
          </label>
        )}
        {err && <p className="field-error">{err}</p>}
        <button className="btn primary" type="submit">
          {t("Add income")}
        </button>
      </form>

      <section className="card">
        <h2 className="h2">{t("All income")}</h2>
        {months.length ? (
          months.map((m) => (
            <div key={m} className="day-group">
              <div className="day-head">
                <span>{validDate(`${m}-01`) ? monthLabel(m) : t("No date")}</span>
                <span className="num">{fmt(byMonth[m].reduce((a, x) => a + x.amount, 0))}</span>
              </div>
              <ul className="txn-list">
                {byMonth[m]
                  .sort((a, c) => (a.date < c.date ? 1 : -1))
                  .map((i) => (
                    <li key={i.id}>
                      <button className="txn" onClick={() => actions.edit("income", i)}>
                        <span className="cat-icon is-in" aria-hidden>
                          <ArrowDownLeft size={16} />
                        </span>
                        <span className="txn-main">
                          <span className="txn-title">{i.source}</span>
                          <span className="tiny muted">
                            {dayLabel(i.date)}
                            {b.mode === "percent" && ` · ${i.budgetPct ? t("{x} to budget", { x: `${fmt((i.amount * i.budgetPct) / 100)} (${fmt.digit(i.budgetPct)}%)` }) : t("not in budget")}`}
                          </span>
                        </span>
                        <span className="num txn-amt pos">{fmt(i.amount, { sign: true })}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))
        ) : (
          <Empty text={t("No income yet. Add your first payment above.")} />
        )}
      </section>
    </div>
  );
}

// ======================================================================
// Budget
// ======================================================================
function BudgetView({ state, fmt, actions }) {
  const [key, setKey] = useState(currentMonth());
  const b = state.settings.budget;
  const bud = budgetFor(state, key);
  const setB = (patch) => actions.update((s) => ({ ...s, settings: { ...s.settings, budget: { ...s.settings.budget, ...patch } } }));
  const example = 10000;
  const spread = Math.max(1, num(b.spreadMonths) || 1);
  const exShare = (example * num(b.percent)) / 100;
  const outdated = state.income.some((i) => i.budgetPct && (i.budgetPct !== num(b.percent) || (i.spread || 1) !== spread));

  const applyAll = () => {
    actions.update((s) => ({ ...s, income: s.income.map((i) => (i.budgetPct ? { ...i, budgetPct: num(b.percent), spread } : i)) }));
    actions.notify(t("Updated all past income to the new rule"));
  };

  const history = Array.from({ length: 6 }, (_, i) => addMonths(currentMonth(), -i)).map((k) => ({ key: k, ...budgetFor(state, k) }));

  return (
    <div className="stack">
      <div className="page-head">
        <h1 className="h1">{t("Budget")}</h1>
        <MonthNav value={key} onChange={setKey} />
      </div>

      <BudgetCard bud={bud} fmt={fmt} monthKeyStr={key} compact />

      <section className="card form">
        <h2 className="h2">{t("How your budget is set")}</h2>
        <div className="mode-pick" role="radiogroup" aria-label={t("Budget type")}>
          <button role="radio" aria-checked={b.mode === "fixed"} className={`mode ${b.mode === "fixed" ? "on" : ""}`} onClick={() => setB({ mode: "fixed" })}>
            <strong>{t("Same amount every month")}</strong>
            <span>{t("Best if you get a regular salary.")}</span>
          </button>
          <button role="radio" aria-checked={b.mode === "percent"} className={`mode ${b.mode === "percent" ? "on" : ""}`} onClick={() => setB({ mode: "percent" })}>
            <strong>{t("Grows with what I earn")}</strong>
            <span>{t("Best for freelance or irregular pay. A share of every payment becomes budget.")}</span>
          </button>
        </div>

        {b.mode === "fixed" ? (
          <Field label={t("Monthly budget")} id="b-fixed">
            <MoneyInput id="b-fixed" symbol={fmt.symbol} value={b.fixedAmount} onChange={(v) => setB({ fixedAmount: v })} />
          </Field>
        ) : (
          <>
            <Field label={t("Share of each payment that goes to budget: {p}%", { p: fmt.digit(b.percent) })} id="b-pct">
              <input id="b-pct" type="range" min="5" max="100" step="5" value={b.percent} onChange={(e) => setB({ percent: Number(e.target.value) })} />
            </Field>
            <Field label={t("Spread each payment over")} id="b-spread">
              <div className="seg seg-wide" role="radiogroup" id="b-spread">
                {[1, 2, 3, 6].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={spread === n} className={spread === n ? "on" : ""} onClick={() => setB({ spreadMonths: n })}>
                    {n === 1 ? t("Same month") : t("{n} months", { n: fmt.digit(n) })}
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid-2">
              <Field label={t("Never less than (optional)")} id="b-min">
                <MoneyInput id="b-min" symbol={fmt.symbol} value={b.min} onChange={(v) => setB({ min: v })} placeholder={t("No minimum")} />
              </Field>
              <Field label={t("Never more than (optional)")} id="b-max">
                <MoneyInput id="b-max" symbol={fmt.symbol} value={b.max} onChange={(v) => setB({ max: v })} placeholder={t("No limit")} />
              </Field>
            </div>
            <div className="example">
              <p className="label">{t("Example")}</p>
              <p>
                {t(
                  spread > 1
                    ? "You get paid {a}. {b} goes to your budget, as {c} a month for {n} months. The other {d} stays as spending money you can save or keep as a buffer."
                    : "You get paid {a}. {b} goes to your budget for that month. The other {d} stays as spending money you can save or keep as a buffer.",
                  { a: fmt(example), b: fmt(exShare), c: fmt(exShare / spread), n: fmt.digit(spread), d: fmt(example - exShare) }
                )}
              </p>
              {(b.min !== "" || b.max !== "") && (
                <p className="muted small">
                  {b.min !== "" && `${t("If payments add up to less than {x} in a month, your budget is still {x}.", { x: fmt(num(b.min)) })} `}
                  {b.max !== "" && t("It never goes above {x}, even in a big month.", { x: fmt(num(b.max)) })}
                </p>
              )}
            </div>
            {outdated && (
              <div className="note">
                {t("Changes apply to new income. Past payments keep the rule they were added with.")}{" "}
                <button className="link-btn" onClick={applyAll}>
                  {t("Apply new rule to all past income")}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {bud.mode === "percent" && (
        <section className="card">
          <h2 className="h2">{t("Where the {m} budget comes from", { m: monthLabel(key) })}</h2>
          {bud.parts.length ? (
            <ul className="txn-list">
              {bud.parts.map((p) => (
                <li key={p.income.id} className="src-row">
                  <span className="txn-main">
                    <span className="txn-title">{p.income.source}</span>
                    <span className="tiny muted">
                      {fmt(p.income.amount)} · {dayLabel(p.income.date)} · {fmt.digit(p.pct)}%{p.spread > 1 ? ` · ${t("month {a} of {b}", { a: fmt.digit(p.offset + 1), b: fmt.digit(p.spread) })}` : ""}
                    </span>
                  </span>
                  <span className="num">{fmt(p.share, { sign: true })}</span>
                </li>
              ))}
              {(bud.capped || bud.floored) && (
                <li className="src-row">
                  <span className="txn-main">
                    <span className="txn-title">{bud.capped ? t("Capped at your maximum") : t("Raised to your minimum")}</span>
                  </span>
                  <span className="num">{fmt(bud.total - bud.raw, { sign: true })}</span>
                </li>
              )}
            </ul>
          ) : (
            <Empty text={bud.floored ? t("No income counted this month, so your minimum of {x} applies.", { x: fmt(bud.total) }) : t("No income counted toward this month yet.")} />
          )}
        </section>
      )}

      <section className="card">
        <h2 className="h2">{t("Past months")}</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t("Month")}</th>
                <th className="r">{t("Budget")}</th>
                <th className="r">{t("Spent")}</th>
                <th className="r">{t("Left")}</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.key}>
                  <td>{monthLabel(h.key)}</td>
                  <td className="r num">{fmt(h.total)}</td>
                  <td className="r num">{fmt(h.spent)}</td>
                  <td className={`r num ${h.left < 0 ? "neg" : ""}`}>{fmt(h.left)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ======================================================================
// Savings
// ======================================================================
function SavingsView({ state, fmt, actions }) {
  const sums = totals(state);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [goalId, setGoalId] = useState("");
  const [editGoal, setEditGoal] = useState(false);
  const goal = num(state.settings.savingsGoal);
  const pct = goal > 0 ? Math.min(100, (sums.saved / goal) * 100) : 0;
  const thisMonth = inMonth(state.savings, currentMonth()).reduce((a, x) => a + x.amount, 0);
  const btnIn = useRef(null);
  const btnOut = useRef(null);
  const coins = goal > 0 ? Math.round((Math.min(sums.saved, goal) / goal) * 14) : Math.min(14, Math.ceil(Math.log2(Math.max(1, sums.saved / 1000) + 1) * 2));

  const move = (dir) => {
    const amt = num(amount);
    if (amt <= 0) return setErr(t("Enter an amount first."));
    if (dir < 0 && amt > sums.saved) return setErr(t("You only have {x} in savings.", { x: fmt(sums.saved) }));
    actions.update((s) => ({ ...s, savings: [{ id: uid(), amount: amt * dir, note: note.trim(), date: today(), ...(goalId ? { goalId } : {}) }, ...s.savings] }));
    actions.notify(t(dir > 0 ? "{x} moved to savings" : "{x} taken out of savings", { x: fmt(amt) }));
    const pot = visible("[data-fx=savings]");
    if (dir > 0) {
      flyCoins(btnIn.current, pot, { count: 9 });
      if (goal > 0 && sums.saved < goal && sums.saved + amt >= goal) setTimeout(() => burst(pot, { count: 36 }), 900);
    } else {
      flyCoins(pot, btnOut.current, { count: 5, kind: "pink" });
    }
    setAmount("");
    setNote("");
    setErr("");
  };

  return (
    <div className="stack">
      <div className="page-head">
        <h1 className="h1">{t("Savings")}</h1>
      </div>

      <section className="card savings-hero">
        <CoinStack count={sums.saved > 0 ? Math.max(1, coins) : 0} />
        <p className="label">{t("Saved so far")}</p>
        <p className="huge">
          <Money value={sums.saved} fmt={fmt} />
        </p>
        <p className="muted small">
          {thisMonth !== 0 ? (
            <>
              <span className="num">{fmt(thisMonth, { sign: true })}</span> {t("this month")} ·{" "}
            </>
          ) : null}
          {t("Spending money")}: <span className="num">{fmt(sums.available)}</span>
        </p>
        {goal > 0 && !editGoal && (
          <div className="goal">
            <div className="meter savings">
              <span style={{ width: `${pct}%` }} />
            </div>
            <p className="meter-caption">
              {tx("{p} of your {x} goal", { p: <span key="p" className="num">{fmt.digit(Math.round(pct))}%</span>, x: <span key="x" className="num">{fmt(goal)}</span> })} ·{" "}
              <button className="link-btn" onClick={() => setEditGoal(true)}>
                {t("Change goal")}
              </button>
            </p>
          </div>
        )}
        {(goal <= 0 || editGoal) && (
          <div className="goal-edit">
            <Field label={t("Savings goal (optional)")} id="s-goal">
              <MoneyInput
                id="s-goal"
                symbol={fmt.symbol}
                value={state.settings.savingsGoal}
                onChange={(v) => actions.update((s) => ({ ...s, settings: { ...s.settings, savingsGoal: v } }))}
                placeholder={t("e.g. {x}", { x: fmt.digit(100000) })}
              />
            </Field>
            {editGoal && (
              <button className="btn" onClick={() => setEditGoal(false)}>
                {t("Done")}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="card form">
        <h2 className="h2">{t("Move money")}</h2>
        <p className="muted small">{t("Savings is one pot, separate from the money you spend. It is not linked to any bank or bKash account.")}</p>
        <div className="grid-2">
          <Field label={t("Amount")} id="s-amount">
            <MoneyInput id="s-amount" symbol={fmt.symbol} value={amount} onChange={setAmount} />
          </Field>
          <Field label={t("Note (optional)")} id="s-note">
            <input id="s-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Emergency fund, new laptop…")} />
          </Field>
        </div>
        {state.goals.length > 0 && (
          <Field label={t("For a goal (optional)")} id="s-goal-for">
            <select id="s-goal-for" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">{t("General savings")}</option>
              {state.goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {sums.available > 0 && (
          <div className="chips wrap">
            {[10, 20, 30, 50].map((p) => (
              <button key={p} type="button" className="chip" onClick={() => setAmount(String(Math.round((sums.available * p) / 100)))}>
                {t("{p}% of spending money", { p: fmt.digit(p) })}
              </button>
            ))}
          </div>
        )}
        {err && <p className="field-error">{err}</p>}
        <div className="btn-row">
          <button className="btn primary" onClick={() => move(1)} ref={btnIn}>
            <ArrowDownLeft size={16} aria-hidden /> {t("Put in savings")}
          </button>
          <button className="btn" onClick={() => move(-1)} ref={btnOut}>
            <ArrowUpRight size={16} aria-hidden /> {t("Take out")}
          </button>
        </div>
      </section>

      <section className="card">
        <h2 className="h2">{t("History")}</h2>
        {state.savings.length ? (
          <ul className="txn-list">
            {[...state.savings]
              .sort((a, b) => (a.date < b.date ? 1 : -1))
              .map((s) => (
                <li key={s.id} className="src-row">
                  <span className={`cat-icon ${s.amount > 0 ? "is-save" : ""}`} aria-hidden>
                    {s.amount > 0 ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                  </span>
                  <span className="txn-main">
                    <span className="txn-title">{s.note || (s.amount > 0 ? t("Added to savings") : t("Taken out"))}</span>
                    <span className="tiny muted">{dayLabel(s.date)}</span>
                  </span>
                  <span className="num">{fmt(s.amount, { sign: true })}</span>
                  <button className="icon-btn sm" aria-label={t("Edit")} onClick={() => actions.edit("savings", s)}>
                    <Pencil size={15} />
                  </button>
                  <button className="icon-btn sm" aria-label={t("Delete")} onClick={() => actions.remove("savings", s.id)}>
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
          </ul>
        ) : (
          <Empty text={t("Nothing saved yet. Move some money in when you get paid.")} />
        )}
      </section>
    </div>
  );
}

// ======================================================================
// Accounts (optional)
// ======================================================================
function AccountsView({ state, fmt, actions }) {
  const [name, setName] = useState("");
  const [bal, setBal] = useState("");
  const [editId, setEditId] = useState(null);
  const [editVal, setEditVal] = useState("");
  const [confirmDel, setConfirmDel] = useState(null);
  const rows = state.accounts.map((a) => ({ ...a, balance: accountBalance(state, a) }));
  const total = rows.reduce((x, r) => x + r.balance, 0);

  const add = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    actions.update((s) => ({ ...s, accounts: [...s.accounts, { id: uid(), name: name.trim(), opening: num(bal) }] }));
    actions.notify(t("{x} added", { x: name.trim() }));
    setName("");
    setBal("");
  };

  const [gap, setGap] = useState(null); // { acc, diff }: the counted amount is different from what Taka expected
  const setBalance = (acc) => {
    const diff = Math.round((num(editVal) - accountBalance(state, acc)) * 100) / 100;
    if (!diff) return setEditId(null);
    setGap({ acc, diff });
  };
  const correct = ({ acc, diff }) => {
    actions.update((s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === acc.id ? { ...a, opening: num(a.opening) + diff } : a)) }));
    setEditId(null);
    setGap(null);
    actions.notify(t("{x} updated", { x: acc.name }));
  };
  const logGap = ({ acc, diff }) => {
    actions.commit([
      diff < 0
        ? { kind: "expense", amount: -diff, category: "other", note: t("Forgotten spending"), date: today(), accountId: acc.id }
        : { kind: "income", amount: diff, note: t("Forgotten income"), date: today(), accountId: acc.id },
    ]);
    setEditId(null);
    setGap(null);
  };

  const [mv, setMv] = useState({ from: "", to: "", amount: "", fee: "" });
  const [mvErr, setMvErr] = useState("");
  const move = (e) => {
    e.preventDefault();
    if (num(mv.amount) <= 0) return setMvErr(t("Enter an amount first."));
    if (!mv.from || !mv.to || mv.from === mv.to) return setMvErr(t("Pick two different accounts."));
    const list = [{ kind: "transfer", amount: num(mv.amount), from: mv.from, to: mv.to, date: today(), note: "" }];
    if (num(mv.fee) > 0) list.push({ kind: "expense", amount: num(mv.fee), category: "fees", note: t("Transfer fee"), date: today(), accountId: mv.from });
    actions.commit(list);
    setMv({ from: "", to: "", amount: "", fee: "" });
    setMvErr("");
  };
  const accName = (id) => state.accounts.find((a) => a.id === id)?.name || "?";

  const del = (acc) => {
    const free = (l, k = "accountId") => l.map((x) => (x[k] === acc.id ? { ...x, [k]: null } : x));
    actions.update((s) => ({
      ...s,
      accounts: s.accounts.filter((a) => a.id !== acc.id),
      expenses: free(s.expenses),
      income: free(s.income),
      planEntries: free(s.planEntries),
      bills: free(s.bills),
      loans: free(s.loans).map((l) => ({ ...l, repayments: free(l.repayments || []) })),
      transfers: free(free(s.transfers, "from"), "to"),
    }));
    setConfirmDel(null);
    actions.notify(t("{x} removed", { x: acc.name }));
  };

  return (
    <div className="stack">
      <div className="page-head">
        <h1 className="h1">{t("Accounts")}</h1>
      </div>
      <p className="muted lead">{t("Optional. Keep track of how much is in your bank, bKash, cash and so on. When you add an expense you can pick which account it came from, or leave it as “all money”.")}</p>

      {rows.length > 0 && (
        <section className="card">
          <div className="sum-row">
            <div>
              <p className="label">{t("In all accounts")}</p>
              <p className="big">
                <Money value={total} fmt={fmt} />
              </p>
            </div>
          </div>
          <ul className="acc-list">
            {rows.map((a) => (
              <li key={a.id} className="acc">
                <span className="cat-icon" aria-hidden>
                  <Landmark size={16} />
                </span>
                <span className="txn-main">
                  <span className="txn-title">{a.name}</span>
                  <span className="tiny muted">{total > 0 ? t("{p}% of your money", { p: fmt.digit(Math.round((a.balance / total) * 100)) }) : ""}</span>
                </span>
                {editId === a.id ? (
                  <span className="acc-edit">
                    <MoneyInput id={`acc-${a.id}`} symbol={fmt.symbol} value={editVal} onChange={setEditVal} autoFocus />
                    <button className="btn primary sm" onClick={() => setBalance(a)}>
                      {t("Save")}
                    </button>
                  </span>
                ) : (
                  <>
                    <span className="num txn-amt">{fmt(a.balance)}</span>
                    <button
                      className="link-btn"
                      onClick={() => {
                        setEditId(a.id);
                        setEditVal(String(Math.round(a.balance * 100) / 100));
                      }}
                    >
                      {t("Count it")}
                    </button>
                    {confirmDel === a.id ? (
                      <button className="btn danger sm" onClick={() => del(a)}>
                        {t("Remove?")}
                      </button>
                    ) : (
                      <button className="icon-btn sm" aria-label={`Remove ${a.name}`} onClick={() => setConfirmDel(a.id)}>
                        <Trash2 size={15} />
                      </button>
                    )}
                  </>
                )}
                {gap?.acc.id === a.id && editId === a.id && (
                  <div className="gap-box">
                    <p>{t(gap.diff < 0 ? "{x} is missing. Did you spend it and forget?" : "There is {x} extra. Money you forgot to add?", { x: fmt(Math.abs(gap.diff)) })}</p>
                    <div className="btn-row">
                      <button className="btn primary sm" onClick={() => logGap(gap)}>
                        {gap.diff < 0 ? t("Yes, add as spending") : t("Yes, add as income")}
                      </button>
                      <button className="btn sm" onClick={() => correct(gap)}>
                        {t("No, just fix the balance")}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {state.accounts.length > 1 && (
        <form className="card form" onSubmit={move}>
          <h2 className="h2">{t("Move between accounts")}</h2>
          <p className="muted small">{t("Cash out, cash in or a bank transfer. This is not spending. Only the fee is.")}</p>
          <div className="grid-2">
            {["from", "to"].map((k) => (
              <Field key={k} label={k === "from" ? t("From") : t("To")} id={`mv-${k}`}>
                <select id={`mv-${k}`} value={mv[k]} onChange={(e) => setMv({ ...mv, [k]: e.target.value })}>
                  <option value="">{t("Choose")}</option>
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
            <Field label={t("Amount")} id="mv-amount">
              <MoneyInput id="mv-amount" symbol={fmt.symbol} value={mv.amount} onChange={(v) => setMv({ ...mv, amount: v })} />
            </Field>
            <Field label={t("Fee (optional)")} id="mv-fee">
              <MoneyInput id="mv-fee" symbol={fmt.symbol} value={mv.fee} onChange={(v) => setMv({ ...mv, fee: v })} />
            </Field>
          </div>
          {mvErr && <p className="field-error">{mvErr}</p>}
          <button className="btn primary" type="submit">
            {t("Move")}
          </button>
          {state.transfers.length > 0 && (
            <ul className="txn-list">
              {[...state.transfers]
                .sort((a, b) => (a.date < b.date ? 1 : -1))
                .slice(0, 8)
                .map((x) => (
                  <li key={x.id} className="src-row">
                    <span className="txn-main">
                      <span className="txn-title">
                        {accName(x.from)} <ArrowRight size={13} aria-hidden /> {accName(x.to)}
                      </span>
                      <span className="tiny muted">{dayLabel(x.date)}</span>
                    </span>
                    <span className="num">{fmt(x.amount)}</span>
                    <button type="button" className="icon-btn sm" aria-label={t("Delete")} onClick={() => actions.remove("transfers", x.id)}>
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </form>
      )}

      <form className="card form" onSubmit={add}>
        <h2 className="h2">{t("Add an account")}</h2>
        <div className="grid-2">
          <Field label={t("Name")} id="acc-name">
            <input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Bank, bKash, Nagad, Cash…")} />
          </Field>
          <Field label={t("How much is in it now")} id="acc-bal">
            <MoneyInput id="acc-bal" symbol={fmt.symbol} value={bal} onChange={setBal} />
          </Field>
        </div>
        <button className="btn primary" type="submit" disabled={!name.trim()}>
          {t("Add account")}
        </button>
      </form>
    </div>
  );
}







