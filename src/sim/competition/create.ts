// The competition the options ask for.
import { Competition, type CompetitionHill, type CompetitionOptions } from './competition';
import { KingCompetition } from './king';
import { TeamCompetition, type TeamOptions } from './teams';

export interface AnyCompetitionOptions extends CompetitionOptions {
  /** King of the Hill: the challenge, 0..5 */
  king?: number;
  /** a team competition */
  team?: TeamOptions;
}

export function createCompetition(hill: CompetitionHill, o: AnyCompetitionOptions): Competition {
  if (o.king !== undefined) return new KingCompetition(hill, { ...o, king: o.king });
  if (o.team) return new TeamCompetition(hill, { ...o, team: o.team });
  return new Competition(hill, o);
}
