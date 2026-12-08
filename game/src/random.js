// Kampung Kickoff — the seeded random number source.
//
// Every bit of chance in the match comes from here and nowhere else: the crowd's
// shirt colours, the wobble on a shot, a pass going astray, an AI carrier deciding
// to shoot. One seed always deals the same sequence, so the same seed always plays
// the same match — the screenshots, the title backdrop and a replay all agree.
//
// mulberry32 is a small, fast 32-bit generator with a long period and no hidden
// state beyond the one number it carries. It never touches Math.random or the
// clock, so nothing in the game can surprise a replay.

/**
 * A random source from a seed: call the returned function and it hands back the
 * next number in [0, 1), the same order every time for the same seed.
 */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state |= 0;
    state = (state + 0x6D2B79F5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** One element of an array, picked by a random source — the crowd's shirt, a confetti colour. */
export function pick(random, array) {
  return array[Math.floor(random() * array.length)];
}
