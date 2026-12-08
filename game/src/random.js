// A small seeded random number generator (mulberry32): the same seed gives the same game
// match, which is what makes the screenshot scenes repeatable and the kickoff fair.
export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let mix = Math.imul(state ^ (state >>> 15), 1 | state);
    mix = (mix + Math.imul(mix ^ (mix >>> 7), 61 | mix)) ^ mix;
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one of `choices` with the seeded random, for crowd shirts and confetti. */
export function pick(random, choices) {
  return choices[Math.floor(random() * choices.length)];
}
