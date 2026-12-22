// Jumper HD spike: phase of every ANIM.SKI frame 71..177 (summary of docs/spikes/jumper/POSES.md).
export interface Phase {
  id: 'skis' | 'bar' | 'start' | 'inrun' | 'takeoff' | 'flight' | 'prelanding' | 'outrun' | 'reaction' | 'fall' | 'unused';
  label: string;
}

const P = (id: Phase['id'], label: string): Phase => ({ id, label });

export function phaseOf(n: number): Phase {
  if (n === 71) return P('skis', 'narta pozioma (SuksiLaskussa / SuksiLennossa)');
  if (n >= 72 && n <= 83) return P('skis', `narta w dół ${n - 71} (SuksiLaskussa, lot: kulmas > 0)`);
  if (n >= 84 && n <= 90) return P('skis', `narta w górę ${n - 83} (odbicie ${n - 12}, lot: kulmas < 0)`);
  if (n >= 91 && n <= 95) return P('unused', `odbicie ${n - 12}, nieużywane`);
  if (n >= 96 && n <= 100) return P('unused', 'puste');
  if (n >= 101 && n <= 105) return P('inrun', `rozbieg ${n - 100}/5 (LaskuAsento)`);
  if (n === 106) return P('flight', 'lot: przerotowany < 50 (LentoAnim)');
  if (n === 107) return P('flight', 'lot: optimum 50–61 (LentoAnim)');
  if (n >= 108 && n <= 111) return P('flight', `lot: kulma1 ${['62–76', '77–95', '96–119', '120–149'][n - 108]} (LentoAnim)`);
  if (n === 112) return P('flight', 'lot 150–186 / koniec wybicia (LentoAnim, PonnAnim)');
  if (n === 113) return P('flight', 'lot: wyprostowany ≥ 187 (LentoAnim)');
  if (n === 114) return P('prelanding', 'przed lądowaniem: telemark (113+landing)');
  if (n === 115) return P('prelanding', 'przed lądowaniem: równonóż (113+landing)');
  if (n === 116) return P('unused', 'nieużywane (113+3)');
  if (n >= 117 && n <= 123) return P('takeoff', `wybicie ${n - 116}/7 (PonnAnim)`);
  if (n >= 124 && n <= 127) return P('outrun', `zjazd telemark, ${['stromo', '', '', 'płasko'][n - 124] || 'średnio'} (LaskuAnim)`);
  if (n === 128 || n === 129) return P('outrun', `prostowanie po telemarku ${n - 127}/2`);
  if (n >= 130 && n <= 133) return P('outrun', `zjazd równonóż (LaskuAnim+6)`);
  if (n === 134 || n === 135) return P('outrun', `prostowanie po równonóż ${n - 133}/2`);
  if (n === 136) return P('reaction', 'stoi, wynik 76–104 % K');
  if (n === 137) return P('reaction', 'rozczarowanie ≤ 75 % K');
  if (n === 138) return P('unused', 'nieużywane (zakomentowane)');
  if (n === 139) return P('reaction', 'radość ≥ 105 % K');
  if (n === 140) return P('reaction', 'radość 105–114 % K');
  if (n === 141) return P('reaction', 'duża radość ≥ 115 % K');
  if (n >= 142 && n <= 145) return P('fall', `upadek bez lądowania ${n - 141} (kupat 1/2)`);
  if (n >= 146 && n <= 148) return P('fall', 'leży po upadku kupat 1/2, wg stoku');
  if (n === 149 || n === 150) return P('unused', 'puste');
  if (n >= 151 && n <= 155) return P('fall', `upadek po lądowaniu ${n - 150}/5 (kupat 3)`);
  if (n >= 156 && n <= 159) return P('fall', `upadek po równonóż ${n - 155} (kupat 3, +5)`);
  if (n >= 160 && n <= 163) return P('fall', 'leży po upadku kupat 3, wg stoku');
  if (n === 164) return P('bar', 'belka: siedzi, czeka (ParruAnim)');
  if (n >= 165 && n <= 168) return P('start', `ruszenie z belki ${n - 164}/4`);
  if (n === 169 || n === 170) return P('bar', 'belka: pochylenie (ParruAnim 1000)');
  if (n === 171 || n === 172) return P('bar', 'belka: patrzy do tyłu (ParruAnim 1060)');
  if (n >= 173 && n <= 175) return P('bar', 'belka: poprawia gogle (ParruAnim 2000)');
  if (n === 176) return P('bar', 'belka: przed pluciem (ParruAnim 3000)');
  if (n === 177) return P('bar', 'belka: plucie (ParruAnim 3025)');
  return P('unused', '');
}

/**
 * Falls: frames where the jumper lies on the snow without skis. The renderer lowers the body until its lowest point
 * touches the ground (HD sets carry the lowest point of every pixel column in index.json `bottoms`), so it never hovers.
 * 142/143 (flailing in the air), 151–153 and 156–157 (still standing on the skis, falling over) are not in the list.
 */
export const LYING_FRAMES: ReadonlySet<number> = new Set([144, 145, 146, 147, 148, 154, 155, 158, 159, 160, 161, 162, 163]);
