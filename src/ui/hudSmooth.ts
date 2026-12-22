// Second HUD skin: smooth retro vector look (SVG shapes, gradients). Same data keys as the pixel skin, so ui/hud.ts binds both.
// SJ3: hill and standings in the top right corner, round and jumper in the bottom left one.
import type { HudSkin } from './hud';

const lamp = (name: string, x: number): string =>
  `<circle class="hs-socket" cx="${x}" cy="12" r="9.5"/><circle class="hs-lamp ${name}" cx="${x}" cy="12" r="7"/><ellipse class="hs-glint" cx="${x - 2}" cy="9" rx="3" ry="1.8"/>`;

/** a row; `line` puts the colour swatch of a TV line on the hill before the label (step 4b) */
const row = (label: string, key: string, full = false, line = ''): string =>
  `<div class="hud-row${full ? ' full' : ''}" data-k="${key}Row"><span class="hs-label">${line ? `<i class="hud-swatch ${line}"></i>` : ''}<span data-k="${key}Label">${label}</span></span><span data-k="${key}"></span></div>`;

const TEMPLATE = `
<svg width="0" height="0" aria-hidden="true"><defs>
  <linearGradient id="hs-chrome" x1="0" y1="0" x2="0" y2="1"><stop class="hs-chrome-top" offset="0"/><stop class="hs-chrome-bottom" offset="1"/></linearGradient>
</defs></svg>
<div class="sj-panel hs-side" data-k="side">
  <div class="sj-head hs-title"><span class="hs-hill"><span class="hs-flag" data-k="hillFlag"></span><b data-k="hill"></b></span><b class="hs-k">K<span data-k="k"></span></b></div>
  <div class="hs-meta"><span><span class="hs-label">HS</span> <span data-k="hs"></span></span><span><span class="hs-label">belka</span> <b data-k="gate"></b></span></div>
  <div class="hs-rows">
  ${row('najazd', 'speed')}
  ${row('rekord', 'record', false, 'record')}
  ${row('sesja', 'session', true)}
  <div class="hs-sep full"></div>
  <div class="hud-duel full-width" data-k="duel" hidden><span class="hs-label">rywal</span><span data-k="duelName"></span><span data-k="duelResult"></span></div>
  ${row('lider', 'leader', true)}
  ${row('miejsce', 'rank', true)}
  ${row('do pobicia', 'toBeat', true, 'lead')}
  ${row('do awansu', 'toAdvance', true, 'advance')}
  ${row('pkt wiatr', 'windPoints', true)}
  ${row('pkt belka', 'gatePoints', true)}
  </div>
</div>
<div class="sj-panel hs-jumper">
  <div class="hs-banner" data-k="banner"></div>
  <div class="hs-athlete"><span class="hs-flag" data-k="flag"></span><b data-k="athlete"></b><span class="hs-label" data-k="country"></span></div>
  <div class="hs-result">
    <div class="hs-distance" data-k="distancePanel"><b data-k="distance"></b></div>
    <div class="hs-notes" data-k="notesPanel"><span data-k="notes"></span></div>
    <div class="hs-points" data-k="pointsPanel"><b data-k="points"></b><span class="hs-label">pkt</span></div>
  </div>
  <div class="hs-split hs-label" data-k="split"></div>
</div>
<div class="hs-message" data-k="message"></div>
<div class="sj-panel hs-wind-box">
  <svg class="hs-lights" data-k="lights" viewBox="0 0 72 24"><rect class="hs-case" x="0.5" y="0.5" width="71" height="23" rx="11.5"/>${lamp('red', 14)}${lamp('amber', 36)}${lamp('green', 58)}</svg>
  <div class="hs-wind"><span class="hs-label">wiatr</span><span class="hs-arrows" data-k="arrows"></span><b data-k="wind"></b></div>
</div>`;

export const SMOOTH_SKIN: HudSkin = {
  template: TEMPLATE,
  arrow: '<svg viewBox="0 0 8 12"><path d="M1.5 1.5 6.5 6 1.5 10.5"/></svg>',
};
