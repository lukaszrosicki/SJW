// SPDX-License-Identifier: GPL-3.0-or-later
// The style of a hill's scenery (public/styles/<id>.json, docs/20_STYL.md). The code that reads it lives in
// generatory_pasm/poly-style.js (shared with the generators, which are classic scripts); these are its types.
import type { LightRule, RuleStyleId, SeasonId, WeatherId } from '../light/styles';
import type { HillSound } from '../../audio/settings';
import type { BeamLook, VectorRecipe } from '../recipe';
import type { Attendance } from '../../audio/catalogue';
import type { CrowdDuring } from '../crowd/anim';
import type { BandField } from '../hill2/bands';

import type { Variants } from './variants';
import type { Mist } from './mist';
import type { LayerCopy } from './layers';

export type RampName = 'sky' | 'snow' | 'rock' | 'forest' | 'grass' | 'water' | 'wood' | 'roof' | 'wall' | 'accent';
export type FullRampName = RampName | 'rock2' | 'forest2' | 'concrete' | 'steel' | 'matting'
  | 'scree' | 'alpine' | 'dwarf' | 'conifer' | 'broadleaf' | 'field' | 'firn' | 'dolomite' | 'volcanic';
export type PlanKey = 'far' | 'massif' | 'ridge' | 'low' | 'side' | 'valley' | 'near';

export interface StyleSeason {
  /** 0..1 of the winter snow line the mountains keep */
  snowKeep: number;
  /** 0..1 snow on stones, bushes and drifts */
  spriteSnow: number;
  roofSnow: boolean;
  /** snow on the trees, meadows and low ranges, 0..1: a range the hill's seed picks from */
  cover: [number, number];
  /** the lakes are frozen */
  ice: boolean;
}

export type StyleTime = Partial<LightRule> & {
  /** the sky of this time, zenith to horizon; missing = the day sky in the time's rule */
  sky?: string[];
};

export interface SceneStyle {
  version: 2;
  id: string;
  name: string;
  author?: string;
  /** a few words about the style */
  short?: string;
  extends?: string;
  /** the tones the generators take */
  palette: Record<RampName, string[]>;
  /** a style that names a palette file (public/palettes): the file's id and all its ramps */
  paletteName?: string;
  full?: Record<FullRampName, string[]>;
  grade: { warmth: number; blueCut: number; saturation: number };
  seasons: Record<SeasonId, StyleSeason>;
  fog: { air: string | null; plans: Partial<Record<PlanKey, { haze?: number; mist?: number }>> };
  times: Partial<Record<RuleStyleId, StyleTime>>;
  /** settings of each generator, in the shape the generator takes (sky, mountains, slopes, sprites, arena) */
  generators: Record<string, unknown>;
  /** v2: the order of the scene's layers, back to front (layers.ts); missing = where the generators put them */
  layers?: string[];
  variants?: Variants;
  /** the sprites of the base the style uses: "kind:shape" or "file:name.svg" */
  sprites?: string[];
  mists?: Mist[];
  /** the spectators on the stands; missing = as the hill has them */
  crowd?: StyleCrowd;
  /** what stands on the jump; missing = as the hill has it */
  jump?: StyleJump;
  /** inrun track, precipitation and own sounds; missing = automatic */
  sound?: HillSound;
  /** the light of the floodlights */
  beam?: BeamLook;
  /** 0..1: a soft shade behind the flight path, so that the jumper stands out */
  veil?: number;
  /** the fields of the run-out boards (hill2/bands.ts); missing = the default ones */
  bands?: BandField[];
  copies?: LayerCopy[];
  /** the horizontal parallax of the mountain plans, by layer key */
  parallax?: Record<string, number>;
  /** layers the style switches off, by key */
  off?: string[];
}

/** what a style says about the jump itself */
export type StyleJump = Pick<VectorRecipe, 'inrunTop' | 'inrunSupports' | 'inrunToEdge' | 'lamps' | 'rails' | 'railLooks' | 'boards' | 'boardStyle' | 'marks' | 'markNumbers' | 'zoneStyle'>;

/** how full the stands are and what the spectators do */
export interface StyleCrowd {
  attendance?: Attendance;
  during?: CrowdDuring;
  /** false = they do not answer the landing */
  react?: boolean;
  /** the part of the places taken when the stands are "few" / "full" */
  few?: number;
  full?: number;
}

/** a style in one season and time of day */
export interface StyleLook {
  id: string;
  season: SeasonId;
  time: WeatherId;
  ramps: Record<RampName, string[]>;
  full?: Record<FullRampName, string[]>;
  air: string;
  /** the season, its cover picked for the hill */
  snow: Omit<StyleSeason, 'cover'> & { cover: number };
  rule: LightRule | null;
  sky: string[] | null;
}
