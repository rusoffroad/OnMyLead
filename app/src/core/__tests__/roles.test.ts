import { describe, expect, it } from 'vitest';

import { canPassLead, canRemoveRider, friendlyRoleError, handOffPrompt, passLeadPrompt, removePrompt, rosterActions, tailGunnerId } from '../roles';

const m = (user_id: string, role: string, status = 'joined') => ({ user_id, role, status });
const roster = [m('o', 'organizer'), m('co', 'co_organizer'), m('a', 'rider'), m('b', 'rider'), m('w', 'rider', 'waitlisted')];

describe('tailGunnerId', () => {
  it('finds the joined rider at the rear', () => {
    expect(tailGunnerId([m('o', 'organizer'), m('a', 'sweep')])).toBe('a');
    expect(tailGunnerId([m('o', 'organizer'), m('a', 'sweep', 'cancelled')])).toBeNull();
    expect(tailGunnerId(roster)).toBeNull();
  });
});

describe('rosterActions', () => {
  it('lets the organizer give away the ride, name a leader and a tail gunner', () => {
    expect(rosterActions(roster, 'o', 'o', 'a')).toEqual({ handOff: 'ride', leader: true, tailGunner: true });
  });

  it('lets the organizer give the ride to a co-organizer but not demote them', () => {
    expect(rosterActions(roster, 'o', 'o', 'co')).toEqual({ handOff: 'ride', leader: false, tailGunner: false });
  });

  it('gives a co-organizer roles but not the hand-off', () => {
    expect(rosterActions(roster, 'o', 'co', 'a')).toEqual({ handOff: null, leader: true, tailGunner: true });
  });

  it('lets an assigned Leader hand over the lead and pick the tail gunner', () => {
    const r = [m('o', 'organizer'), m('l', 'leader'), m('a', 'rider')];
    expect(rosterActions(r, 'o', 'l', 'a')).toEqual({ handOff: 'lead', leader: false, tailGunner: true });
    expect(rosterActions(r, 'o', 'l', 'o')).toEqual({ handOff: 'lead', leader: false, tailGunner: false });
  });

  it('gives plain riders nothing', () => {
    expect(rosterActions(roster, 'o', 'a', 'b')).toEqual({ handOff: null, leader: false, tailGunner: false });
  });

  it('gives nothing on yourself, on people who have not joined, or once the ride is over', () => {
    const none = { handOff: null, leader: false, tailGunner: false };
    expect(rosterActions(roster, 'o', 'o', 'o')).toEqual(none);
    expect(rosterActions(roster, 'o', 'o', 'w')).toEqual(none);
    expect(rosterActions(roster, 'o', 'o', 'a', true)).toEqual(none);
    expect(rosterActions(roster, 'o', null, 'a')).toEqual(none);
  });
});

describe('handOffPrompt', () => {
  it('says what happens to each side', () => {
    expect(handOffPrompt('ride', 'Ben').title).toBe('Give the ride to Ben?');
    expect(handOffPrompt('ride', 'Ben').message).toContain('You stay on the ride as a rider');
    expect(handOffPrompt('lead', 'Ben').message).toContain('messages to the leader go to them');
  });
});

describe('friendlyRoleError', () => {
  it('explains a missing migration and the database refusals', () => {
    expect(friendlyRoleError('Could not find the function public.hand_off_ride(p_ride, p_to) in the schema cache')).toContain('switched on yet');
    expect(friendlyRoleError('they need to have joined the ride first')).toBe('They need to join the ride first.');
    expect(friendlyRoleError('the leader and organizers can\'t also be tail gunner')).toContain('pick another rider');
    expect(friendlyRoleError('network down')).toBe('network down');
  });
});

describe('canRemoveRider', () => {
  const r = [m('o', 'organizer'), m('co', 'co_organizer'), m('l', 'leader'), m('a', 'rider'), m('t', 'sweep'), m('w', 'rider', 'waitlisted'), m('gone', 'rider', 'cancelled')];

  it('lets the organizer remove anyone but themselves', () => {
    for (const x of ['co', 'l', 'a', 't', 'w']) expect(canRemoveRider(r, 'o', 'o', x)).toBe(true);
    expect(canRemoveRider(r, 'o', 'o', 'o')).toBe(false);
  });

  it('lets a co-organizer or the Leader remove riders and the tail gunner only', () => {
    for (const me of ['co', 'l']) {
      expect(canRemoveRider(r, 'o', me, 'a')).toBe(true);
      expect(canRemoveRider(r, 'o', me, 't')).toBe(true);
      expect(canRemoveRider(r, 'o', me, 'o')).toBe(false);
    }
    expect(canRemoveRider(r, 'o', 'l', 'co')).toBe(false);
    expect(canRemoveRider(r, 'o', 'co', 'l')).toBe(false);
  });

  it('gives plain riders, people off the ride and finished rides nothing', () => {
    expect(canRemoveRider(r, 'o', 'a', 't')).toBe(false);
    expect(canRemoveRider(r, 'o', 'o', 'gone')).toBe(false);
    expect(canRemoveRider(r, 'o', 'o', 'a', true)).toBe(false);
    expect(canRemoveRider(r, 'o', null, 'a')).toBe(false);
  });
});

describe('removePrompt', () => {
  it('names the rider and says they can come back', () => {
    const p = removePrompt('Gus');
    expect(p.title).toBe('Remove Gus from the ride?');
    expect(p.message).toContain('can join again');
    expect(p.confirm).toBe('Remove');
  });

  it('explains the database refusals', () => {
    expect(friendlyRoleError('only the organizer or leader can remove riders')).toBe('Only the organizer or leader can remove riders.');
    expect(friendlyRoleError('the organizer can\'t be removed')).toBe('The organizer can’t be removed.');
    expect(friendlyRoleError('Could not find the function public.remove_ride_member(p_ride, p_user) in the schema cache')).toContain('switched on yet');
  });
});

describe('canPassLead', () => {
  it('lets the organizer who leads pass the lead to any joined rider, but not to themselves', () => {
    expect(canPassLead(roster, 'o', 'o', 'a')).toBe(true);
    expect(canPassLead(roster, 'o', 'o', 'co')).toBe(true);
    expect(canPassLead(roster, 'o', 'o', 'o')).toBe(false);
    expect(canPassLead(roster, 'o', 'o', 'w')).toBe(false);
    expect(canPassLead(roster, 'o', 'o', 'nobody')).toBe(false);
  });

  it('lets an assigned Leader pass it on, or back to the organizer', () => {
    const r = [m('o', 'organizer'), m('l', 'leader'), m('a', 'rider'), m('s', 'sweep')];
    expect(canPassLead(r, 'o', 'l', 'a')).toBe(true);
    expect(canPassLead(r, 'o', 'l', 's')).toBe(true);
    expect(canPassLead(r, 'o', 'l', 'o')).toBe(true);
    expect(canPassLead(r, 'o', 'l', 'l')).toBe(false);
  });

  it('lets the organizer and co-organizers move the lead while someone else leads', () => {
    const r = [m('o', 'organizer'), m('co', 'co_organizer'), m('l', 'leader'), m('a', 'rider')];
    expect(canPassLead(r, 'o', 'o', 'a')).toBe(true);
    expect(canPassLead(r, 'o', 'co', 'a')).toBe(true);
    expect(canPassLead(r, 'o', 'co', 'co')).toBe(true);
    expect(canPassLead(r, 'o', 'co', 'l')).toBe(false);
  });

  it('never lets a rider or tail gunner who does not lead pass it, nor anyone once the ride is over', () => {
    const r = [m('o', 'organizer'), m('a', 'rider'), m('s', 'sweep')];
    expect(canPassLead(r, 'o', 'a', 's')).toBe(false);
    expect(canPassLead(r, 'o', 's', 'a')).toBe(false);
    expect(canPassLead(r, 'o', 'o', 'a', true)).toBe(false);
    expect(canPassLead(r, 'o', null, 'a')).toBe(false);
  });
});

describe('passLeadPrompt', () => {
  it('asks before passing the lead, and says the organizer stays', () => {
    const p = passLeadPrompt('Gus', false);
    expect(p.title).toBe('Make Gus the Leader?');
    expect(p.message).toContain('organizer stays the organizer');
    expect(p.confirm).toBe('Make Leader');
    expect(passLeadPrompt('Olga', true).message).toContain('Olga leads again');
  });
});
