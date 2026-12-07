"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Withheld = void 0;
const Rule_1 = require("@civ-clone/core-rule/Rule");
/**
 * Whether research that has just reached the cost of `Advance` gains nothing: when any answer is `true`, the cost is
 *  spent and the player goes on researching `Advance`, with what was left over (civ-clone/web-renderer#174: on
 *  Chieftain, v474.05 withholds half of a computer player's advances that the human doesn't have). With no answers,
 *  the advance is discovered.
 */
class Withheld extends Rule_1.default {
}
exports.Withheld = Withheld;
exports.default = Withheld;
//# sourceMappingURL=Withheld.js.map