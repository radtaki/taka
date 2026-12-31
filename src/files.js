// Saving, sharing and exporting files.
import { CATEGORY_BY_ID, today } from "./lib.js";

export function saveFile(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Opens the phone's share sheet when it can take files, otherwise downloads. */
export async function shareFile(name, blob, title) {
  const file = new File([blob], name, { type: blob.type });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return "shared";
    }
  } catch (e) {
    if (e?.name === "AbortError") return "cancelled";
  }
  saveFile(name, blob);
  return "saved";
}

export function toCSV(state) {
  const acc = Object.fromEntries(state.accounts.map((a) => [a.id, a.name]));
  const cell = (v) => {
    let s = String(v ?? "");
    if (typeof v !== "number" && /^[=+\-@\t]/.test(s)) s = `'${s}`; // keep spreadsheets from running it as a formula
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [["Date", "Type", "Amount", "Category", "Note", "Account", "Quantity"]];
  for (const e of state.expenses) rows.push([e.date, "Expense", -e.amount, CATEGORY_BY_ID[e.category]?.name || e.category, e.note, acc[e.accountId], e.qty ? `${e.qty.n} ${e.qty.unit}` : ""]);
  for (const i of state.income) rows.push([i.date, "Income", i.amount, "", i.source, acc[i.accountId], ""]);
  for (const s of state.savings) rows.push([s.date, s.amount > 0 ? "To savings" : "From savings", -s.amount, "", s.note, "", ""]);
  for (const x of state.transfers) rows.push([x.date, "Moved", x.amount, "", x.note, `${acc[x.from] || "?"} to ${acc[x.to] || "?"}`, ""]);
  for (const l of state.loans) {
    const s = l.dir === "lent" ? -1 : 1;
    rows.push([l.date, l.dir === "lent" ? "Dhar given" : "Dhar taken", s * l.amount, "", l.person, acc[l.accountId], ""]);
    for (const r of l.repayments || []) rows.push([r.date, l.dir === "lent" ? "Dhar returned to me" : "Dhar I returned", -s * r.amount, "", l.person, acc[r.accountId], ""]);
  }
  for (const e of state.planEntries) rows.push([e.date, e.kind === "receive" ? "DPS / somiti payout" : "DPS / somiti", e.kind === "receive" ? e.amount : -e.amount, "", state.plans.find((p) => p.id === e.planId)?.name, acc[e.accountId], ""]);
  const [head, ...rest] = rows;
  rest.sort((a, b) => (a[0] < b[0] ? 1 : -1));
  return "\ufeff" + [head, ...rest].map((r) => r.map(cell).join(",")).join("\r\n");
}
export const downloadCSV = (state) => saveFile(`taka-${today()}.csv`, new Blob([toCSV(state)], { type: "text/csv;charset=utf-8" }));
