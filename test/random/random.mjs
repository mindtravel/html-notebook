// What the random tests share. Each takes a seed, and does the very same for the same one again.

/** Numbers by chance, the same ones for the same [seed]. */
export function randomOf(seed) {
  const random = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let x = Math.imul(seed ^ seed >>> 15, 1 | seed);
    x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  }, below = (many) => Math.floor(random() * many);
  return { random, below, chance: (part) => random() < part, pick: (all) => all[below(all.length)] };
}
/** When those that go on from page to page end. */
export const ends = Date.now() + (process.env.SECONDS ?? 40) * 1000;
