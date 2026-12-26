/** Realistic overhead council roundtable: beveled wood surface, subtle chair backs, desk notepads & stance rings. */
import type { ReactNode } from 'react';
import { AvatarArt } from './avatars';
import { optionColor, personaTint, signed, type Shift } from '../lib/format';
import { currentShifts, currentWave, estimating } from '../lib/selectors';
import { useSession } from '../lib/store';
import { twMerge } from './tw';

const RX = 42;
const RY = 36;

/** Seat `i` of `n`, spread left → top → right around the oval perimeter. */
function seatPos(i: number, n: number): { x: number; y: number; angleDeg: number } {
  const angle = n === 1 ? 90 : 168 - (156 * i) / (n - 1);
  const rad = (angle * Math.PI) / 180;
  return { x: 50 + RX * Math.cos(rad), y: 50 - RY * Math.sin(rad), angleDeg: angle };
}

/** Position of each member's subtle desk notepad / stance token on the inner table rim. */
function padPos(i: number, n: number): { x: number; y: number; rot: number } {
  const angle = n === 1 ? 90 : 168 - (156 * i) / (n - 1);
  const rad = (angle * Math.PI) / 180;
  return { x: 50 + 30 * Math.cos(rad), y: 50 - 21 * Math.sin(rad), rot: 90 - angle };
}

const YOU = { x: 50, y: 92 };

const R = 17.5;
const CIRC = 2 * Math.PI * R;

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
  const pad = padPos(index, count);
  const chairRot = 90 - pos.angleDeg;

  // Determine leading stance dot color for the desk token
  const leadIdx = stance
    ? optionIds.reduce((best, id, i) => ((stance[id] ?? 0) > (stance[optionIds[best]] ?? 0) ? i : best), 0)
    : -1;

  return (
    <>
      {/* Subtle desk notepad + stance token sitting on the wood tabletop in front of the seat */}
      <div
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-opacity duration-300"
        style={{
          left: `${pad.x}%`,
          top: `${pad.y}%`,
          opacity: dimmed ? 0.45 : 0.9,
          zIndex: 4,
          transform: `translate(-50%, -50%) rotate(${chairRot}deg)`,
        }}
        aria-hidden
      >
        <div className="flex items-center gap-1 rounded-[3px] border border-white/15 bg-[#f7f2ea]/88 px-1.5 py-0.5 shadow-xs dark:bg-[#ece4d8]/82">
          <span className="h-[2px] w-4 rounded-full bg-black/20" />
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: leadIdx >= 0 ? colors[leadIdx] : 'rgba(0,0,0,0.2)' }}
          />
        </div>
      </div>

      {/* The seated member + sculpted wooden chair back */}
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
          {/* Curved architectural chair backrest peeking behind seat */}
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 h-[78px] w-[72px] -translate-x-1/2 -translate-y-1/2 rounded-t-[36px] rounded-b-[14px] border-t-[5px] border-x-[2px] border-b-0 border-line-strong/80 bg-transparent opacity-65 dark:border-[#6e5546]/80"
            style={{ transform: `translate(-50%, -56%) rotate(${chairRot}deg)` }}
            aria-hidden
          />

          {halo && (
            <>
              <span className="animate-halo absolute -inset-2 rounded-full bg-vermilion/30" aria-hidden />
              <span className="pointer-events-none absolute -inset-[7px] rounded-full ring-2 ring-vermilion/60" aria-hidden />
            </>
          )}

          <button
            onClick={onClick}
            title={persona ? `${persona.name} — ${persona.role} (click for trace)` : ''}
            className={twMerge(
              'relative h-14 w-14 rounded-full shadow-[0_8px_18px_-6px_rgba(0,0,0,0.45)] transition-transform duration-200 sm:h-[62px] sm:w-[62px]',
              onClick && 'cursor-pointer hover:scale-[1.06]',
            )}
          >
            <AvatarArt avatarId={avatarId ?? 'a01'} background={personaTint(index)} className="h-full w-full" />
            {targeted && (
              <span className="pointer-events-none absolute -inset-[7px] rounded-full border-2 border-dashed border-vermilion/80" aria-hidden />
            )}
            <StanceRing stance={stance} optionIds={optionIds} colors={colors} shimmer={shimmer} />
          </button>

          <div className="mt-1.5 flex flex-col items-center">
            <div
              className={twMerge(
                'max-w-[96px] truncate rounded-full px-2.5 py-0.5 text-center text-[11px] font-semibold transition-colors',
                halo
                  ? 'bg-vermilion text-white shadow-sm'
                  : 'border border-line-strong bg-raised/92 text-ink shadow-xs',
              )}
            >
              {persona?.name}
            </div>
            {shift && shiftColor && (
              <div
                key={`${shift.option.id}:${shift.delta.toFixed(3)}`}
                className="animate-pop-pill animate-flash font-mono-num mt-1 rounded-full border border-line-strong bg-raised px-2 py-px text-[10.5px] font-bold shadow-sm"
                style={{ color: shiftColor }}
              >
                {signed(shift.delta)}%
              </div>
            )}
          </div>
        </div>
      </div>
    </>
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
            'flex h-12 w-12 items-center justify-center rounded-full border-2 text-[11px] font-semibold tracking-wide shadow-sm transition-all duration-300',
            active
              ? 'scale-105 border-vermilion bg-vermilion text-white shadow-[var(--shadow-btn)]'
              : 'border-dashed border-line-strong bg-raised/85 text-subtle',
          )}
        >
          You
        </div>
      </div>
    </div>
  );
}

function SpeakArc({ from, to }: { from: { x: number; y: number }; to: { x: number; y: number } }) {
  const cx = (from.x + to.x) / 2 + (50 - (from.x + to.x) / 2) * 0.25;
  const cy = (from.y + to.y) / 2 + (50 - (from.y + to.y) / 2) * 0.25;
  const d = `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      style={{ zIndex: 6 }}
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
        opacity="0.9"
      />
      <circle r="3.6" fill="var(--vermilion)" opacity="0.25">
        <animateMotion dur="1.25s" repeatCount="indefinite" path={d} />
      </circle>
      <circle r="2.1" fill="var(--vermilion)">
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
        compact ? 'aspect-[10/6.5] max-w-[680px]' : 'aspect-[10/7] max-w-[720px]',
      )}
    >
      {/* Ambient floor shadow pool beneath the conference table */}
      <div
        className="pointer-events-none absolute left-1/2 top-[53%] h-[62%] w-[82%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-black/15 blur-2xl dark:bg-black/45"
        aria-hidden
      />

      {/* Sculpted oval walnut / stone conference table */}
      <div
        className={twMerge(
          'table-surface absolute left-1/2 top-[50%] h-[58%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] transition-all duration-500',
          hasSpotlight && 'table-surface-active',
        )}
      >
        {/* Subtle inlaid brass/hairline oval */}
        <div
          className="pointer-events-none absolute inset-[12%] rounded-[50%] border border-black/10 dark:border-[#e6c39c]/15"
          aria-hidden
        />
        {/* Warm recessed centerpiece tray */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-[38%] w-[44%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(255,190,140,0.16),transparent_72%)]"
          aria-hidden
        />
      </div>

      {/* Speaking arcs */}
      {haloPos >= 0 && targetPos >= 0 && <SpeakArc from={seatPos(haloPos, count)} to={seatPos(targetPos, count)} />}
      {askerPos >= 0 && <SpeakArc from={YOU} to={seatPos(askerPos, count)} />}

      {/* Seats & desk notepads */}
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

      {/* Dead-center status chip */}
      {center && (
        <div
          className="pointer-events-auto absolute left-1/2 top-[50%] flex w-[50%] min-w-[180px] max-w-[290px] -translate-x-1/2 -translate-y-1/2 items-center justify-center"
          style={{ zIndex: 8 }}
        >
          {center}
        </div>
      )}
    </div>
  );
}
