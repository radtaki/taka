// Editing an entry, settings and the welcome screen.
import React, { useState } from "react";
import { Trash2 } from "lucide-react";
import {
  CATEGORIES, CURRENCIES, defaultState, makeFormatter, normalize, num, readBackup, safetyCopies, clearSafetyCopies, damagedCopies, entryCount, sampleState, today, uid, validDate,
} from "./lib.js";
import { t, tx, getLang, setLang as setAppLang } from "./i18n.js";
import { Field, Modal, MoneyInput } from "./ui.jsx";
import { TakaDraw, TakaMark } from "./visuals.jsx";
import { saveFile, downloadCSV } from "./files.js";

const LANGS = [["en", "English"], ["bn", "বাংলা"]];

export function EditModal({ state, fmt, editing, onSave, onDelete, onClose }) {
  const { kind, item } = editing;
  const isIncome = kind === "income";
  const isSaving = kind === "savings";
  const [f, setF] = useState({ ...item, amount: String(Math.abs(item.amount)), accountId: item.accountId || "" });
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = (e) => {
    e.preventDefault();
    const amount = num(f.amount);
    if (amount <= 0) return setErr(t("Enter an amount first."));
    if (!validDate(f.date)) return setErr(t("Pick a date."));
    const { kind: _k, ...rest } = f;
    const out = { ...rest, amount: isSaving && item.amount < 0 ? -amount : amount };
    if (!isSaving) out.accountId = f.accountId || null;
    else if (!item.accountId) delete out.accountId;
    onSave(kind, out);
  };
  return (
    <Modal title={isSaving ? t("Edit savings") : isIncome ? t("Edit income") : t("Edit expense")} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label={t("Amount")} id="e-amount">
          <MoneyInput id="e-amount" symbol={fmt.symbol} value={f.amount} onChange={set("amount")} />
        </Field>
        <Field label={isIncome ? t("From") : t("Note")} id="e-note">
          <input id="e-note" value={(isIncome ? f.source : f.note) || ""} onChange={(e) => set(isIncome ? "source" : "note")(e.target.value)} />
        </Field>
        {kind === "expenses" && (
          <Field label={t("Category")} id="e-cat">
            <select id="e-cat" value={f.category} onChange={(e) => set("category")(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.name)}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid-2">
          <Field label={t("Date")} id="e-date">
            <input id="e-date" type="date" value={f.date} onChange={(e) => set("date")(e.target.value)} />
          </Field>
          {state.accounts.length > 0 && !isSaving && (
            <Field label={t("Account")} id="e-acc">
              <select id="e-acc" value={f.accountId} onChange={(e) => set("accountId")(e.target.value)}>
                <option value="">{t("All money (no account)")}</option>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {isIncome && state.settings.budget.mode === "percent" && (
          <label className="check">
            <input id="e-counts" type="checkbox" checked={!!f.budgetPct} onChange={(e) => set("budgetPct")(e.target.checked ? num(state.settings.budget.percent) || 50 : 0)} />
            <span>
              {t("Counts toward my budget")}
              {f.budgetPct ? ` (${fmt.digit(f.budgetPct)}%)` : ""}
            </span>
          </label>
        )}
        {err && <p className="field-error">{err}</p>}
        <div className="btn-row">
          <button className="btn primary" type="submit">
            {t("Save")}
          </button>
          {confirm ? (
            <button type="button" className="btn danger" onClick={() => onDelete(kind, item.id)}>
              {t("Yes, delete")}
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => setConfirm(true)}>
              <Trash2 size={15} aria-hidden /> {t("Delete")}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

const Seg = ({ id, value, options, onChange }) => (
  <div className="seg" role="radiogroup" id={id}>
    {options.map(([v, l]) => (
      <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>
        {l}
      </button>
    ))}
  </div>
);

export function SettingsModal({ state, actions, fmt, onClose }) {
  const [confirm, setConfirm] = useState(null); // "sample" | "erase" | "copies" | "restore"
  const [pending, setPending] = useState(null); // a checked backup waiting for a yes
  const [importText, setImportText] = useState("");
  const [importErr, setImportErr] = useState("");
  const [cat, setCat] = useState({ name: "", words: "" });
  const [copies, setCopies] = useState(safetyCopies);
  const s = state.settings;
  const { notify, update, replaceAll } = actions;
  const setS = (patch) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));
  const json = () => JSON.stringify({ ...state, lastBackup: today() });
  const backedUp = () => update((st) => ({ ...st, lastBackup: today() }));

  const download = () => {
    try {
      saveFile(`taka-${today()}.json`, new Blob([json()], { type: "application/json" }));
      backedUp();
    } catch {
      notify(t("Download isn't available here. Use Copy instead."));
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json());
      backedUp();
      notify(t("Backup copied"));
    } catch {
      setImportText(json());
      notify(t("Couldn't copy. The backup is in the box below, select and copy it."));
    }
  };
  const check = (text) => {
    setImportErr("");
    setPending(null);
    try {
      const data = readBackup(text);
      if (entryCount(state)) setPending(data);
      else if (replaceAll(data, "restore")) onClose();
    } catch {
      setImportErr(t("That doesn't look like a complete Taka backup. Nothing was changed."));
    }
  };
  const swap = (next, reason) => replaceAll(next, reason) && onClose();
  const setLangTo = (lang) => setS({ lang, digits: lang === "bn" ? "bangla" : "latin", voiceLang: lang === "bn" ? "bn-BD" : s.voiceLang });
  const addCat = () => {
    if (!cat.name.trim()) return;
    update((st) => ({ ...st, customCats: [...st.customCats, { id: `c-${uid()}`, name: cat.name.trim(), words: `${cat.name} ${cat.words}`.toLowerCase().replace(/[,\s]+/g, " ").trim() }] }));
    setCat({ name: "", words: "" });
  };
  const usedCat = (id) => state.expenses.filter((e) => e.category === id).length + state.bills.filter((b) => b.category === id).length;

  return (
    <Modal title={t("Settings")} onClose={onClose}>
      <div className="form">
        <div className="grid-2">
          <Field label={t("Language")} id="set-lang">
            <Seg id="set-lang" value={s.lang || "en"} options={LANGS} onChange={setLangTo} />
          </Field>
          <Field label={t("Numbers")} id="set-digits">
            <Seg id="set-digits" value={s.digits || "latin"} options={[["latin", "123"], ["bangla", "১২৩"]]} onChange={(v) => setS({ digits: v })} />
          </Field>
          <Field label={t("Currency")} id="set-cur">
            <select id="set-cur" value={s.currency} onChange={(e) => setS({ currency: e.target.value })}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.symbol} {c.code}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("Money you had when you started")} id="set-start">
            <MoneyInput id="set-start" symbol={makeFormatter(s.currency).symbol} value={s.startingBalance} onChange={(v) => setS({ startingBalance: v })} />
          </Field>
        </div>
        <p className="muted small">{t("Starting money counts toward “Spending money” on the home screen. Don't include savings.")}</p>
        <label className="check">
          <input id="set-voice" type="checkbox" checked={s.voiceAuto !== false} onChange={(e) => setS({ voiceAuto: e.target.checked })} />
          <span>
            {t("Save what I say straight away")}
            <br />
            <span className="tiny muted">{t("You can always undo. Your browser turns speech into text, so your voice may go to Google or Apple.")}</span>
          </span>
        </label>

        <hr />
        <h3 className="h3">{t("My categories")}</h3>
        {state.customCats.length > 0 && (
          <ul className="txn-list">
            {state.customCats.map((c) => (
              <li key={c.id} className="src-row">
                <span className="txn-main">
                  <span className="txn-title">{c.name}</span>
                  <span className="tiny muted">{c.words}</span>
                </span>
                {usedCat(c.id) ? (
                  <span className="tiny muted">{t("{n} entries", { n: fmt.digit(usedCat(c.id)) })}</span>
                ) : (
                  <button className="icon-btn sm" aria-label={t("Delete")} onClick={() => update((st) => ({ ...st, customCats: st.customCats.filter((x) => x.id !== c.id) }))}>
                    <Trash2 size={15} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="grid-2">
          <Field label={t("Name")} id="cat-name">
            <input id="cat-name" value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} placeholder={t("Cat food, Shop stock…")} />
          </Field>
          <Field label={t("Words that mean it (optional)")} id="cat-words">
            <input id="cat-words" value={cat.words} onChange={(e) => setCat({ ...cat, words: e.target.value })} placeholder="whiskas litter" />
          </Field>
        </div>
        <button className="btn" onClick={addCat} disabled={!cat.name.trim()}>
          {t("Add category")}
        </button>

        <hr />
        <h3 className="h3">{t("Backup")}</h3>
        <p className="muted small">
          {t("Your data is stored only in this browser. Save a backup to move it to another phone or computer.")} {state.lastBackup && t("Last backup: {d}.", { d: fmt.digit(state.lastBackup) })}
        </p>
        <div className="btn-row">
          <button className="btn" onClick={download}>
            {t("Download backup")}
          </button>
          <button className="btn" onClick={copy}>
            {t("Copy backup")}
          </button>
          <label className="btn">
            {t("Restore from file")}
            <input
              id="set-file"
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) file.text().then(check);
                e.target.value = "";
              }}
            />
          </label>
          <button className="btn" onClick={() => downloadCSV(state)}>
            {t("Export for Excel")}
          </button>
        </div>
        <Field label={t("Or paste a backup")} id="set-paste">
          <textarea id="set-paste" rows={3} value={importText} onChange={(e) => (setImportText(e.target.value), setPending(null))} placeholder='{"version":1,…}' />
        </Field>
        {importErr && <p className="field-error">{importErr}</p>}
        {importText && !pending && (
          <button className="btn" onClick={() => check(importText)}>
            {t("Restore pasted backup")}
          </button>
        )}
        {pending && (
          <div className="gap-box">
            <p>{t("This backup has {a} records. You have {b} now. Replace them? A safety copy of what you have now is kept.", { a: fmt.digit(entryCount(pending)), b: fmt.digit(entryCount(state)) })}</p>
            <div className="btn-row">
              <button className="btn primary sm" onClick={() => swap(pending, "restore")}>
                {t("Yes, restore it")}
              </button>
              <button className="btn sm" onClick={() => setPending(null)}>
                {t("Cancel")}
              </button>
            </div>
          </div>
        )}

        <hr />
        <h3 className="h3">{t("Safety copies")}</h3>
        <p className="muted small">{t("Taka keeps a copy before anything replaces all your data.")}</p>
        {copies.length > 0 && (
          <ul className="txn-list">
            {copies.map((c) => (
              <li key={c.at} className="src-row">
                <span className="txn-main">
                  <span className="txn-title">{new Date(c.at).toLocaleString(getLang() === "bn" ? "bn-BD" : "en-US", { dateStyle: "medium", timeStyle: "short" })}</span>
                  <span className="tiny muted">
                    {t("{n} records", { n: fmt.digit(entryCount(c.state)) })}
                    {c.sample && ` · ${t("sample")}`}
                  </span>
                </span>
                <button className="link-btn" onClick={() => swap(normalize(c.state), "restore")}>
                  {t("Bring back")}
                </button>
              </li>
            ))}
          </ul>
        )}
        {(copies.length > 0 || damagedCopies().length > 0) &&
          (confirm === "copies" ? (
            <button
              className="btn danger"
              onClick={() => {
                clearSafetyCopies();
                setCopies([]);
                setConfirm(null);
              }}
            >
              {t("Yes, delete the copies for good")}
            </button>
          ) : (
            <button className="link-btn quiet" onClick={() => setConfirm("copies")}>
              {t("Delete safety copies")}
            </button>
          ))}

        <hr />
        <h3 className="h3">{t("Start over")}</h3>
        <div className="btn-row">
          {confirm === "sample" ? (
            <button className="btn primary" onClick={() => swap(withLang(sampleState(), s), "sample")}>
              {t("Yes, show sample data")}
            </button>
          ) : (
            <button className="btn" onClick={() => (entryCount(state) ? setConfirm("sample") : swap(withLang(sampleState(), s), "sample"))}>
              {t("Load sample data")}
            </button>
          )}
          {confirm === "erase" ? (
            <button className="btn danger" onClick={() => swap(withLang(defaultState(), s), "erase")}>
              {t("Yes, erase everything")}
            </button>
          ) : (
            <button className="btn" onClick={() => setConfirm("erase")}>
              {t("Erase all data")}
            </button>
          )}
        </div>
        {confirm === "sample" && <p className="muted small">{t("Your own data is put aside, not deleted. “Back to my data” brings it back.")}</p>}
        {confirm === "erase" && <p className="muted small">{t("A safety copy stays on this device until you delete it above.")}</p>}
      </div>
    </Modal>
  );
}
const withLang = (st, s) => ({ ...st, settings: { ...st.settings, lang: s.lang, digits: s.digits, voiceLang: s.voiceLang } });

// ======================================================================
// Welcome
// ======================================================================
export function Onboarding({ onDone }) {
  const [lang, setLang_] = useState(getLang());
  const [currency, setCurrency] = useState("BDT");
  const [pay, setPay] = useState("irregular");
  const [fixed, setFixed] = useState("");
  const [percent, setPercent] = useState(50);
  const [start, setStart] = useState("");
  const earlier = safetyCopies().find((c) => !c.sample);
  const sym = makeFormatter(currency).symbol;
  const pickLang = (l) => {
    setAppLang(l);
    document.documentElement.lang = l;
    setLang_(l);
  };
  const lg = { lang, digits: lang === "bn" ? "bangla" : "latin", voiceLang: "bn-BD" };
  if (getLang() !== lang) setAppLang(lang);

  const finish = () => {
    const s = withLang(defaultState(), lg);
    s.onboarded = true;
    s.settings.currency = currency;
    s.settings.startingBalance = num(start);
    s.settings.budget = { ...s.settings.budget, mode: pay === "monthly" ? "fixed" : "percent", fixedAmount: num(fixed) || s.settings.budget.fixedAmount, percent };
    onDone(s);
  };

  return (
    <div className="onboard">
      <div className="onboard-card">
        <TakaDraw />
        <div className="brand">
          <TakaMark />
          <span className="wordmark">taka</span>
        </div>
        <span className="center">
          <Seg id="ob-lang" value={lang} options={LANGS} onChange={pickLang} />
        </span>
        <h1 className="display">
          {tx("Every {x} has a story. Write it in one line.", { x: <span key="x" className="taka-inline">৳</span> })}
        </h1>
        <p className="muted">{t("Say it or type it in one box. Add income whenever it comes in. Your budget keeps up.")}</p>

        <div className="form">
          <Field label={t("Currency")} id="ob-cur">
            <select id="ob-cur" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.symbol} {c.code}
                </option>
              ))}
            </select>
          </Field>

          <div className="field">
            <span className="field-label">{t("How do you get paid?")}</span>
            <div className="mode-pick" role="radiogroup" aria-label={t("How do you get paid?")}>
              <button role="radio" aria-checked={pay === "monthly"} className={`mode ${pay === "monthly" ? "on" : ""}`} onClick={() => setPay("monthly")}>
                <strong>{t("A salary every month")}</strong>
                <span>{t("I'll set one budget amount.")}</span>
              </button>
              <button role="radio" aria-checked={pay === "irregular"} className={`mode ${pay === "irregular" ? "on" : ""}`} onClick={() => setPay("irregular")}>
                <strong>{t("At different times")}</strong>
                <span>{t("Freelance, business, gigs. My budget grows with each payment.")}</span>
              </button>
            </div>
          </div>

          {pay === "monthly" ? (
            <Field label={t("Monthly budget")} id="ob-fixed">
              <MoneyInput id="ob-fixed" symbol={sym} value={fixed} onChange={setFixed} placeholder="30000" />
            </Field>
          ) : (
            <Field label={t("Share of each payment to use as budget: {p}%", { p: percent })} id="ob-pct">
              <input id="ob-pct" type="range" min="5" max="100" step="5" value={percent} onChange={(e) => setPercent(Number(e.target.value))} />
            </Field>
          )}

          <Field label={t("How much money do you have right now? (not savings)")} id="ob-start">
            <MoneyInput id="ob-start" symbol={sym} value={start} onChange={setStart} />
          </Field>

          <button className="btn primary big-btn" onClick={finish}>
            {t("Start tracking")}
          </button>
          {earlier && (
            <button className="btn" onClick={() => onDone(normalize(earlier.state))}>
              {t("Bring back my earlier data")}
            </button>
          )}
          <button className="link-btn center" onClick={() => onDone(withLang(sampleState(), lg))}>
            {t("Or look around with sample data first")}
          </button>
        </div>
      </div>
    </div>
  );
}
