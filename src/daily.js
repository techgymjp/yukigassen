// 「今日の雪」の記録。日付（YYYY-MM-DD）ごとに勝ち 1、引き分け 0、負け -1 を残す。負けた日も、遊べば続いたことになる。
const DAY = 864e5, KEEP = 400;
export const shift = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
export function parse(raw) {
  const days = {};
  try { for (const [d, v] of Object.entries(JSON.parse(raw)?.days || {})) if (/^\d{4}-\d\d-\d\d$/.test(d) && [-1, 0, 1].includes(v)) days[d] = v; } catch { /* こわれていたら空から */ }
  let best = 0; try { best = Math.max(0, Math.floor(+JSON.parse(raw)?.best) || 0); } catch { /* 同上 */ }
  return { days, best };
}
export function streak(days, day) { let n = 0; while (shift(day, -n) in days) n++; return n; }
/** その日の結果を書き足す。最高記録は、古い日を捨てても残るように別に持つ */
export function add(log, day, team) {
  const days = { ...log.days, [day]: team }; for (const d of Object.keys(days)) if (d < shift(day, -KEEP)) delete days[d];
  return { days, best: Math.max(log.best, streak(days, day)) };
}
/** day までの7日。遊んでいない日は null */
export const week = (days, day) => [6, 5, 4, 3, 2, 1, 0].map(n => { const d = shift(day, -n); return { day: d, team: days[d] ?? null }; });
