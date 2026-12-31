// Quick add: one box for typing, speaking, pasting a wallet message or asking a question.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CornerDownLeft, Mic, Square, MessageSquareText, X, HelpCircle } from "lucide-react";
import { CATEGORIES, CATEGORY_BY_ID, dayLabel, validDate } from "./lib.js";
import { parseEntries, parseQuestion, parseSMS, looksLikeSMS } from "./parse.js";
import { answer, frequent, openLoan, priceHint, smsToEntries, billsDue } from "./plan.js";
import { flyCoins, rainInto, stamp, visible } from "./fx.js";
import { listen, voiceSupported } from "./voice.js";
import { Money } from "./visuals.jsx";
import { catIcon, Field, Modal, Empty } from "./ui.jsx";
import { t, getLang } from "./i18n.js";

const EXAMPLES = {
  en: ["lunch 250", "uber 180 yesterday", "rice 5kg 400, eggs 150", "+25000 client payment", "lent Rahim 500", "can I buy shoes for 2500?"],
  bn: ["দুপুরের খাবার ২৫০", "গতকাল রিকশা ৬০", "চাল ৫ কেজি ৪০০, ডিম ১৫০", "বেতন পেলাম ৪০ হাজার", "রহিমকে ৫০০ ধার দিলাম", "এই মাসে খাবারে কত খরচ?"],
};
const KIND_LABEL = { expense: "Expense", income: "Income", lent: "Dhar given", borrowed: "Dhar taken", repay: "Dhar returned" };
const VOICE_ERRORS = {
  "not-allowed": "The microphone is blocked. Allow it in your browser, or use the mic on your keyboard.",
  "service-not-allowed": "Voice is not available here. Use the mic on your keyboard instead.",
  "audio-capture": "No microphone found.",
  "no-speech": "Didn't hear anything. Tap the mic and try again.",
  network: "Voice needs internet. Type it instead.",
  "language-not-supported": "This browser can't listen in that language. Try the other one.",
};

/** An expense that clearly names an unpaid bill marks that bill as paid. */
function linkBill(state, e) {
  if (e.kind !== "expense" || !validDate(e.date)) return e;
  const note = e.note.toLowerCase();
  const due = billsDue(state, `${e.date.slice(0, 7)}-31`).find((b) => b.month === e.date.slice(0, 7) && b.title.toLowerCase().split(/\s+/).every((w) => note.includes(w)));
  return due ? { ...e, billId: due.ref.id, billMonth: due.month } : e;
}

export function QuickAdd({ state, fmt, actions, autoFocus, onAdded }) {
  const [text, setText] = useState("");
  const [over, setOver] = useState({}); // corrections by entry index
  const [accountId, setAccountId] = useState("");
  const [error, setError] = useState("");
  const [ex, setEx] = useState(0);
  const [listening, setListening] = useState(false);
  const inputRef = useRef(null);
  const formRef = useRef(null);
  const goRef = useRef(null);
  const stopRef = useRef(null);
  const latest = useRef(null);

  const examples = EXAMPLES[getLang()];
  useEffect(() => {
    const id = setInterval(() => setEx((i) => (i + 1) % examples.length), 3000);
    return () => clearInterval(id);
  }, [examples]);
  useEffect(() => () => stopRef.current?.(), []);

  const read = (raw, fixes) =>
    parseEntries(raw, state.learned)
      .map((e, i) => {
        const o = fixes[i] || {};
        const n = { ...e, ...o };
        if (o.category) n.learn = o.category !== e.category;
        if (o.kind === "expense" && e.person) n.note = e.person;
        if (n.kind === "repay") n.loanId = openLoan(state, n.dir, n.person)?.id;
        return linkBill(state, n);
      });
  const question = useMemo(() => (text.trim() ? parseQuestion(text, state.learned) : null), [text, state.learned]);
  const all = useMemo(() => (text.trim() && !question ? read(text, over) : []), [text, over, question, state]);
  const entries = all.filter((e) => !e.drop);
  const reply = question && answer(state, question, fmt);
  const has = text.trim().length > 0;
  const one = all.length === 1 ? all[0] : null;
  const often = useMemo(() => frequent(state), [state.expenses]);

  const fix = (i, patch) => setOver((o) => ({ ...o, [i]: { ...o[i], ...patch } }));
  const reset = () => {
    setText("");
    setOver({});
    setError("");
  };

  const problem = (list) => {
    if (!list.length || list.some((e) => !e.amount)) return t("Add an amount, for example “lunch 250”.");
    const lost = list.find((e) => e.kind === "repay" && !e.loanId);
    return lost ? t("No open dhar found for {x}. Add it in More → Dhar first.", { x: lost.person || "?" }) : "";
  };
  const add = (list) => {
    const bad = problem(list);
    if (bad) return setError(bad), false;
    actions.commit(list, { accountId: accountId || null });
    const stampOn = formRef.current?.closest(".hero-card, .modal") || formRef.current;
    const total = list.reduce((a, e) => a + (e.kind === "expense" ? e.amount : 0), 0);
    if (total) {
      stamp(stampOn, `${t("PAID")} ${fmt(total)}`, "paid");
      flyCoins(goRef.current, visible("[data-fx=tank]") || visible("[data-fx-tab=spending]"), { count: Math.min(10, 3 + Math.round(Math.log10(total + 1) * 1.5)), kind: "pink" });
    } else if (list[0].kind === "income") {
      stamp(stampOn, `${t("RECEIVED")} ${fmt(list[0].amount)}`, "in");
      rainInto(visible("[data-fx=tank]") || visible("[data-fx-tab=income]"));
    } else stamp(stampOn, t("NOTED"), "in");
    reset();
    onAdded?.();
    return true;
  };
  const submit = (e) => {
    e.preventDefault();
    if (question) return;
    if (looksLikeSMS(text)) return actions.openSms(text), reset(), onAdded?.();
    if (add(entries)) inputRef.current?.focus();
  };

  // What a finished sentence does. Kept in a ref so the mic always sees the newest data.
  latest.current = (heard) => {
    setListening(false);
    if (!heard) return;
    setText(heard);
    setOver({});
    if (parseQuestion(heard, state.learned) || state.settings.voiceAuto === false) return;
    const list = read(heard, {});
    if (problem(list)) return setError(problem(list));
    // A number left over in the name may be a missed amount, so let the person look first.
    if (list.some((x) => /[\d০-৯]{2,}/.test(title(x)))) return setError(t("Please check this, then press Add."));
    add(list);
  };
  const speak = () => {
    if (listening) return stopRef.current?.();
    if (!voiceSupported()) return setError(t("This browser has no voice typing. Tap the box and use the mic on your keyboard."));
    setError("");
    setOver({});
    try {
      stopRef.current = listen({
        lang: state.settings.voiceLang || "bn-BD",
        onText: setText,
        onDone: (heard) => {
          if (heard === "") setError(t(VOICE_ERRORS["no-speech"]));
          latest.current(heard);
        },
        onError: (code) => setError(t(VOICE_ERRORS[code] || VOICE_ERRORS["service-not-allowed"])),
      });
      setListening(true);
    } catch {
      setError(t(VOICE_ERRORS["service-not-allowed"]));
    }
  };
  const setVoiceLang = (voiceLang) => actions.update((s) => ({ ...s, settings: { ...s.settings, voiceLang } }));

  const kindSeg = (e, i) => (
    <div className="seg" role="radiogroup" aria-label={t("Type")}>
      <button type="button" role="radio" aria-checked={e.kind === "expense"} className={e.kind === "expense" ? "on" : ""} onClick={() => fix(i, { kind: "expense" })}>
        <ArrowUpRight size={15} aria-hidden /> {t("Spent")}
      </button>
      <button type="button" role="radio" aria-checked={e.kind === "income"} className={e.kind === "income" ? "on" : ""} onClick={() => fix(i, { kind: "income" })}>
        <ArrowDownLeft size={15} aria-hidden /> {t("Got paid")}
      </button>
    </div>
  );
  const title = (e) => (e.person !== undefined && e.kind !== "expense" && e.kind !== "income" ? e.person || t("Someone") : e.note || (e.kind === "income" ? t("Income") : t(CATEGORY_BY_ID[e.category]?.name || "Other")));

  return (
    <form className="quick" onSubmit={submit} ref={formRef}>
      {one ? kindSeg(one, 0) : null}

      <div className={`quick-field ${error ? "has-error" : ""} ${listening ? "is-listening" : ""}`}>
        <input
          id="quick-input"
          ref={inputRef}
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
            if (!e.target.value) setOver({});
          }}
          onPaste={(e) => {
            const p = e.clipboardData?.getData("text") || "";
            if (!looksLikeSMS(p)) return;
            e.preventDefault();
            actions.openSms(p);
            onAdded?.();
          }}
          placeholder={listening ? t("Listening…") : t("Try “{x}”", { x: examples[ex % examples.length] })}
          aria-label={t("What did you spend or earn? Type a note and an amount")}
          autoComplete="off"
          enterKeyHint="done"
        />
        <button className={`quick-mic ${listening ? "on" : ""}`} type="button" aria-label={listening ? t("Stop listening") : t("Say it")} aria-pressed={listening} onClick={speak}>
          {listening ? <Square size={16} /> : <Mic size={20} />}
        </button>
        <button className="quick-go" type="submit" aria-label={t("Add")} disabled={!has || !!question} ref={goRef}>
          <CornerDownLeft size={18} />
        </button>
      </div>

      <div className="quick-under">
        <span className="voice-lang" role="radiogroup" aria-label={t("Speak in")}>
          <Mic size={13} aria-hidden />
          {[
            ["bn-BD", "বাংলা"],
            ["en-US", "English"],
          ].map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={(state.settings.voiceLang || "bn-BD") === v} onClick={() => setVoiceLang(v)}>
              {l}
            </button>
          ))}
        </span>
        <button type="button" className="link-btn" onClick={() => (actions.openSms(), onAdded?.())}>
          <MessageSquareText size={14} aria-hidden /> {t("Paste bKash or Nagad SMS")}
        </button>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      {!has && often.length > 0 && (
        <div className="chips" aria-label={t("Add again")}>
          {often.map((o) => (
            <button key={o.note} type="button" className="chip" onClick={() => setText(`${o.note} ${o.amount}`)}>
              {o.note} <span className="num muted">{fmt(o.amount)}</span>
            </button>
          ))}
        </div>
      )}

      {reply && (
        <div className={`answer tone-${reply.tone || "info"}`} role="status">
          <HelpCircle size={18} aria-hidden />
          <div>
            {reply.sub && <p className="label">{reply.sub}</p>}
            <p className="mid">{reply.title}</p>
            {reply.lines.map((l) => (
              <p key={l} className="small">
                {l}
              </p>
            ))}
          </div>
        </div>
      )}

      {one && (
        <div className="quick-preview">
          <div className="qp-line">
            <span className={`pill ${one.kind === "income" ? "pill-in" : ""}`}>{t(KIND_LABEL[one.kind])}</span>
            {one.amount ? <Money value={one.amount} fmt={fmt} className="qp-amt" /> : <strong className="qp-amt">{fmt.symbol}?</strong>}
            <span className="muted">{title(one)}</span>
            <span className="muted">· {dayLabel(one.date)}</span>
          </div>
          <Hint state={state} e={one} fmt={fmt} />
          {one.kind === "expense" && (
            <div className="chips" role="radiogroup" aria-label={t("Category")}>
              {CATEGORIES.map((c) => {
                const Icon = catIcon(c.id);
                return (
                  <button type="button" key={c.id} role="radio" aria-checked={one.category === c.id} className={`chip ${one.category === c.id ? "on" : ""}`} onClick={() => fix(0, { category: c.id })}>
                    <Icon size={14} aria-hidden /> {t(c.name)}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {all.length > 1 && (
        <div className="quick-preview">
          <p className="label">{t("{n} entries", { n: fmt.digit(entries.length) })}</p>
          <ul className="multi">
            {all.map((e, i) =>
              e.drop ? null : (
                <li key={i}>
                  <span className="multi-main">
                    <span className="txn-title">{title(e)}</span>
                    <span className="tiny muted">
                      {dayLabel(e.date)}
                      {e.kind !== "expense" && ` · ${t(KIND_LABEL[e.kind])}`}
                    </span>
                    <Hint state={state} e={e} fmt={fmt} />
                  </span>
                  {e.kind === "expense" && (
                    <select id={`multi-${i}`} aria-label={t("Category")} value={e.category} onChange={(ev) => fix(i, { category: ev.target.value })}>
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {t(c.name)}
                        </option>
                      ))}
                    </select>
                  )}
                  <b className="num">{e.amount ? fmt(e.amount) : `${fmt.symbol}?`}</b>
                  <button type="button" className="icon-btn sm" aria-label={t("Leave out")} onClick={() => fix(i, { drop: true })}>
                    <X size={15} />
                  </button>
                </li>
              )
            )}
          </ul>
        </div>
      )}

      {has && !question && state.accounts.length > 0 && (
        <label className="inline-select">
          {one?.kind === "income" || one?.kind === "borrowed" ? t("Into") : t("Paid from")}
          <select id="quick-account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">{t("All money (no account)")}</option>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </form>
  );
}

/** Small facts under an entry: price per kilo against last time, or the bill it pays. */
function Hint({ state, e, fmt }) {
  if (e.kind !== "expense" || !e.amount) return null;
  const p = priceHint(state, e);
  const bill = e.billId && state.bills.find((b) => b.id === e.billId);
  if (!p && !bill) return null;
  const r1 = (n) => Math.round(n * 10) / 10;
  return (
    <span className="hint">
      {bill && t("Marks {x} as paid", { x: bill.name })}
      {p && `${fmt(r1(p.price))}/${t(p.unit)}`}
      {p?.old && (
        <span className={p.change > 0.5 ? "neg" : p.change < -0.5 ? "pos" : ""}>
          {" · "}
          {t("last time {x}", { x: fmt(r1(p.old.price)) })} ({p.change > 0 ? "+" : p.change < 0 ? "−" : ""}
          {fmt.digit(Math.abs(Math.round(p.change)))}%)
        </span>
      )}
    </span>
  );
}

// ======================================================================
// Wallet / bank messages
// ======================================================================
export function SmsSheet({ state, fmt, actions, text: first, onClose }) {
  const [text, setText] = useState(first.trim());
  const [cats, setCats] = useState({});
  const [skip, setSkip] = useState({});
  const list = useMemo(() => smsToEntries(state, parseSMS(text, state.learned)), [text, state]);
  const use = list.filter((x, i) => !x.dup && !skip[i]);
  const add = () => {
    const entries = list.flatMap((x, i) => (x.dup || skip[i] ? [] : x.entries.map((e) => (cats[i] && e.trx === x.sms.trx ? { ...e, category: cats[i], learn: true } : e))));
    actions.commit(entries.map((e) => ({ ...e, noSuggest: true })));
    onClose();
  };
  return (
    <Modal title={t("Add from SMS")} onClose={onClose}>
      <div className="form">
        <Field label={t("Paste one or more messages from bKash, Nagad, Rocket or your bank")} id="sms-text">
          <textarea id="sms-text" rows={4} value={text} onChange={(e) => (setText(e.target.value), setCats({}), setSkip({}))} placeholder="Cash Out Tk 500.00 to 01… successful. Fee Tk 9.25. Balance Tk … TrxID …" />
        </Field>
        <p className="muted small">{t("The message is read on this phone only. Nothing is sent anywhere.")}</p>
        {text.trim() && !list.length && <Empty text={t("Taka couldn't read this message. You can add it by typing instead.")} />}
        {list.length > 0 && (
          <ul className="multi">
            {list.map((x, i) => {
              const m = x.sms;
              const [e] = x.entries;
              return (
                <li key={m.trx} className={x.dup || skip[i] ? "is-off" : ""}>
                  <span className="multi-main">
                    <span className="txn-title">{m.kind === "transfer" ? `${t(m.note)}: ${e.fromName} → ${e.toName}` : m.note}</span>
                    <span className="tiny muted">
                      {m.wallet} · {dayLabel(m.date)}
                      {m.fee > 0 && ` · ${t("fee {x}", { x: fmt(m.fee) })}`}
                    </span>
                    <span className="hint">
                      {x.dup ? t("Already added") : m.kind === "transfer" ? t("Your own money moved. Only the fee counts as spending.") : m.guessedDate ? t("No date in the message, so today is used.") : ""}
                    </span>
                  </span>
                  {m.kind === "expense" && !x.dup && (
                    <select id={`sms-${i}`} aria-label={t("Category")} value={cats[i] || m.category} onChange={(ev) => setCats({ ...cats, [i]: ev.target.value })}>
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {t(c.name)}
                        </option>
                      ))}
                    </select>
                  )}
                  <b className={`num ${m.kind === "income" ? "pos" : ""}`}>{fmt(m.kind === "income" ? m.amount : m.kind === "expense" ? -m.amount : m.amount, { sign: m.kind === "income" })}</b>
                  {!x.dup && (
                    <button type="button" className="icon-btn sm" aria-label={t("Leave out")} onClick={() => setSkip({ ...skip, [i]: !skip[i] })}>
                      <X size={15} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <button className="btn primary" disabled={!use.length} onClick={add}>
          {use.length ? t("Add {n}", { n: fmt.digit(use.length) }) : t("Add")}
        </button>
      </div>
    </Modal>
  );
}
