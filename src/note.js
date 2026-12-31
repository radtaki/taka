// Draws the month as a banknote on a canvas, ready to share as a picture.
import { monthLabel } from "./lib.js";
import { monthStats } from "./plan.js";
import { t } from "./i18n.js";

const DISPLAY = '"Anek Bangla", "Noto Sans Bengali", system-ui, sans-serif';
const INK = "#0c2a20", INK2 = "#4a5f55", PINK = "#d31f68", GREEN = "#13976c";

function rosette(c, cx, cy, R, r, d, scale, color) {
  c.beginPath();
  const steps = 1800;
  const g = (a, b) => (b ? g(b, a % b) : a);
  const loops = r / g(R, r);
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2 * loops;
    c.lineTo(cx + ((R - r) * Math.cos(a) + d * Math.cos(((R - r) / r) * a)) * scale, cy + ((R - r) * Math.sin(a) - d * Math.sin(((R - r) / r) * a)) * scale);
  }
  c.strokeStyle = color;
  c.stroke();
}
function fitText(c, text, x, y, max, size, weight) {
  let s = size;
  do c.font = `${weight} ${s}px ${DISPLAY}`;
  while (c.measureText(text).width > max && (s -= 2) > 18);
  c.fillText(text, x, y);
}

export function drawNote(canvas, state, key, fmt, showAmounts) {
  const c = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const m = monthStats(state, key);
  const bg = c.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#dcebdf");
  bg.addColorStop(0.5, "#fafcf7");
  bg.addColorStop(1, "#c9dfcf");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  c.lineWidth = 1.2;
  rosette(c, W - 190, 260, 96, 36, 60, 4.6, "rgb(12 42 32 / 0.16)");
  rosette(c, W - 190, 260, 90, 21, 44, 4.9, "rgb(211 31 104 / 0.16)");
  rosette(c, 130, H - 190, 70, 26, 30, 4.4, "rgb(12 42 32 / 0.10)");
  c.strokeStyle = "rgb(12 42 32 / 0.35)";
  c.lineWidth = 2;
  c.strokeRect(36, 36, W - 72, H - 72);
  c.setLineDash([9, 7]);
  c.strokeRect(50, 50, W - 100, H - 100);
  c.setLineDash([]);

  c.textBaseline = "alphabetic";
  c.fillStyle = INK;
  c.font = `800 58px ${DISPLAY}`;
  c.fillText("taka", 96, 140);
  c.fillStyle = PINK;
  c.font = `700 30px ${DISPLAY}`;
  c.textAlign = "right";
  c.fillText(`No. ${fmt.digit(key.slice(2).replace("-", "·"))}·${fmt.digit(String(m.entries).padStart(4, "0"))}`, W - 96, 132);
  c.textAlign = "left";
  c.fillStyle = INK2;
  c.font = `600 38px ${DISPLAY}`;
  c.fillText(monthLabel(key), 96, 200);

  // The ৳, filled to what is left of the budget
  const left = m.used === null ? 0 : Math.max(0, 1 - m.used / 100);
  c.font = `800 460px ${DISPLAY}`;
  const g = c.measureText("৳");
  const gx = 96 + (g.actualBoundingBoxLeft || 0), gy = 640;
  const top = gy - g.actualBoundingBoxAscent, bottom = gy + g.actualBoundingBoxDescent;
  const liquid = c.createLinearGradient(0, top, 0, bottom);
  const edge = Math.min(0.999, Math.max(0, 1 - left));
  liquid.addColorStop(0, "rgb(255 255 255 / 0.65)");
  liquid.addColorStop(edge, "rgb(255 255 255 / 0.65)");
  liquid.addColorStop(Math.min(1, edge + 0.001), GREEN);
  liquid.addColorStop(1, GREEN);
  c.fillStyle = liquid;
  c.fillText("৳", gx, gy);
  c.strokeStyle = INK;
  c.lineWidth = 5;
  c.lineJoin = "round";
  c.strokeText("৳", gx, gy);

  const x = 520;
  c.fillStyle = INK2;
  fitText(c, m.used === null ? t("Entries this month") : m.used > 100 ? t("Over budget by") : t("Of the budget left"), x, 420, W - x - 90, 36, 600);
  c.fillStyle = m.used > 100 ? "#c42f2a" : INK;
  fitText(c, m.used === null ? fmt.digit(m.entries) : `${fmt.digit(Math.round(Math.abs(100 - m.used)))}%`, x, 560, W - x - 90, 150, 800);
  if (showAmounts) {
    c.fillStyle = INK2;
    fitText(c, t("{x} spent", { x: fmt(m.spent) }), x, 624, W - x - 90, 38, 600);
  }

  const rows = [
    [t("Most went to"), m.top ? `${t(m.top.cat.name)} · ${fmt.digit(Math.round(m.top.pct))}%` : "–"],
    [t("Days with no spending"), fmt.digit(m.free)],
    [t("Moved to savings"), m.savedPct ? t("{p}% of income", { p: fmt.digit(Math.round(m.savedPct)) }) : m.saved > 0 ? t("Yes") : "–"],
  ];
  if (showAmounts) rows.push([t("Income"), fmt(m.income)]);
  let y = 800;
  for (const [l, v] of rows) {
    c.fillStyle = INK2;
    fitText(c, l, 96, y, 380, 34, 600);
    c.fillStyle = INK;
    c.textAlign = "right";
    fitText(c, v, W - 96, y, W - 96 - 500, 46, 800);
    c.textAlign = "left";
    c.fillStyle = "rgb(12 42 32 / 0.18)";
    c.fillRect(96, y + 30, W - 192, 2);
    y += 112;
  }
  c.fillStyle = INK2;
  c.font = `600 17px ${DISPLAY}`;
  c.fillText("TAKA ৳ SPEND · EARN · SAVE ৳ ".repeat(4).slice(0, 88), 96, H - 84);
}
