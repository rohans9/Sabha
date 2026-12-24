/**
 * Reusable flat-editorial portrait primitives for Sabha avatars.
 *
 * Geometry contract shared by every portrait (viewBox 0 0 128 128):
 *   - head:  ellipse centered at (64, 56), rx 18.5, ry 21.5
 *   - eyes:  y 55.4, x 56.6 / 71.4
 *   - brows: y 47.6
 *   - mouth: y 65-70
 *   - shoulders: torso top edge at y 93.5 (center), spanning the full frame
 *   - hair / headwear never rises above y ~22
 *
 * Style rules: solid fills only, no gradients/filters/raster, no outlines
 * except deliberate thin detail lines (nose, glasses frames, neckline trims).
 */

import type { JSX } from 'react';

// ---------------------------------------------------------------------------
// Palettes
// ---------------------------------------------------------------------------

export interface SkinTone {
  /** Base skin fill. */
  skin: string;
  /** Slightly darker tone: nose line, blush, subtle detail. */
  shade: string;
  /** Mouth / lip color with enough contrast on the base skin. */
  mouth: string;
}

/** Six skin tones, deep to light. */
export const SKIN = {
  s1: { skin: '#F1C9A5', shade: '#DFA97B', mouth: '#8A4A3E' },
  s2: { skin: '#E0AC7E', shade: '#CB9061', mouth: '#7A3F34' },
  s3: { skin: '#C68B59', shade: '#AD7343', mouth: '#693429' },
  s4: { skin: '#A86F45', shade: '#8F5A32', mouth: '#582A20' },
  s5: { skin: '#8A5735', shade: '#6F4123', mouth: '#452018' },
  s6: { skin: '#6B4127', shade: '#522C17', mouth: '#301309' },
} satisfies Record<string, SkinTone>;

export interface HairColor {
  base: string;
  /** Darker variant used for brows and hair detail lines. */
  shade: string;
}

export const HAIR = {
  black: { base: '#1E1A18', shade: '#121010' },
  darkBrown: { base: '#3B2A20', shade: '#2A1D15' },
  brown: { base: '#5A3D2B', shade: '#452D1D' },
  auburn: { base: '#8A4A2E', shade: '#6C3620' },
  grey: { base: '#C9C2B8', shade: '#A79D8E' },
  teal: { base: '#2F5D62', shade: '#23484C' },
} satisfies Record<string, HairColor>;

/** The shared clothing palette. No color may dress more than two avatars. */
export const CLOTH = {
  sage: '#2E6F5E',
  ochre: '#C88A2B',
  slate: '#4A5A75',
  indigo: '#3B4D7A',
  plum: '#7A4260',
  teal: '#2F5D62',
  terracotta: '#A14E2E',
  moss: '#5B6B3A',
  charcoal: '#2A2622',
} as const;

const EYE = '#2B2018';

// ---------------------------------------------------------------------------
// Face geometry
// ---------------------------------------------------------------------------

export function Ears({ skin }: { skin: string }): JSX.Element {
  return (
    <g fill={skin}>
      <ellipse cx={45.2} cy={58.5} rx={2.7} ry={4.3} />
      <ellipse cx={82.8} cy={58.5} rx={2.7} ry={4.3} />
    </g>
  );
}

export function Neck({ skin }: { skin: string }): JSX.Element {
  return <rect x={58.5} y={70} width={11} height={28} fill={skin} />;
}

export function Head({ skin }: { skin: string }): JSX.Element {
  return <ellipse cx={64} cy={56} rx={18.5} ry={21.5} fill={skin} />;
}

export function Blush({ shade }: { shade: string }): JSX.Element {
  return (
    <g fill={shade} opacity={0.45}>
      <ellipse cx={52.6} cy={62.5} rx={3.1} ry={1.9} />
      <ellipse cx={75.4} cy={62.5} rx={3.1} ry={1.9} />
    </g>
  );
}

export function Eyes(): JSX.Element {
  return (
    <g>
      <ellipse cx={56.6} cy={55.4} rx={2.35} ry={2.9} fill={EYE} />
      <ellipse cx={71.4} cy={55.4} rx={2.35} ry={2.9} fill={EYE} />
      <circle cx={55.9} cy={54.4} r={0.75} fill="#FFFFFF" opacity={0.9} />
      <circle cx={70.7} cy={54.4} r={0.75} fill="#FFFFFF" opacity={0.9} />
    </g>
  );
}

export function Brows({ color }: { color: string }): JSX.Element {
  return (
    <g fill={color}>
      <rect x={52.7} y={47.6} width={7.9} height={2.15} rx={1.05} />
      <rect x={67.4} y={47.6} width={7.9} height={2.15} rx={1.05} />
    </g>
  );
}

export function Nose({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M65.4 53.2 C63.6 56.6 63 59.6 65.2 61.6"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
    />
  );
}

export type MouthKind = 'slight' | 'broad' | 'calm';

export function MouthSlight({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M58.3 66.4 Q64 70.8 69.7 66.4"
      fill="none"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
    />
  );
}

export function MouthCalm({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M59.4 67.2 Q64 68.9 68.6 67.2"
      fill="none"
      stroke={color}
      strokeWidth={2.1}
      strokeLinecap="round"
    />
  );
}

export function MouthBroad({ color }: { color: string }): JSX.Element {
  return (
    <path d="M56.6 65.2 Q64 74.2 71.4 65.2 Q64 67.6 56.6 65.2 Z" fill={color} />
  );
}

/** Eyes + brows + nose + blush + mouth, at the shared facial grid. */
export function Face({
  shade,
  brow,
  mouthColor,
  mouth,
}: {
  shade: string;
  brow: string;
  mouthColor: string;
  mouth: MouthKind;
}): JSX.Element {
  return (
    <g>
      <Blush shade={shade} />
      <Eyes />
      <Brows color={brow} />
      <Nose color={shade} />
      {mouth === 'broad' ? (
        <MouthBroad color={mouthColor} />
      ) : mouth === 'calm' ? (
        <MouthCalm color={mouthColor} />
      ) : (
        <MouthSlight color={mouthColor} />
      )}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Torso
// ---------------------------------------------------------------------------

export function Shoulders({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M10 128 V117 C10 102.5 32.5 93.5 64 93.5 C95.5 93.5 118 102.5 118 117 V128 Z"
      fill={color}
    />
  );
}

/** Crew / scoop neckline trim. */
export function CrewNeck({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M55.2 95.2 Q64 101.4 72.8 95.2"
      fill="none"
      stroke={color}
      strokeWidth={2.6}
      strokeLinecap="round"
    />
  );
}

/** Two flat collar points, e.g. for a shirt. */
export function ShirtCollar({ color }: { color: string }): JSX.Element {
  return (
    <g fill={color}>
      <path d="M64 93.6 L55.4 92.8 L57.6 102.6 Z" />
      <path d="M64 93.6 L72.6 92.8 L70.4 102.6 Z" />
    </g>
  );
}

/** Mandarin band collar + placket + buttons, for a kurta. */
export function KurtaNeck({ color }: { color: string }): JSX.Element {
  return (
    <g>
      <path d="M55.4 93.2 Q64 99.6 72.6 93.2 L72.6 96.6 Q64 103 55.4 96.6 Z" fill={color} />
      <path d="M64 100.6 V116" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <circle cx={64} cy={104.4} r={1.15} fill={color} />
      <circle cx={64} cy={109.2} r={1.15} fill={color} />
    </g>
  );
}

/** Shirt triangle under a blazer, plus two lapels. */
export function CollarV({ light, dark }: { light: string; dark: string }): JSX.Element {
  return (
    <g>
      <path d="M57 94 L71 94 L64 111.5 Z" fill={light} />
      <path d="M64 93.8 L55.2 94.6 L59 108 L52.2 103.4 Z" fill={dark} />
      <path d="M64 93.8 L72.8 94.6 L69 108 L75.8 103.4 Z" fill={dark} />
    </g>
  );
}

/** Wrap-around scarf with a hanging tail, worn over a coat. */
export function Scarf({ color, shade }: { color: string; shade: string }): JSX.Element {
  return (
    <g>
      <path
        d="M42.5 104 C46.5 94.5 54.5 90 64 90 C73.5 90 81.5 94.5 85.5 104 L85.5 112 C80 103.5 72.5 99.5 64 99.5 C55.5 99.5 48 103.5 42.5 112 Z"
        fill={color}
      />
      <path d="M59 96.5 L69 96.5 L67.5 115 L60.5 115 Z" fill={shade} />
    </g>
  );
}

// ---------------------------------------------------------------------------
// Hair
// ---------------------------------------------------------------------------

/** Short cropped hair with a swept fringe. */
export function HairCrop({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M45.4 57.5 C44.8 38 51.5 29.3 64 29.3 C76.5 29.3 83.2 38 82.6 57.5 C81.4 48.6 78.6 43.6 74.2 41.6 C65.8 37.9 54.6 40 49.4 45.9 C47.2 48.6 46.2 52.6 45.4 57.5 Z"
      fill={color}
    />
  );
}

/** Side-parted hair with a comb sweep and a parting line. */
export function HairSidePart({ color, shade }: { color: string; shade: string }): JSX.Element {
  return (
    <g>
      <path
        d="M45.4 56.5 C44.9 37.5 52 29.3 64 29.3 C76 29.3 83.1 37.5 82.6 56.5 C81.7 46.5 78.4 41.2 72.8 39.6 C67 38 59.5 38.8 54.6 42.2 C49.6 45.7 46.6 50.4 45.4 56.5 Z"
        fill={color}
      />
      <path
        d="M58.6 30.8 C55.8 36.8 54.2 44.4 53.8 52"
        fill="none"
        stroke={shade}
        strokeWidth={1.4}
        strokeLinecap="round"
        opacity={0.8}
      />
    </g>
  );
}

/** Thin scalp band, buzz cut. */
export function HairBuzz({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M46.1 53.5 C46.6 37.8 53.2 30.4 64 30.4 C74.8 30.4 81.4 37.8 81.9 53.5 C80.3 41.8 73.3 36 64 36 C54.7 36 47.7 41.8 46.1 53.5 Z"
      fill={color}
    />
  );
}

/** Hair pulled into a top bun (bun peak reaches y 22). */
export function HairBun({ color }: { color: string }): JSX.Element {
  return (
    <g fill={color}>
      <circle cx={64} cy={29.2} r={7.2} />
      <path d="M45.4 56.5 C44.9 37.5 52 29.3 64 29.3 C76 29.3 83.1 37.5 82.6 56.5 C81.4 47.5 78.2 42.4 72.8 40.6 C66.6 38.6 58.4 39.4 53.4 43 C49 46.2 46.4 50.8 45.4 56.5 Z" />
    </g>
  );
}

/** Long hair mass behind the head, drawn before torso and head. */
export function HairLongBack({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M40.5 106 L40.5 57 C40.5 35.5 50 27.2 64 27.2 C78 27.2 87.5 35.5 87.5 57 L87.5 106 Z"
      fill={color}
    />
  );
}

/** Long hair in front: two strands over the shoulders + a fringe. */
export function HairLongFront({
  color,
  fringe,
}: {
  color: string;
  fringe: 'part' | 'swept';
}): JSX.Element {
  return (
    <g fill={color}>
      <path d="M46.4 53 C44.8 71 45.4 87 43 104.5 L52 104.5 C50.2 88 50.6 71 52 57.5 Z" />
      <path d="M81.6 53 C83.2 71 82.6 87 85 104.5 L76 104.5 C77.8 88 77.4 71 76 57.5 Z" />
      {fringe === 'part' ? (
        <path d="M45.9 55 C45.9 36.5 52.6 29.8 64 29.8 C75.4 29.8 82.1 36.5 82.1 55 C79.6 43.2 72.6 38.6 64.9 38.6 C63.1 34.9 60.9 34.9 59.1 38.6 C51.4 38.6 48.4 43.2 45.9 55 Z" />
      ) : (
        <path d="M45.9 55 C45.9 36.5 52.6 29.8 64 29.8 C75.4 29.8 82.1 36.5 82.1 55 C81 44.5 77.4 39.6 71.6 38.4 C65.4 37.2 57.6 38.6 52.8 42.6 C48.8 45.9 46.8 50 45.9 55 Z" />
      )}
    </g>
  );
}

/** Wavy hair mass behind the head, drawn before torso and head. */
export function HairWavyBack({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M38.8 103 C44.2 93.5 40.8 80 42.4 65.5 C42.4 40.5 51.4 27.2 64 27.2 C76.6 27.2 85.6 40.5 85.6 65.5 C87.2 80 83.8 93.5 89.2 103 Z"
      fill={color}
    />
  );
}

/** Wavy hair in front: fringe + two wavy locks over the shoulders. */
export function HairWavyFront({ color }: { color: string }): JSX.Element {
  return (
    <g fill={color}>
      <path d="M45.8 54.5 C45.6 37.2 52.6 29.8 64 29.8 C75.4 29.8 82.4 37.2 82.2 54.5 C79 43.4 72.2 39 64 39 C55.8 39 49 43.4 45.8 54.5 Z" />
      <path d="M44.6 56 C42.8 68 45.2 78 41.8 90 C46.2 86.5 48.6 77 47.6 67.5 C47.2 62.5 46.2 58.8 44.6 56 Z" />
      <path d="M83.4 56 C85.2 68 82.8 78 86.2 90 C81.8 86.5 79.4 77 80.4 67.5 C80.8 62.5 81.8 58.8 83.4 56 Z" />
    </g>
  );
}

/** Tight curls / afro as a cloud of circles (peak reaches y 22). */
export function HairCurls({ color }: { color: string }): JSX.Element {
  const puffs: Array<[number, number, number]> = [
    [64, 31.8, 9.8],
    [51.5, 32.5, 9],
    [76.5, 32.5, 9],
    [44.5, 42, 8],
    [83.5, 42, 8],
    [48, 29, 6.5],
    [80, 29, 6.5],
    [44, 52, 5.5],
    [84, 52, 5.5],
  ];
  return (
    <g fill={color}>
      {puffs.map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
      ))}
    </g>
  );
}

/** Two braids of beads-and-circles hanging over the shoulders. */
export function HairBraids({ color, bead }: { color: string; bead: string }): JSX.Element {
  const left: Array<[number, number, number]> = [
    [41.6, 61, 4.8],
    [40.7, 69, 4.5],
    [41, 77, 4.4],
    [42.4, 85, 4.3],
    [44.4, 93, 4.3],
  ];
  const right: Array<[number, number, number]> = [
    [86.4, 61, 4.8],
    [87.3, 69, 4.5],
    [87, 77, 4.4],
    [85.6, 85, 4.3],
    [83.6, 93, 4.3],
  ];
  return (
    <g>
      <g fill={color}>
        {left.map(([cx, cy, r]) => (
          <circle key={`l${cx}-${cy}`} cx={cx} cy={cy} r={r} />
        ))}
        {right.map(([cx, cy, r]) => (
          <circle key={`r${cx}-${cy}`} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      <circle cx={46.2} cy={99.4} r={2.1} fill={bead} />
      <circle cx={81.8} cy={99.4} r={2.1} fill={bead} />
    </g>
  );
}

// ---------------------------------------------------------------------------
// Headwear
// ---------------------------------------------------------------------------

/** Sikh turban: dome, front peak fold, wrap band. */
export function Turban({ color, shade }: { color: string; shade: string }): JSX.Element {
  return (
    <g>
      <path
        d="M43.6 60.5 C42.8 39.5 51 26.3 64 26.3 C77 26.3 85.2 39.5 84.4 60.5 C83.4 50.8 79.6 45.9 74 44.4 L54 44.4 C48.4 45.9 44.6 50.8 43.6 60.5 Z"
        fill={color}
      />
      <path
        d="M64 26.3 C60.2 26.3 56.3 28.4 54 32.2 C59.6 30.4 62.4 32.4 63.6 36.8 C64.8 32.4 68.4 30.4 74 32.2 C71.7 28.4 67.8 26.3 64 26.3 Z"
        fill={shade}
      />
      <path
        d="M44.9 52.8 C51.2 45.6 76.8 45.6 83.1 52.8 C83.5 50.2 82.4 47.7 80.3 45.9 C74.9 41.3 53.1 41.3 47.7 45.9 C45.6 47.7 44.5 50.2 44.9 52.8 Z"
        fill={shade}
        opacity={0.55}
      />
    </g>
  );
}

/**
 * Hijab back: full drape over the shoulders with an egg-shaped face opening
 * (evenodd hole), drawn after the torso and before the head.
 */
export function HijabBack({ color }: { color: string }): JSX.Element {
  return (
    <path
      fillRule="evenodd"
      d="M39.5 108 L39.5 59 C39.5 37.5 49.5 26.3 64 26.3 C78.5 26.3 88.5 37.5 88.5 59 L88.5 108 Z M64 36 C73.6 36 80.8 44.5 80.8 56.2 C80.8 67.2 73.6 75.9 64 75.9 C54.4 75.9 47.2 67.2 47.2 56.2 C47.2 44.5 54.4 36 64 36 Z"
      fill={color}
    />
  );
}

/** Hijab front: inner wrap edge over the forehead + drape under the chin. */
export function HijabFront({ shade }: { shade: string }): JSX.Element {
  return (
    <g fill={shade}>
      <path d="M47.2 51.5 C47.8 39.3 54.4 32.8 64 32.8 C73.6 32.8 80.2 39.3 80.8 51.5 C78.2 41.6 71.7 37.4 64 37.4 C56.3 37.4 49.8 41.6 47.2 51.5 Z" />
      <path d="M46.2 69 C49.8 77.4 56.4 81.8 64 81.8 C71.6 81.8 78.2 77.4 81.8 69 L84.2 77 C79.4 86.6 72 91.2 64 91.2 C56 91.2 48.6 86.6 43.8 77 Z" />
    </g>
  );
}

// ---------------------------------------------------------------------------
// Facial hair
// ---------------------------------------------------------------------------

/** Full beard wrapping the jaw, with a mouth opening (evenodd hole). */
export function Beard({ color }: { color: string }): JSX.Element {
  return (
    <path
      fillRule="evenodd"
      d="M46.4 58 C46.4 72 53 80.4 64 80.4 C75 80.4 81.6 72 81.6 58 C81.6 64.6 78.2 66.6 73.6 66 L54.4 66 C49.8 66.6 46.4 64.6 46.4 58 Z M55.6 66.2 C55.6 63.6 59.4 62.2 64 62.2 C68.6 62.2 72.4 63.6 72.4 66.2 C72.4 68.9 68.6 70.6 64 70.6 C59.4 70.6 55.6 68.9 55.6 66.2 Z"
      fill={color}
    />
  );
}

export function Moustache({ color }: { color: string }): JSX.Element {
  return (
    <path
      d="M56.8 63.6 C59.2 62 62.2 62.4 64 63.9 C65.8 62.4 68.8 62 71.2 63.6 C71.2 65.5 67.6 66.1 64 65.3 C60.4 66.1 56.8 65.5 56.8 63.6 Z"
      fill={color}
    />
  );
}

/** Translucent jaw shadow suggesting stubble. */
export function Stubble({ color }: { color: string }): JSX.Element {
  return (
    <path
      opacity={0.35}
      d="M47 57.5 C47.2 70.5 53.6 78.3 64 78.3 C74.4 78.3 80.8 70.5 81 57.5 C80.9 64.7 77.3 68 72.6 67.5 L55.4 67.5 C50.7 68 47.1 64.7 47 57.5 Z"
      fill={color}
    />
  );
}

// ---------------------------------------------------------------------------
// Accessories
// ---------------------------------------------------------------------------

const FRAME = '#332B23';

export function GlassesRound({ frame = FRAME }: { frame?: string }): JSX.Element {
  return (
    <g stroke={frame} strokeWidth={1.8} fill="#FFFFFF" fillOpacity={0.14}>
      <circle cx={56.6} cy={55.2} r={6.1} />
      <circle cx={71.4} cy={55.2} r={6.1} />
      <path d="M62.7 53.6 Q64 52.4 65.3 53.6" fill="none" />
      <path d="M50.5 54.2 L45.6 52.6" fill="none" strokeLinecap="round" />
      <path d="M77.5 54.2 L82.4 52.6" fill="none" strokeLinecap="round" />
    </g>
  );
}

export function GlassesRect({ frame = FRAME }: { frame?: string }): JSX.Element {
  return (
    <g stroke={frame} strokeWidth={1.8} fill="#FFFFFF" fillOpacity={0.14}>
      <rect x={50.3} y={51.2} width={12.6} height={8.2} rx={2.8} />
      <rect x={65.1} y={51.2} width={12.6} height={8.2} rx={2.8} />
      <path d="M62.9 54.4 H65.1" fill="none" />
      <path d="M50.3 54 L45.6 52.6" fill="none" strokeLinecap="round" />
      <path d="M77.7 54 L82.4 52.6" fill="none" strokeLinecap="round" />
    </g>
  );
}

export function Bindi({ color }: { color: string }): JSX.Element {
  return <circle cx={64} cy={44.4} r={1.7} fill={color} />;
}

export function Earrings({ color }: { color: string }): JSX.Element {
  return (
    <g fill={color}>
      <circle cx={44.6} cy={64} r={1.9} />
      <circle cx={83.4} cy={64} r={1.9} />
    </g>
  );
}

export function NoseStud({ color }: { color: string }): JSX.Element {
  return <circle cx={66.8} cy={61.9} r={1.05} fill={color} />;
}
