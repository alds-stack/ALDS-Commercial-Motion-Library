/**
 * Deterministic noise for presets that scatter detail (drops, droplets, glints).
 *
 * `rnd(...key)` hashes integer keys to [0, 1). The same key gives the same value on every machine, in every
 * render tab and on every frame, so a preset that draws its "random" layout from it (never Math.random)
 * previews and renders identically. Give each kind of draw its own salt key so they stay independent.
 */
export const rnd = (...key: number[]) => {
  let h = 0x811c9dc5;
  for (const k of key) {
    h = Math.imul(h ^ (k | 0), 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
  }
  h = Math.imul(h ^ (h >>> 16), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};
