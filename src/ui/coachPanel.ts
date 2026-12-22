// The coach's card in the corner of the picture (game/coach.ts says what is on it). Touches the page only when it changes.
import type { Trait } from '../sim/career';
import type { CoachCard } from '../game/coach';
import { coachPortrait } from './careerArt';
import { esc } from './careerView';

export interface CoachFace {
  name: string;
  /** what the portrait is drawn from */
  key: string;
  trait: Trait;
}
export const CLUB_COACH: CoachFace = { name: 'Trener', key: 'trener klubowy', trait: 'mentor' };

export function createCoachPanel(root: HTMLElement): (card: CoachCard | null, face?: CoachFace) => void {
  let shown = '';
  return (card, face = CLUB_COACH) => {
    const now = card ? JSON.stringify([card, face]) : '';
    if (now === shown) return;
    shown = now;
    root.hidden = !card;
    if (!card) return;
    const rows = card.rows.map((r) => `<li class="g${r.grade}"><span>${esc(r.label)}</span><i>${'<b></b>'.repeat(3)}</i><em>${esc(r.note)}</em></li>`).join('');
    root.className = card.kind;
    root.innerHTML = `<div class="co-head">${coachPortrait(face.key, face.trait)}<span><b>${esc(face.name)}</b><small>${card.kind === 'tip' ? 'przed skokiem' : 'ocena skoku'}</small></span></div>`
      + `<p>${esc(card.line)}</p>${rows ? `<ul>${rows}</ul>` : ''}`;
  };
}
