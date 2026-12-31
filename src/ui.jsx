// Small shared pieces used by every screen.
import React, { useEffect } from "react";
import {
  Utensils, ShoppingBasket, Bus, Receipt, Home as HomeIcon, ShoppingBag, HeartPulse, Popcorn, GraduationCap, Gift, CircleDot, HandCoins, X,
} from "lucide-react";
import { t } from "./i18n.js";

const CAT_ICONS_MAP = {
  food: Utensils, groceries: ShoppingBasket, transport: Bus, bills: Receipt, home: HomeIcon, shopping: ShoppingBag,
  health: HeartPulse, fun: Popcorn, education: GraduationCap, family: Gift, fees: HandCoins, other: CircleDot,
};
/** Icon for a category. The person's own categories (and unknown ones) get a plain dot. */
export const catIcon = (id) => CAT_ICONS_MAP[id] || CircleDot;

export function Tile({ label, value, hint, onClick, negative, kind = "" }) {
  return (
    <button className={`tile tile-${kind}`} onClick={onClick}>
      <span className="label">{label}</span>
      <span className={`tile-value num ${negative ? "neg" : ""}`}>{value}</span>
      <span className="tiny muted">{hint}</span>
    </button>
  );
}

export function Field({ label, id, children }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

export function MoneyInput({ id, symbol, value, onChange, placeholder = "0", autoFocus }) {
  return (
    <div className="money-input">
      <span aria-hidden>{symbol}</span>
      <input id={id} inputMode="decimal" value={value} autoFocus={autoFocus} placeholder={placeholder} onChange={(e) => onChange(e.target.value.replace(/[^\d.,০-৯]/g, ""))} />
    </div>
  );
}

export function Empty({ text }) {
  return <p className="empty">{text}</p>;
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2 className="h2">{title}</h2>
          <button className="icon-btn" aria-label={t("Close")} onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

