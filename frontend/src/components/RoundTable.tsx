/** The oval table: unobstructed seats, stance rings, speaking arcs with sparks, and theatrical focus. */
import type { ReactNode } from 'react';
import { AvatarArt } from './avatars';
import { optionColor, personaTint, signed, type Shift } from '../lib/format';
import { currentShifts, currentWave, estimating } from '../lib/selectors';
import { useSession } from '../lib/store';
import { twMerge } from './tw';

const RX = 42;
const RY = 38;

/** Seat `i` of `n`, spread left → top → right. Percent coordinates, so SVG and HTML share one space. */
function seatPos(i: number, n: number): { x: number; y: number } {
  const angle = n === 1 ? 90 : 168 - (156 * i) / (n - 1);
  const rad = (angle * Math.PI) / 180;
  return { x: 50 + RX * Math.cos(rad), y: 47 - RY * Math.sin(rad) };
}

const YOU = { x: 50, y: 90 };

const R = 17.5;
const CIRC = 2 * Math.PI * R;

/** One arc per option around the avatar; lengths are the current probabilities. */
function StanceRing({
  stance,
  optionIds,
  colors,
  shimmer,
}: {
  stance?: Record<string, number>;
  optionIds: string[];
  colors: string[];
  shimmer?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={twMerge('pointer-events-none absolute -inset-[5px]', shimmer && 'estimating rounded-full')}
      aria-hidden
    >
      {!stance ? (
        <circle cx="20" cy="20" r={R} fill="none" stroke="var(--line-strong)" strokeWidth="2" opacity="0.45" strokeDasharray="3 5" />
      ) : (
        <RingSegments stance={stance} optionIds={optionIds} colors={colors} />
      )}
    </svg>
  );
}

function RingSegments({
  stance,
  optionIds,
  colors,
}: {
  stance: Record<string, number>;
  optionIds: string[];
  colors: string[];
}) {
  let acc = 0;
  return (
    <>
      <circle cx="20" cy="20" r={R} fill="none" stroke="var(--line-strong)" strokeWidth="2.4" opacity="0.45" />
      {optionIds.map((id, i) => {
        const p = Math.max(0, Math.min(1, stance[id] ?? 0));
        const seg = p * CIRC;
        const el = (
          <circle
            key={id}
            cx="20"
            cy="20"
            r={R}
            fill="none"
            stroke={colors[i] ?? 'var(--sage)'}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0.1, seg - 1.6).toFixed(2)} ${(CIRC - seg + 1.6).toFixed(2)}`}
            strokeDashoffset={(-acc).toFixed(2)}
            transform="rotate(-90 20 20)"
            className="transition-all duration-700 ease-out"
          />
        );
        acc += seg;
        return el;
      })}
    </>
  );
}

interface SeatProps {
  personaId: string;
  index: number;
  count: number;
  halo: boolean;
  targeted: boolean;
  dimmed: boolean;
  shift: Shift | null;
  shiftColor: string | null;
  stance: Record<string, number> | undefined;
  optionIds: string[];
  colors: string[];
  shimmer: boolean;
  onClick?: () => void;
}

function Seat({
  personaId,
  index,
  count,
  halo,
  targeted,
  dimmed,
  shift,
  shiftColor,
  stance,
  optionIds,
  colors,
  shimmer,
  onClick,
}: SeatProps) {
  const avatarId = useSession((s) => s.avatarIds[personaId]);
  const persona = useSession((s) => s.personas.find((p) => p.id === personaId));
  const pos = seatPos(index, count);
  return (
    <div
      className="absolute -translate-x-1/2 -translate-y-1/2 transition-opacity duration-300"
      style={{
        left: `${pos.x}%`,
        top: `${pos.y}%`,
        opacity: dimmed ? 0.56 : 1,
        zIndex: halo ? 12 : targeted ? 11 : 10,
      }}
    >
      <div className="animate-seat-in relative flex flex-col items-center">
        {halo && (
          <>
            <span className="animate-halo absolute -inset-2 rounded-full bg-vermilion/30" aria-hidden />
            <span className="pointer-events-none absolute -inset-[7px] rounded-full ring-2 ring-vermilion/55" aria-hidden />
          </>
        )}
        <button
          onClick={onClick}
          title={persona ? `${persona.name} — ${persona.role} (click for trace)` : ''}
          className={twMerge(
            'relative h-14 w-14 rounded-full transition-transform duration-200 sm:h-[62px] sm:w-[62px]',
            onClick && 'cursor-pointer hover:scale-[1.06]',
          )}
        >
          <AvatarArt avatarId={avatarId ?? 'a01'} background={personaTint(index)} className="h-full w-full drop-shadow-sm" />
          {targeted && (
            <span className="pointer-events-none absolute -inset-[7px] rounded-full border-2 border-dashed border-vermilion/80" aria-hidden />
          )}
          <StanceRing stance={stance} optionIds={optionIds} colors={colors} shimmer={shimmer} />
        </button>

        <div className="mt-1.5 flex flex-col items-center">
          <div
            className={twMerge(
              'max-w-[96px] truncate rounded-full px-2 py-0.5 text-center text-[11px] font-medium transition-colors',
              halo
                ? 'bg-vermilion-soft text-vermilion-deep'
                : 'bg-raised/85 text-ink border border-line/70 shadow-2xs',
            )}
          >
            {persona?.name}
          </div>
          {shift && shiftColor && (
            <div
              key={`${shift.option.id}:${shift.delta.toFixed(3)}`}
              className="animate-pop-pill animate-flash tnum mt-1 rounded-full border border-line-strong bg-raised px-2 py-px text-[10.5px] font-bold shadow-sm"
              style={{ color: shiftColor }}
            >
              {signed(shift.delta)}%
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function YouSeat({ active }: { active: boolean }) {
  return (
    <div
      className="absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${YOU.x}%`, top: `${YOU.y}%`, zIndex: active ? 13 : 10 }}
    >
      <div className="relative flex flex-col items-center">
        {active && (
          <>
            <span className="animate-ripple absolute -inset-2.5 rounded-full bg-vermilion/28" aria-hidden />
            <span className="animate-ripple absolute -inset-2.5 rounded-full bg-vermilion/20" style={{ animationDelay: '0.65s' }} aria-hidden />
          </>
        )}
        <div
          className={twMerge(
            'flex h-12 w-12 items-center justify-center rounded-full border-2 text-[11px] font-semibold tracking-wide transition-all duration-300',
            active
              ? 'border-vermilion bg-vermilion text-white shadow-[var(--shadow-btn)] scale-105'
              : 'border-dashed border-line-strong bg-raised/70 text-subtle',
          )}
        >
          You
        </div>
      </div>
    </div>
  );
}

/** Speaking arc speaker → target with a glowing travelling spark. */
function SpeakArc({ from, to }: { from: { x: number; y: number }; to: { x: number; y: number } }) {
  const cx = (from.x + to.x) / 2 + (50 - (from.x + to.x) / 2) * 0.25;
  const cy = (from.y + to.y) / 2 + (47 - (from.y + to.y) / 2) * 0.25;
  const d = `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      style={{ zIndex: 5 }}
      aria-hidden
    >
      <path
        d={d}
        fill="none"
        stroke="var(--vermilion)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="5 6"
        className="animate-arc"
        vectorEffect="non-scaling-stroke"
        opacity="0.88"
      />
      <circle r="3.4" fill="var(--vermilion)" opacity="0.25">
        <animateMotion dur="1.25s" repeatCount="indefinite" path={d} />
      </circle>
      <circle r="2" fill="var(--vermilion)">
        <animateMotion dur="1.25s" repeatCount="indefinite" path={d} />
      </circle>
    </svg>
  );
}

export function RoundTable({
  center,
  compact = false,
}: {
  center?: ReactNode;
  compact?: boolean;
}) {
  const s = useSession();
  const count = s.personas.length;
  const visible = s.view === 'assembling' ? Math.max(0, s.seated) : count;
  const wave = currentWave(s);
  const shifts = currentShifts(s);
  const slot = s.slots[s.reveal];
  const speakerId = s.view === 'debate' && slot && slot.status !== 'failed' ? slot.speakerId : null;
  const targetId = s.view === 'debate' && slot && (slot.status === 'streaming' || slot.status === 'ready') ? slot.targetId : null;
  const introId = s.view === 'intros' ? (s.personas[s.introIndex]?.id ?? null) : null;
  const haloId = speakerId ?? introId;
  const checkinLive = ['asking', 'submitting', 'answered'].includes(s.checkinState);
  const asker = checkinLive ? (s.checkin?.asked_by ?? null) : null;
  const stances = wave?.stances ?? s.baseline?.stances;
  const shimmer = estimating(s);
  const optionIds = s.options.map((o) => o.id);
  const colors = s.options.map((_, i) => optionColor(i, s.options.length));

  const haloPos = haloId ? s.personas.findIndex((p) => p.id === haloId) : -1;
  const targetPos = targetId ? s.personas.findIndex((p) => p.id === targetId) : -1;
  const askerPos = asker ? s.personas.findIndex((p) => p.id === asker) : -1;
  const hasSpotlight = haloId !== null || asker !== null;

  const openTrace = (personaId: string) => () => {
    if (s.baseline || wave) useSession.getState().set({ traceFor: personaId });
  };

  return (
    <div
      className={twMerge(
        'relative mx-auto w-full select-none',
        compact ? 'aspect-[10/7] max-w-[700px]' : 'aspect-[10/7.4] max-w-[720px]',
      )}
    >
      {/* The oval walnut / linen table */}
      <div
        className={twMerge(
          'table-surface absolute left-1/2 top-[47%] h-[58%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] transition-all duration-500',
          hasSpotlight && 'table-surface-active',
        )}
      >
        {/* Subtle inner engraved ring */}
        <div
          className="pointer-events-none absolute inset-[14%] rounded-[50%] border border-dashed border-line-strong/45"
          aria-hidden
        />
      </div>

      {/* Speaking arcs strictly below the seats */}
      {haloPos >= 0 && targetPos >= 0 && <SpeakArc from={seatPos(haloPos, count)} to={seatPos(targetPos, count)} />}
      {askerPos >= 0 && <SpeakArc from={YOU} to={seatPos(askerPos, count)} />}

      {/* Seats */}
      {s.personas.slice(0, visible).map((persona, index) => {
        const shift = shifts.find((x) => x.personaId === persona.id) ?? null;
        const shiftColor = shift ? colors[s.options.findIndex((o) => o.id === shift.option.id)] ?? null : null;
        const isActive = haloId === persona.id || targetId === persona.id || asker === persona.id;
        return (
          <Seat
            key={persona.id}
            personaId={persona.id}
            index={index}
            count={count}
            halo={haloId === persona.id}
            targeted={targetId === persona.id || asker === persona.id}
            dimmed={hasSpotlight && !isActive && s.view !== 'assembling'}
            shift={shift}
            shiftColor={shiftColor}
            stance={stances?.[persona.id]}
            optionIds={optionIds}
            colors={colors}
            shimmer={shimmer}
            onClick={openTrace(persona.id)}
          />
        );
      })}

      {s.view !== 'assembling' && <YouSeat active={checkinLive} />}

      {/* Compact center emblem / status chip — dead-center inside the oval */}
      {center && (
        <div
          className="pointer-events-auto absolute left-1/2 top-[47%] flex w-[50%] min-w-[180px] max-w-[290px] -translate-x-1/2 -translate-y-1/2 items-center justify-center"
          style={{ zIndex: 8 }}
        >
          {center}
        </div>
      )}
    </div>
  );
}
