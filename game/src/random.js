// A small seeded random generator (mulberry32). Screenshot scenes seed it so
// the same ?seed= always stages the same frame; free play seeds from the clock.

export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [low, high) from the given generator. */
export function range(rng, low, high) {
  return low + rng() * (high - low);
}

/** One item of a list, picked by the generator. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}
