// The sheets beside the lists of the menu: a hill, a calendar, an athlete, the keys. Markup only, names escaped.
import type { JumperLook } from '../game/render/jumper/wardrobe';
import { esc } from './careerView';
import { flagSvg } from './flags';
import { jumperTile, POSE } from './jumperArt';
import { hillPicture } from './menuBackdrop';

const fact = (label: string, value: string): string => `<span><small>${esc(label)}</small><b>${esc(value)}</b></span>`;

export function hillSheet(h: { id: string; name: string; k: number; hs: number; country?: string; record: number }): string {
  return `${hillPicture(h.id)}<h2>${flagSvg(h.country)}${esc(h.name)}</h2><div class="sheet-facts">${fact('punkt K', `${h.k} m`)}${fact('rozmiar HS', `${h.hs} m`)}`
    + `${fact('Rekord', h.record ? `${(h.record / 10).toFixed(1)} m` : '—')}</div>`;
}

/** the stops of a season in their order */
export function calendarSheet(title: string, stops: readonly { name: string; k: number; country?: string }[]): string {
  const hills = new Set(stops.map((s) => s.name)).size;
  const flying = stops.filter((s) => s.k >= 160).length;
  return `<h2 style="margin-top:0">${esc(title)}</h2><div class="sheet-facts">${fact('konkursy', String(stops.length))}${fact('skocznie', String(hills))}${flying ? fact('loty', String(flying)) : ''}</div>`
    + `<ol class="sheet-stops">${stops.map((s, i) => `<li><i>${i + 1}</i>${flagSvg(s.country)}<span>${esc(s.name)}</span><b>K${s.k}</b></li>`).join('')}</ol>`;
}

export function outfitSheet(name: string, country: string, look: JumperLook, kit: string | null): string {
  return `${jumperTile(look, POSE.flight)}<h2>${flagSvg(country)}${esc(name)}</h2><p>${esc(kit ? `strój: ${kit}` : 'własny strój')}</p>`;
}

/** a heading and a few lines of plain text */
export const textSheet = (title: string, lines: readonly string[]): string => `<h2 style="margin-top:0">${esc(title)}</h2>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}`;

export function controlsSheet(): string {
  const rows: [string[], string][] = [
    [['Enter'], 'ruszasz z belki, potem dalej'],
    [['↑', 'Spacja'], 'wybicie na progu'],
    [['→'], 'pochylenie w locie'],
    [['←'], 'odchylenie w locie'],
    [['T'], 'lądowanie telemarkiem'],
    [['R'], 'lądowanie na równe nogi'],
    [['V'], 'powtórka skoku'],
    [['+', '−'], 'belka startowa'],
    [['F5'], 'nowy wiatr (trening)'],
    [['M'], 'dźwięk'],
    [['F'], 'pełny ekran'],
    [['Esc'], 'przerwa, powrót do menu'],
  ];
  return `<dl class="sheet-keys">${rows.map(([keys, what]) => `<dt>${keys.map((k) => `<kbd>${k}</kbd>`).join(' ')}</dt><dd>${what}</dd>`).join('')}</dl>`;
}
