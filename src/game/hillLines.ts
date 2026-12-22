// TV lines on the landing slope (step 4b, docs/17 §10): to lead, to go through (or to beat the knockout opponent) and the
// hill record, as SlopeMarks for the renderer. The colours match the swatches of the HUD rows (ui/hud.css). Pure.
import type { SlopeMark } from './render/pack/slopeOverlay';

export const LINE_COLORS = { lead: '#ff9f1c', advance: '#2fb350', ko: '#2b7de9', record: '#d6322a' } as const;

/** length along the slope and thickness of a line mark, grid px */
const LENGTH = 6;
const THICK = 2;

export interface LineDistances {
  lead: number | null;
  advance: number | null;
  ko: number | null;
}

/** the marks to draw this frame; `record` is the hill record (m) or null */
export function hillLines(d: LineDistances | null, record: number | null): SlopeMark[] {
  const out: SlopeMark[] = [];
  const mark = (at: number | null, role: SlopeMark['role'], color: string): void => {
    if (at !== null && at > 0) out.push({ kind: 'mark', at, role, color, length: LENGTH, thickness: THICK });
  };
  mark(record, 'record', LINE_COLORS.record);
  if (d) {
    mark(d.advance, 'advance', LINE_COLORS.advance);
    mark(d.ko, 'ko', LINE_COLORS.ko);
    mark(d.lead, 'lead', LINE_COLORS.lead);
  }
  return out;
}
