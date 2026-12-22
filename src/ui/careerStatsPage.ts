// The statistics of a career as markup: the totals, the form of the season as a line, a row per season (docs/23 §11a).
import type { CareerStats } from '../game/careerStats';
import { OUTCOME_NAME } from '../game/careerGame';
import { LEVEL_NAME } from '../sim/competition';
import { esc } from './careerView';

const m = (dm: number | null | undefined): string => (dm ? `${(dm / 10).toFixed(1)} m` : '—');
const or = (v: number | null | undefined): string => (v === undefined || v === null ? '—' : String(v));

export function totalsHtml({ totals: t }: CareerStats): string {
  const facts: [string, string][] = [
    ['starty', String(t.starts)], ['zwycięstwa', String(t.wins)], ['podia', String(t.podiums)], ['w dziesiątce', String(t.top10)],
    ['najdłuższy skok', m(t.bestJump)], ['wygrane ligi', String(t.titles)], ['awanse', String(t.promotions)],
    ['medale zł · sr · br', `${t.medals.gold} · ${t.medals.silver} · ${t.medals.bronze}`],
  ];
  return `<div class="sheet-facts four">${facts.map(([k, v]) => `<span><small>${esc(k)}</small><b>${esc(v)}</b></span>`).join('')}</div>`;
}

const W = 640;
const H = 150;
const LEVELS = [1, 3, 10, 30, 60];
/** the first places get more room than the last ones */
const yOf = (place: number): number => 14 + (Math.log(Math.min(75, place)) / Math.log(75)) * (H - 30);

/** places over the season, the first at the top; a competition without a place in the final list breaks the line */
export function formSvg(form: readonly (number | null)[], total: number): string {
  const n = Math.max(total, form.length, 2);
  const x = (i: number): number => 34 + (i * (W - 52)) / (n - 1);
  let d = '';
  let open = false;
  form.forEach((p, i) => {
    if (p === null) open = false;
    else {
      d += `${open ? 'L' : 'M'}${x(i).toFixed(1)} ${yOf(p).toFixed(1)}`;
      open = true;
    }
  });
  const grid = LEVELS.map((p) => `<path d="M34 ${yOf(p).toFixed(1)}H${W - 10}" class="grid"/><text x="26" y="${(yOf(p) + 4).toFixed(1)}" text-anchor="end">${p}</text>`).join('');
  const dots = form.map((p, i) => (p === null
    ? `<text x="${x(i).toFixed(1)}" y="${H - 3}" text-anchor="middle">–</text>`
    : `<circle cx="${x(i).toFixed(1)}" cy="${yOf(p).toFixed(1)}" r="5" class="${p <= 3 ? `p${p}` : ''}"><title>konkurs ${i + 1}: ${p}. miejsce</title></circle>`)).join('');
  return `<svg class="cv-form" viewBox="0 0 ${W} ${H}" role="img" aria-label="Miejsca w sezonie">${grid}<path d="${d}" class="line"/>${dots}</svg>`;
}

export function seasonsHtml({ seasons }: CareerStats): string {
  const rows = [...seasons].reverse().map((s) => `<tr class="${s.running ? 'running' : ''}"><td class="num">${s.year}</td><td class="num">${s.age}</td><td>${esc(LEVEL_NAME[s.level])}</td>`
    + `<td class="num${s.rank && s.rank <= 3 ? ` p${s.rank}` : ''}">${s.rank ? `${s.rank}.` : '—'}</td><td class="num">${s.points}</td><td class="num">${or(s.starts)}</td><td class="num">${s.wins}</td><td class="num">${or(s.podiums)}</td>`
    + `<td class="num">${s.bestPlace ? `${s.bestPlace}.` : '—'}</td><td class="num">${s.avgPlace ? s.avgPlace.toFixed(1) : '—'}</td><td class="num">${m(s.bestJump)}</td><td>${s.outcome ? OUTCOME_NAME[s.outcome] : 'trwa'}</td></tr>`);
  const head = ['sezon', 'wiek', 'liga', 'm.', 'pkt', 'starty', 'zw.', 'podia', 'najl.', 'śr. m.', 'najdł. skok', ''];
  const left = [2, 11];
  return `<div class="cv-tablebox"><table class="sj-table"><thead><tr>${head.map((h, i) => `<th class="${left.includes(i) ? '' : 'num'}">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
