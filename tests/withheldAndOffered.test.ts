import { expect, spy, use } from 'chai';
import Advance from '../Advance';
import AdvanceRegistry from '../AdvanceRegistry';
import Complete from '../Rules/Complete';
import Cost from '../Rules/Cost';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Offered from '../Rules/Offered';
import Player from '@civ-clone/core-player/Player';
import PlayerResearch from '../PlayerResearch';
import Research from '../Yields/Research';
import RuleRegistry from '@civ-clone/core-rule/RuleRegistry';
import Withheld from '../Rules/Withheld';
import * as spies from 'chai-spies';

use(spies);

const researching = (...rules: (Withheld | Offered)[]) => {
  const advanceRegistry = new AdvanceRegistry(),
    ruleRegistry = new RuleRegistry(),
    playerResearch = new PlayerResearch(
      new Player(),
      advanceRegistry,
      ruleRegistry
    ),
    First = class First extends Advance {},
    Second = class Second extends Advance {},
    Third = class Third extends Advance {},
    completeSpy = spy();

  ruleRegistry.register(
    new Cost(new Effect(() => 10)),
    new Complete(new Effect(completeSpy)),
    ...rules
  );
  advanceRegistry.register(First, Second, Third);

  return { playerResearch, completeSpy, First, Second, Third };
};

describe('PlayerResearch: Withheld', (): void => {
  it('discovers the advance when no rule withholds it', (): void => {
    const { playerResearch, completeSpy, First } = researching(
      new Withheld(new Effect((): boolean => false))
    );

    playerResearch.research(First);
    playerResearch.add(new Research(12));

    expect(playerResearch.completed(First)).to.true;
    expect(playerResearch.researching()).to.null;
    expect(playerResearch.progress().value()).to.equal(2);
    expect(completeSpy).to.called.once;
  });

  it('spends the cost and gains nothing when a rule withholds it, and goes on researching it', (): void => {
    const withheldSpy = spy(),
      { playerResearch, completeSpy, First } = researching(
        new Withheld(
          new Effect((research: PlayerResearch, AdvanceType) => {
            withheldSpy(research, AdvanceType);

            return true;
          })
        )
      );

    playerResearch.research(First);
    playerResearch.add(new Research(12));

    expect(playerResearch.completed(First)).to.false;
    expect(playerResearch.researching()).to.equal(First);
    expect(playerResearch.cost().value()).to.equal(10);
    expect(playerResearch.progress().value()).to.equal(2);
    expect(playerResearch.cleared()).to.null;
    expect(completeSpy).to.not.called();
    expect(withheldSpy).to.called.once.with(playerResearch, First);
  });

  it('asks only once the cost is reached', (): void => {
    const withheldSpy = spy(() => true),
      { playerResearch, First } = researching(
        new Withheld(new Effect(withheldSpy))
      );

    playerResearch.research(First);
    playerResearch.add(new Research(9));

    expect(withheldSpy).to.not.called();
  });

  it("doesn't withhold an advance added directly", (): void => {
    const { playerResearch, First } = researching(
      new Withheld(new Effect((): boolean => true))
    );

    playerResearch.addAdvance(First);

    expect(playerResearch.completed(First)).to.true;
  });
});

describe('PlayerResearch: Offered', (): void => {
  it('offers every available advance with no rule', (): void => {
    const { playerResearch, First, Second, Third } = researching();

    expect(playerResearch.offered()).to.eql([First, Second, Third]);
  });

  it('offers only what every rule allows, in the order available() gives them', (): void => {
    const { playerResearch, First, Third } = researching(
      new Offered(
        new Effect((research, available) =>
          available.filter((AdvanceType) => AdvanceType.name !== 'Second')
        )
      ),
      new Offered(
        new Criterion(() => true),
        new Effect((research, available) => [...available].reverse())
      )
    );

    expect(playerResearch.offered()).to.eql([First, Third]);
    expect(playerResearch.available()).to.have.length(3);
  });

  it('keeps available()’s order when a rule sorts its list in place', (): void => {
    const { playerResearch, First, Second, Third } = researching(
      new Offered(new Effect((research, available) => available.reverse())),
      new Offered(new Effect((research, available) => available))
    );

    expect(playerResearch.offered()).to.eql([First, Second, Third]);
  });

  it('allows every advance when a rule gives nothing back', (): void => {
    const { playerResearch, First, Second, Third } = researching(
      new Offered(new Criterion(() => true))
    );

    expect(playerResearch.offered()).to.eql([First, Second, Third]);
  });

  it('sends what is offered to a client', (): void => {
    const { playerResearch, First } = researching(
      new Offered(new Effect(() => [First]))
    );

    expect(playerResearch.keys()).to.include('offered');
  });
});
