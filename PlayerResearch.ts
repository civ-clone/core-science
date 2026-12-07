import {
  AdvanceRegistry,
  instance as advanceRegistryInstance,
} from './AdvanceRegistry';
import {
  DataObject,
  IDataObject,
} from '@civ-clone/core-data-object/DataObject';
import {
  RuleRegistry,
  instance as ruleRegistryInstance,
} from '@civ-clone/core-rule/RuleRegistry';
import Advance from './Advance';
import Complete from './Rules/Complete';
import Cost from './Rules/Cost';
import Offered from './Rules/Offered';
import Player from '@civ-clone/core-player/Player';
import Requirements from './Rules/Requirements';
import { Research } from './Yields';
import Started from './Rules/Started';
import Withheld from './Rules/Withheld';

/**
 * Why a player is researching nothing (civ-clone/web-renderer#726): they discovered `advance` (`completed`), or were
 *  given the advance they were researching some other way (`acquired`). A ruleset may give its own reasons.
 */
export type PlayerResearchClearedReason = 'acquired' | 'completed' | string;

export interface IPlayerResearchCleared {
  reason: PlayerResearchClearedReason;
  advance: typeof Advance;
}

/** How an advance is added: `starting`, whether the player starts the game with it rather than gaining it in play. */
export interface AddAdvanceOptions {
  starting?: boolean;
}

export interface IPlayerResearch extends IDataObject {
  add(researchYield: Research): void;
  addAdvance(
    CompleteAdvance: typeof Advance,
    options?: AddAdvanceOptions
  ): void;
  available(): (typeof Advance)[];
  check(): void;
  cleared(): IPlayerResearchCleared | null;
  complete(): Advance[];
  completed(CompleteAdvance: typeof Advance): boolean;
  cost(): Research;
  offered(): (typeof Advance)[];
  player(): Player;
  progress(): Research;
  research(AdvanceToResearch: typeof Advance): void;
  researching(): typeof Advance | null;
  startingAdvances(): Advance[];
}

// What a player's research sends a client: the constructor adds them, and `onHydrated` adds any that a save from before
//  one was added doesn't have.
const playerResearchKeys: (keyof PlayerResearch)[] = [
  'available',
  'cleared',
  'complete',
  'cost',
  'offered',
  'progress',
  'researching',
];

export class PlayerResearch extends DataObject implements IPlayerResearch {
  static readonly transient = ['_advanceRegistry', '_rulesRegistry'];
  private _advanceRegistry: AdvanceRegistry;
  private _cleared: IPlayerResearchCleared | null = null;
  private _complete: Advance[] = [];
  private _researching: typeof Advance | null = null;
  private _player: Player;
  private _cost: Research = new Research(Infinity);
  private _progress: Research = new Research(0);
  private _rulesRegistry: RuleRegistry;
  // The advances the player started the game with, which are in `_complete` too. Missing from a game saved before it
  //  was kept, as a loaded game's fields are restored, not initialised: `startingAdvances()` reads that as none.
  private _starting?: Advance[] = [];

  constructor(
    player: Player,
    advanceRegistry: AdvanceRegistry = advanceRegistryInstance,
    rulesRegistry: RuleRegistry = ruleRegistryInstance
  ) {
    super();

    this._advanceRegistry = advanceRegistry;
    this._player = player;
    this._rulesRegistry = rulesRegistry;

    this.addKey(...playerResearchKeys);
  }

  /**
   * A save keeps the keys the research had when it was made, so research loaded from a save made before a key existed
   *  would never send it, however often it was saved again (civ-clone/web-renderer#870). Adds those it's missing.
   */
  onHydrated(): void {
    const keys = this.keys();

    this.addKey(...playerResearchKeys.filter((key) => !keys.includes(key)));
  }

  add(researchYield: Research): void {
    this._progress.add(researchYield);

    this.check();
  }

  /**
   * Adds `CompleteAdvance` to the advances the player knows, unless it's known already and not repeatable. `starting`:
   *  whether it's one the player starts the game with (`startingAdvances()`), rather than one gained in play.
   */
  addAdvance(
    CompleteAdvance: typeof Advance,
    { starting = false }: AddAdvanceOptions = {}
  ): void {
    if (
      !CompleteAdvance.repeatable &&
      this._complete.some(
        (advance: Advance): boolean => advance instanceof CompleteAdvance
      )
    ) {
      return;
    }

    if (this._researching === CompleteAdvance) {
      this._researching = null;
      this._cleared = {
        reason: 'acquired',
        advance: CompleteAdvance,
      };
    } else if (this._researching === null) {
      // Researching nothing, the last reason is no longer the latest news (civ-clone/web-renderer#726).
      this._cleared = null;
    }

    const completedResearch = new CompleteAdvance();

    this._complete.push(completedResearch);

    if (starting) {
      this._starting = [...this.startingAdvances(), completedResearch];
    }

    this._rulesRegistry.process(Complete, this, completedResearch);
  }

  available(): (typeof Advance)[] {
    const rules: Requirements[] = this._rulesRegistry.get(Requirements);

    return this._advanceRegistry.filter(
      (AvailableAdvance: typeof Advance): boolean =>
        rules
          .filter((rule: Requirements): boolean =>
            rule.validate(AvailableAdvance, this._complete)
          )
          .every(
            (rule: Requirements): boolean =>
              rule.process(AvailableAdvance, this._complete) === true
          ) &&
        (AvailableAdvance.repeatable ||
          !this._complete.some(
            (advance: Advance): boolean => advance instanceof AvailableAdvance
          ))
    );
  }

  check(): void {
    if (
      this._researching !== null &&
      this._progress.value() >= this._cost.value()
    ) {
      if (
        this._rulesRegistry
          .process(Withheld, this, this._researching)
          .some((withheld: boolean): boolean => withheld === true)
      ) {
        // Spent, and nothing gained: the player goes on researching the same advance.
        this._progress.subtract(this._cost);

        return;
      }

      const completedResearch = new this._researching();

      this._complete.push(completedResearch);
      this._cleared = {
        reason: 'completed',
        advance: this._researching,
      };
      this._researching = null;
      this._progress.subtract(this._cost);

      this._cost.set(Infinity);

      this._rulesRegistry.process(Complete, this, completedResearch);
    }
  }

  /**
   * Why the player is researching nothing, or `null` while they research something, or when that isn't known (a new
   *  game, or an older save).
   */
  cleared(): IPlayerResearchCleared | null {
    if (this._researching !== null) {
      return null;
    }

    // A player's research restored from a save made before this existed has no `_cleared` at all.
    return this._cleared ?? null;
  }

  complete(): Advance[] {
    return this._complete;
  }

  completed(CompleteAdvance: typeof Advance): boolean {
    return this._complete.some(
      (advance: Advance): boolean => advance instanceof CompleteAdvance
    );
  }

  /**
   * The advances the player is offered to choose from: those `available()`, narrowed by every `Offered` rule, in the
   *  order `available()` gives them. Each rule is given its own copy, so one that sorts or changes it in place
   *  changes nothing else.
   */
  offered(): (typeof Advance)[] {
    const available = this.available();

    return this._rulesRegistry
      .get(Offered)
      .filter((rule: Offered): boolean => rule.validate(this, [...available]))
      .map(
        (rule: Offered): (typeof Advance)[] =>
          rule.process(this, [...available]) ?? available
      )
      .reduce(
        (
          offered: (typeof Advance)[],
          allowed: (typeof Advance)[]
        ): (typeof Advance)[] =>
          offered.filter((AdvanceType: typeof Advance): boolean =>
            allowed.includes(AdvanceType)
          ),
        available
      );
  }

  cost(): Research {
    return this._cost;
  }

  player(): Player {
    return this._player;
  }

  progress(): Research {
    return this._progress;
  }

  research(AdvanceToResearch: typeof Advance): void {
    const [cost] = this._rulesRegistry.process(Cost, AdvanceToResearch, this);

    this._cost.set(cost);
    this._researching = AdvanceToResearch;
    this._cleared = null;

    this._rulesRegistry.process(Started, this, AdvanceToResearch);
  }

  researching(): typeof Advance | null {
    return this._researching;
  }

  /**
   * The advances the player started the game with (`addAdvance`'s `starting`), in the order they were added: those of
   *  `complete()` that weren't gained in play. None for a game saved before they were kept.
   */
  startingAdvances(): Advance[] {
    return this._starting ?? [];
  }
}

export default PlayerResearch;
