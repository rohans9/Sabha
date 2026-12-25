/**
 * Catalog of the 14 Sabha avatars. Each entry composes shared primitives from
 * `art.tsx` on the common portrait grid, so switching between avatars never
 * shifts the head, eyes, or shoulders.
 *
 * Clothing color budget (no color dresses more than two avatars):
 *   sage a04+a10, ochre a02+a06, slate a08+a14, indigo a02+a05,
 *   plum a03+a11, teal a03+a12, terracotta a09+a14, moss a07+a13,
 *   charcoal a01.
 */

import type { JSX } from 'react';
import type { MouthKind, SkinTone } from './art';
import {
  Bindi,
  CLOTH,
  CollarV,
  CrewNeck,
  Ears,
  Earrings,
  Face,
  GlassesRect,
  GlassesRound,
  HAIR,
  HairBraids,
  HairBuzz,
  HairBun,
  HairCrop,
  HairCurls,
  HairLongBack,
  HairLongFront,
  HairSidePart,
  HairWavyBack,
  HairWavyFront,
  Head,
  KurtaNeck,
  Moustache,
  Neck,
  NoseStud,
  Scarf,
  ShirtCollar,
  Shoulders,
  Beard,
  Stubble,
  Turban,
  HijabBack,
  HijabFront,
  SKIN,
} from './art';

export interface AvatarSpec {
  /** Stable id, "a01".."a14". */
  id: string;
  /** How the portrait presents; used to cast members coherently. */
  gender: 'male' | 'female';
  /** Short neutral visual description for alt text. */
  label: string;
}

/** Head + optional ears + neck + face, on the shared facial grid. */
function HeadAndFace({
  tone,
  brow,
  mouth,
  ears = false,
}: {
  tone: SkinTone;
  brow: string;
  mouth: MouthKind;
  ears?: boolean;
}): JSX.Element {
  return (
    <g>
      {ears ? <Ears skin={tone.skin} /> : null}
      <Neck skin={tone.skin} />
      <Head skin={tone.skin} />
      <Face shade={tone.shade} brow={brow} mouthColor={tone.mouth} mouth={mouth} />
    </g>
  );
}

/** a01 - short cropped hair, stubble, charcoal sweater. */
function AvatarA01(): JSX.Element {
  const t = SKIN.s5;
  const h = HAIR.black;
  return (
    <g>
      <Shoulders color={CLOTH.charcoal} />
      <CrewNeck color="#3F3831" />
      <HeadAndFace tone={t} brow={h.shade} mouth="calm" ears />
      <Stubble color={h.shade} />
      <HairCrop color={h.base} />
    </g>
  );
}

/** a02 - ochre turban, beard, indigo kurta. */
function AvatarA02(): JSX.Element {
  const t = SKIN.s3;
  const beard = HAIR.darkBrown;
  return (
    <g>
      <Shoulders color={CLOTH.indigo} />
      <KurtaNeck color="#2C3A5E" />
      <HeadAndFace tone={t} brow={beard.shade} mouth="slight" ears />
      <Beard color={beard.base} />
      <Moustache color={beard.base} />
      <Turban color={CLOTH.ochre} shade="#9C6A1B" />
    </g>
  );
}

/** a03 - plum hijab, teal top. */
function AvatarA03(): JSX.Element {
  const t = SKIN.s4;
  return (
    <g>
      <Shoulders color={CLOTH.teal} />
      <HijabBack color={CLOTH.plum} />
      <Head skin={t.skin} />
      <Face shade={t.shade} brow="#33241B" mouthColor={t.mouth} mouth="calm" />
      <HijabFront shade="#5F3149" />
    </g>
  );
}

/** a04 - long dark hair, sage blouse. */
function AvatarA04(): JSX.Element {
  const t = SKIN.s1;
  const h = HAIR.black;
  return (
    <g>
      <HairLongBack color={h.base} />
      <Shoulders color={CLOTH.sage} />
      <CrewNeck color="#235A4C" />
      <HeadAndFace tone={t} brow={h.shade} mouth="slight" />
      <HairLongFront color={h.base} fringe="part" />
    </g>
  );
}

/** a05 - bun, rectangular glasses, indigo blazer. */
function AvatarA05(): JSX.Element {
  const t = SKIN.s2;
  const h = HAIR.darkBrown;
  return (
    <g>
      <Shoulders color={CLOTH.indigo} />
      <CollarV light="#F3EFE8" dark="#2C3A5E" />
      <HeadAndFace tone={t} brow={h.shade} mouth="slight" ears />
      <HairBun color={h.base} />
      <GlassesRect />
      <Earrings color={CLOTH.ochre} />
    </g>
  );
}

/** a06 - tight curls, ochre shirt. */
function AvatarA06(): JSX.Element {
  const t = SKIN.s4;
  const h = HAIR.black;
  return (
    <g>
      <Shoulders color={CLOTH.ochre} />
      <ShirtCollar color="#9C6A1B" />
      <HeadAndFace tone={t} brow={h.shade} mouth="broad" />
      <HairCurls color={h.base} />
    </g>
  );
}

/** a07 - braids, moss top. */
function AvatarA07(): JSX.Element {
  const t = SKIN.s5;
  const h = HAIR.black;
  return (
    <g>
      <Shoulders color={CLOTH.moss} />
      <CrewNeck color="#47542C" />
      <HeadAndFace tone={t} brow={h.shade} mouth="slight" ears />
      <HairCrop color={h.base} />
      <HairBraids color={h.base} bead={CLOTH.ochre} />
    </g>
  );
}

/** a08 - grey hair, round glasses, slate blazer. */
function AvatarA08(): JSX.Element {
  const t = SKIN.s1;
  const h = HAIR.grey;
  return (
    <g>
      <Shoulders color={CLOTH.slate} />
      <CollarV light="#F3EFE8" dark="#39465C" />
      <HeadAndFace tone={t} brow={h.shade} mouth="calm" ears />
      <HairSidePart color={h.base} shade={h.shade} />
      <GlassesRound frame="#3A342C" />
    </g>
  );
}

/** a09 - side part, bindi, terracotta kurta. */
function AvatarA09(): JSX.Element {
  const t = SKIN.s3;
  const h = HAIR.brown;
  return (
    <g>
      <Shoulders color={CLOTH.terracotta} />
      <KurtaNeck color="#7E3C21" />
      <HeadAndFace tone={t} brow={h.shade} mouth="slight" ears />
      <HairSidePart color={h.base} shade={h.shade} />
      <Bindi color={CLOTH.plum} />
      <NoseStud color={CLOTH.ochre} />
    </g>
  );
}

/** a10 - buzz cut, beard, sage sweater. */
function AvatarA10(): JSX.Element {
  const t = SKIN.s2;
  const beard = HAIR.auburn;
  return (
    <g>
      <Shoulders color={CLOTH.sage} />
      <CrewNeck color="#235A4C" />
      <HeadAndFace tone={t} brow={beard.shade} mouth="broad" ears />
      <Beard color={beard.base} />
      <Moustache color={beard.shade} />
      <HairBuzz color={HAIR.darkBrown.base} />
    </g>
  );
}

/** a11 - wavy auburn hair, plum sweater. */
function AvatarA11(): JSX.Element {
  const t = SKIN.s1;
  const h = HAIR.auburn;
  return (
    <g>
      <HairWavyBack color={h.base} />
      <Shoulders color={CLOTH.plum} />
      <CrewNeck color="#5F3149" />
      <HeadAndFace tone={t} brow={h.shade} mouth="slight" />
      <HairWavyFront color={h.base} />
    </g>
  );
}

/** a12 - shaved head, moustache, teal shirt. */
function AvatarA12(): JSX.Element {
  const t = SKIN.s6;
  const h = HAIR.black;
  return (
    <g>
      <Shoulders color={CLOTH.teal} />
      <ShirtCollar color="#24494C" />
      <HeadAndFace tone={t} brow={h.shade} mouth="calm" ears />
      <Moustache color={h.base} />
      <Earrings color={CLOTH.ochre} />
    </g>
  );
}

/** a13 - teal-dyed hair, round glasses, moss top. */
function AvatarA13(): JSX.Element {
  const t = SKIN.s2;
  const h = HAIR.teal;
  return (
    <g>
      <Shoulders color={CLOTH.moss} />
      <CrewNeck color="#47542C" />
      <HeadAndFace tone={t} brow={h.shade} mouth="broad" ears />
      <HairCrop color={h.base} />
      <GlassesRound />
    </g>
  );
}

/** a14 - long hair, scarf, slate coat. */
function AvatarA14(): JSX.Element {
  const t = SKIN.s6;
  const h = HAIR.darkBrown;
  return (
    <g>
      <HairLongBack color={h.base} />
      <Shoulders color={CLOTH.slate} />
      <CollarV light="#F3EFE8" dark="#39465C" />
      <HeadAndFace tone={t} brow={h.shade} mouth="slight" />
      <HairLongFront color={h.base} fringe="swept" />
      <Scarf color={CLOTH.terracotta} shade="#7E3C21" />
    </g>
  );
}

export const AVATARS: AvatarSpec[] = [
  { id: 'a01', gender: 'male', label: 'Short hair, stubble, charcoal sweater' },
  { id: 'a02', gender: 'male', label: 'Ochre turban, beard, indigo kurta' },
  { id: 'a03', gender: 'female', label: 'Plum hijab, teal top' },
  { id: 'a04', gender: 'female', label: 'Long dark hair, sage blouse' },
  { id: 'a05', gender: 'female', label: 'Bun, rectangular glasses, indigo blazer' },
  { id: 'a06', gender: 'male', label: 'Tight curls, ochre shirt' },
  { id: 'a07', gender: 'female', label: 'Braids, moss top' },
  { id: 'a08', gender: 'male', label: 'Grey hair, round glasses, slate blazer' },
  { id: 'a09', gender: 'female', label: 'Side part, bindi, terracotta kurta' },
  { id: 'a10', gender: 'male', label: 'Buzz cut, beard, sage sweater' },
  { id: 'a11', gender: 'female', label: 'Wavy auburn hair, plum sweater' },
  { id: 'a12', gender: 'male', label: 'Shaved head, moustache, teal shirt' },
  { id: 'a13', gender: 'female', label: 'Teal-dyed hair, round glasses, moss top' },
  { id: 'a14', gender: 'female', label: 'Long hair, scarf, slate coat' },
];

const ART_BY_ID: Record<string, () => JSX.Element> = {
  a01: AvatarA01,
  a02: AvatarA02,
  a03: AvatarA03,
  a04: AvatarA04,
  a05: AvatarA05,
  a06: AvatarA06,
  a07: AvatarA07,
  a08: AvatarA08,
  a09: AvatarA09,
  a10: AvatarA10,
  a11: AvatarA11,
  a12: AvatarA12,
  a13: AvatarA13,
  a14: AvatarA14,
};

/** Portrait renderer for an avatar id; unknown ids fall back to AVATARS[0]. */
export function avatarArt(avatarId: string): () => JSX.Element {
  const entry = AVATARS.find((a) => a.id === avatarId) ?? AVATARS[0];
  const art = ART_BY_ID[entry.id];
  return art ?? AvatarA01;
}
