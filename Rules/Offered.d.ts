import Advance from '../Advance';
import PlayerResearch from '../PlayerResearch';
import Rule from '@civ-clone/core-rule/Rule';
/**
 * Which of `available`, the advances `playerResearch` could research, the player is offered to choose from: each answer
 *  is the advances that rule allows, and only those every answer allows are offered (`PlayerResearch#offered`). With no
 *  answers, every one. A ruleset may offer fewer than can be researched (civ-clone/web-renderer#174: from Warlord up,
 *  v474.05's menu leaves some out).
 */
export declare class Offered extends Rule<
  [playerResearch: PlayerResearch, available: (typeof Advance)[]],
  (typeof Advance)[]
> {}
export default Offered;
