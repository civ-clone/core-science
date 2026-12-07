"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlayerResearch = void 0;
const AdvanceRegistry_1 = require("./AdvanceRegistry");
const DataObject_1 = require("@civ-clone/core-data-object/DataObject");
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Complete_1 = require("./Rules/Complete");
const Cost_1 = require("./Rules/Cost");
const Offered_1 = require("./Rules/Offered");
const Requirements_1 = require("./Rules/Requirements");
const Yields_1 = require("./Yields");
const Started_1 = require("./Rules/Started");
const Withheld_1 = require("./Rules/Withheld");
// What a player's research sends a client: the constructor adds them, and `onHydrated` adds any that a save from before
//  one was added doesn't have.
const playerResearchKeys = [
    'available',
    'cleared',
    'complete',
    'cost',
    'offered',
    'progress',
    'researching',
];
class PlayerResearch extends DataObject_1.DataObject {
    constructor(player, advanceRegistry = AdvanceRegistry_1.instance, rulesRegistry = RuleRegistry_1.instance) {
        super();
        this._cleared = null;
        this._complete = [];
        this._researching = null;
        this._cost = new Yields_1.Research(Infinity);
        this._progress = new Yields_1.Research(0);
        // The advances the player started the game with, which are in `_complete` too. Missing from a game saved before it
        //  was kept, as a loaded game's fields are restored, not initialised: `startingAdvances()` reads that as none.
        this._starting = [];
        this._advanceRegistry = advanceRegistry;
        this._player = player;
        this._rulesRegistry = rulesRegistry;
        this.addKey(...playerResearchKeys);
    }
    /**
     * A save keeps the keys the research had when it was made, so research loaded from a save made before a key existed
     *  would never send it, however often it was saved again (civ-clone/web-renderer#870). Adds those it's missing.
     */
    onHydrated() {
        const keys = this.keys();
        this.addKey(...playerResearchKeys.filter((key) => !keys.includes(key)));
    }
    add(researchYield) {
        this._progress.add(researchYield);
        this.check();
    }
    /**
     * Adds `CompleteAdvance` to the advances the player knows, unless it's known already and not repeatable. `starting`:
     *  whether it's one the player starts the game with (`startingAdvances()`), rather than one gained in play.
     */
    addAdvance(CompleteAdvance, { starting = false } = {}) {
        if (!CompleteAdvance.repeatable &&
            this._complete.some((advance) => advance instanceof CompleteAdvance)) {
            return;
        }
        if (this._researching === CompleteAdvance) {
            this._researching = null;
            this._cleared = {
                reason: 'acquired',
                advance: CompleteAdvance,
            };
        }
        else if (this._researching === null) {
            // Researching nothing, the last reason is no longer the latest news (civ-clone/web-renderer#726).
            this._cleared = null;
        }
        const completedResearch = new CompleteAdvance();
        this._complete.push(completedResearch);
        if (starting) {
            this._starting = [...this.startingAdvances(), completedResearch];
        }
        this._rulesRegistry.process(Complete_1.default, this, completedResearch);
    }
    available() {
        const rules = this._rulesRegistry.get(Requirements_1.default);
        return this._advanceRegistry.filter((AvailableAdvance) => rules
            .filter((rule) => rule.validate(AvailableAdvance, this._complete))
            .every((rule) => rule.process(AvailableAdvance, this._complete) === true) &&
            (AvailableAdvance.repeatable ||
                !this._complete.some((advance) => advance instanceof AvailableAdvance)));
    }
    check() {
        if (this._researching !== null &&
            this._progress.value() >= this._cost.value()) {
            if (this._rulesRegistry
                .process(Withheld_1.default, this, this._researching)
                .some((withheld) => withheld === true)) {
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
            this._rulesRegistry.process(Complete_1.default, this, completedResearch);
        }
    }
    /**
     * Why the player is researching nothing, or `null` while they research something, or when that isn't known (a new
     *  game, or an older save).
     */
    cleared() {
        var _a;
        if (this._researching !== null) {
            return null;
        }
        // A player's research restored from a save made before this existed has no `_cleared` at all.
        return (_a = this._cleared) !== null && _a !== void 0 ? _a : null;
    }
    complete() {
        return this._complete;
    }
    completed(CompleteAdvance) {
        return this._complete.some((advance) => advance instanceof CompleteAdvance);
    }
    /**
     * The advances the player is offered to choose from: those `available()`, narrowed by every `Offered` rule, in the
     *  order `available()` gives them. Each rule is given its own copy, so one that sorts or changes it in place
     *  changes nothing else.
     */
    offered() {
        const available = this.available();
        return this._rulesRegistry
            .get(Offered_1.default)
            .filter((rule) => rule.validate(this, [...available]))
            .map((rule) => { var _a; return (_a = rule.process(this, [...available])) !== null && _a !== void 0 ? _a : available; })
            .reduce((offered, allowed) => offered.filter((AdvanceType) => allowed.includes(AdvanceType)), available);
    }
    cost() {
        return this._cost;
    }
    player() {
        return this._player;
    }
    progress() {
        return this._progress;
    }
    research(AdvanceToResearch) {
        const [cost] = this._rulesRegistry.process(Cost_1.default, AdvanceToResearch, this);
        this._cost.set(cost);
        this._researching = AdvanceToResearch;
        this._cleared = null;
        this._rulesRegistry.process(Started_1.default, this, AdvanceToResearch);
    }
    researching() {
        return this._researching;
    }
    /**
     * The advances the player started the game with (`addAdvance`'s `starting`), in the order they were added: those of
     *  `complete()` that weren't gained in play. None for a game saved before they were kept.
     */
    startingAdvances() {
        var _a;
        return (_a = this._starting) !== null && _a !== void 0 ? _a : [];
    }
}
exports.PlayerResearch = PlayerResearch;
PlayerResearch.transient = ['_advanceRegistry', '_rulesRegistry'];
exports.default = PlayerResearch;
//# sourceMappingURL=PlayerResearch.js.map