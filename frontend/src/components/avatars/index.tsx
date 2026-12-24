/**
 * Public API for the Sabha avatar pool.
 *
 * - `AVATARS`: the 14 curated avatar descriptions.
 * - `AvatarArt`: a circular flat-editorial portrait, sized by its parent.
 * - `pickAvatarIds`: deterministic distinct avatar ids, shuffled per salt.
 */

import { useId } from 'react';
import type { JSX } from 'react';
import { AVATARS, avatarArt } from './catalog';

import type { AvatarSpec } from './catalog';

export type { AvatarSpec } from './catalog';

export { AVATARS };

export interface AvatarArtProps {
  /** Avatar id; unknown ids fall back to AVATARS[0]. */
  avatarId: string;
  /** CSS color of the circular backdrop. */
  background?: string;
  className?: string;
  /** Include a <title> element for a11y. */
  title?: boolean;
}

export function AvatarArt({
  avatarId,
  background = '#F3EFE8',
  className,
  title = true,
}: AvatarArtProps): JSX.Element {
  const rawId = useId();
  const clipId = 'sabha-av-' + rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const spec: AvatarSpec = AVATARS.find((a) => a.id === avatarId) ?? AVATARS[0];
  const Art = avatarArt(avatarId);
  return (
    <svg
      viewBox="0 0 128 128"
      width="100%"
      height="100%"
      shapeRendering="auto"
      role="img"
      aria-label={spec.label}
      className={className}
    >
      {title ? <title>{spec.label}</title> : null}
      <defs>
        <clipPath id={clipId}>
          <circle cx="64" cy="64" r="64" />
        </clipPath>
      </defs>
      <circle cx="64" cy="64" r="64" fill={background} />
      <g clipPath={`url(#${clipId})`}>
        <Art />
      </g>
    </svg>
  );
}

/** Deterministic PRNG (mulberry32); same seed, same sequence. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick `count` distinct avatar ids (capped at 14). Without a salt the pool
 * keeps its stable order; with a salt it is deterministically shuffled, so
 * different sessions see different rosters while the same (count, salt)
 * always yields the same result.
 */
export function pickAvatarIds(count: number, salt?: number): string[] {
  const n = Math.floor(Math.max(0, Math.min(count, AVATARS.length)));
  const pool = AVATARS.map((a) => a.id);
  if (salt === undefined) {
    return pool.slice(0, n);
  }
  const rand = mulberry32(Math.imul(salt, 0x9e3779b1) ^ 0x85ebca6b);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, n);
}
