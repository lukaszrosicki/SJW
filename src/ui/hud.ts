// DOM binding of the in-game HUD. Reads only HudModel; touches a node only when its value changes.
import type { HudModel } from '../game/hud';
import { flagSvg } from './flags';

/** CSS size of one HUD pixel for a picture `width` CSS px wide: a whole number of device pixels, at least one */
export function hudUnit(width: number, dpr: number): number {
  return Math.max(1, Math.round((width * dpr) / 560)) / dpr;
}

/** a row; `line` puts the colour swatch of a TV line on the hill before the label (step 4b) */
const row = (label: string, key: string, full = false, line = ''): string =>
  `<div class="hud-row${full ? ' full' : ''}" data-k="${key}Row"><span class="hud-label">${line ? `<i class="hud-swatch ${line}"></i>` : ''}<span data-k="${key}Label">${label}</span></span><span data-k="${key}"></span></div>`;

// Static markup only; model values go in through textContent.
const TEMPLATE = `
<div class="hud-top">
  <div class="hud-panel hud-lights" data-k="lights"><span class="hud-lamp red"></span><span class="hud-lamp amber"></span><span class="hud-lamp green"></span></div>
  <div class="hud-panel">
    <div><span class="hud-flag" data-k="hillFlag"></span> <span data-k="hill"></span> <span class="hud-label">K</span> <span data-k="k"></span> <span class="hud-label">HS</span> <span data-k="hs"></span> <span class="hud-label">belka</span> <span data-k="gate"></span></div>
    <div class="hud-wind"><span class="hud-label">wiatr</span><span class="hud-arrows" data-k="arrows"></span><span data-k="wind"></span></div>
  </div>
</div>
<div class="hud-banner" data-k="banner"></div>
<div class="hud-panel hud-side" data-k="side">
  ${row('najazd', 'speed')}
  ${row('rekord', 'record', false, 'record')}
  ${row('sesja', 'session', true)}
  <div class="hud-sep full"></div>
  <div class="hud-duel full-width" data-k="duel" hidden><span class="hud-label">rywal</span><span data-k="duelName"></span><span data-k="duelResult"></span></div>
  ${row('lider', 'leader', true)}
  ${row('miejsce', 'rank', true)}
  ${row('do pobicia', 'toBeat', true, 'lead')}
  ${row('do awansu', 'toAdvance', true, 'advance')}
  ${row('pkt wiatr', 'windPoints', true)}
  ${row('pkt belka', 'gatePoints', true)}
</div>
<div class="hud-foot">
  <div class="hud-panel" data-k="message"></div>
  <div class="hud-bottom">
    <div class="hud-panel hud-athlete"><span class="hud-flag" data-k="flag"></span><div><div data-k="athlete"></div><div class="hud-label" data-k="country"></div></div></div>
    <div class="hud-panel" data-k="distancePanel"><span class="hud-big" data-k="distance"></span></div>
    <div class="hud-panel hud-notes-panel" data-k="notesPanel"><div class="hud-label">noty</div><div class="hud-notes" data-k="notes"></div></div>
    <div class="hud-panel hud-points" data-k="pointsPanel"><span class="hud-big hud-accent" data-k="points"></span><span class="hud-label" data-k="split"></span></div>
  </div>
</div>`;

/** A look of the HUD: its markup (with the data-k nodes) and one wind arrow */
export interface HudSkin {
  template: string;
  arrow: string;
}

export const PIXEL_SKIN: HudSkin = { template: TEMPLATE, arrow: '<i></i>' };

export function createHud(root: HTMLElement, skin: HudSkin = PIXEL_SKIN): (m: HudModel) => void {
  root.innerHTML = skin.template;
  const el = (key: string): HTMLElement => root.querySelector(`[data-k="${key}"]`) as HTMLElement;
  const cache = new Map<string, string>();
  const changed = (id: string, v: string): boolean => {
    if (cache.get(id) === v) return false;
    cache.set(id, v);
    return true;
  };
  const text = (key: string, v: string): void => {
    if (changed(`t:${key}`, v)) el(key).textContent = v;
  };
  const cls = (key: string, name: string, on: boolean): void => {
    if (changed(`c:${key}:${name}`, String(on))) el(key).classList.toggle(name, on);
  };
  const show = (key: string, on: boolean): void => {
    if (changed(`h:${key}`, String(on))) el(key).hidden = !on;
  };
  const flag = (key: string, code: string): void => {
    if (changed(`f:${key}`, code)) el(key).innerHTML = code ? flagSvg(code) : '';
  };
  /** a row of the side panel, hidden while it has nothing to say */
  const row = (key: string, v: string | null): void => {
    show(`${key}Row`, v !== null);
    text(key, v ?? '');
  };
  const dash = (v: string | null): string => v ?? '—';

  return (m) => {
    const airborne = m.phase === 'flight' || (m.phase === 'outrun' && !m.notes);

    if (changed('light', m.light)) el('lights').dataset.light = m.light;
    cls('lights', 'off', m.phase === 'flight' || m.phase === 'outrun' || m.phase === 'done');
    text('hill', m.hillName);
    flag('hillFlag', m.hillCountry);
    text('k', String(m.kPoint));
    text('hs', String(m.hillSize));
    text('gate', String(m.gate));

    const arrows = m.windValue === 0 ? 0 : 1 + Math.min(2, Math.floor(m.windStrength * 3));
    if (changed('arrows', String(arrows))) el('arrows').innerHTML = skin.arrow.repeat(arrows);
    cls('arrows', 'head', m.windValue > 0);
    cls('arrows', 'tail', m.windValue < 0);
    text('wind', `${m.wind} m/s`);

    text('banner', m.banner);

    cls('side', 'compact', airborne);
    // live on the inrun, then frozen at the value on the edge
    const speed = m.takeoffSpeed || (m.phase === 'inrun' ? m.speed : '');
    row('speed', speed ? `${speed} km/h` : null);
    text('record', m.hillRecord === '–' ? '—' : `${m.hillRecord} m${m.newRecord ? ' *' : ''}`);
    row('session', m.sessionBest === '–' ? null : `${m.sessionBest} pkt`);
    row('leader', m.leader);
    row('rank', m.rank);
    row('toBeat', m.toBeat);
    text('toAdvanceLabel', m.advanceLabel);
    row('toAdvance', m.toAdvance);
    row('windPoints', m.windPoints);
    row('gatePoints', m.gatePoints);
    cls('side', 'alone', !m.leader && !m.rank && !m.toBeat && !m.toAdvance && !m.duel && !m.windPoints && !m.gatePoints);

    show('message', !!m.message);
    text('message', m.message);
    cls('message', 'hud-good', m.messageKind === 'good');
    cls('message', 'hud-bad', m.messageKind === 'bad');
    cls('message', 'hud-accent', m.messageKind === 'info');

    show('duel', !!m.duel);
    text('duelName', m.duel?.name ?? '');
    text('duelResult', m.duel ? dash(m.duel.result) : '');
    cls('duel', 'won', m.duel?.won === true);
    cls('duel', 'lost', m.duel?.won === false);
    text('athlete', m.athlete?.name ?? 'ZAWODNIK');
    text('country', m.athlete?.country ?? '');
    flag('flag', m.athlete?.country ?? '');
    show('distancePanel', !!m.distance);
    text('distance', m.distance ? `${m.distance} m` : '');
    show('notesPanel', !!m.notes);
    const notes = m.notes ?? [];
    if (changed('notes', JSON.stringify(notes))) {
      el('notes').replaceChildren(
        ...notes.map((n) => {
          const s = document.createElement('span');
          s.textContent = n.text;
          if (n.dropped) s.className = 'dropped';
          return s;
        }),
      );
    }
    show('pointsPanel', !!m.points);
    text('points', m.points);
    const comp = m.windPoints !== null && m.gatePoints !== null ? ` · wiatr ${m.windPoints} · belka ${m.gatePoints}` : '';
    text('split', m.points ? `styl ${m.stylePoints} + odl. ${m.distancePoints}${comp}` : '');
  };
}
