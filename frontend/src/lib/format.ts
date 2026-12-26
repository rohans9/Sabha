/** Small pure helpers: colours, stance maths, shift detection. */
import type { Option, Persona, Wave } from './types';

/** Accent colours for members (chart lines, shift pills, transcript stripes).
 * Uses adaptive CSS vars so lines pop with crisp contrast in both light and dark modes. */
const PERSONA_COLORS = [
  'var(--p0)',
  'var(--p1)',
  'var(--p2)',
  'var(--p3)',
  'var(--p4)',
  'var(--p5)',
  'var(--p6)',
];
const PERSONA_TINTS = [
  'var(--pt0)',
  'var(--pt1)',
  'var(--pt2)',
  'var(--pt3)',
  'var(--pt4)',
  'var(--pt5)',
  'var(--pt6)',
];

export const personaColor = (index: number): string => PERSONA_COLORS[index % PERSONA_COLORS.length];
export const personaTint = (index: number): string => PERSONA_TINTS[index % PERSONA_TINTS.length];

/** Stance colours are semantic: the bold option is sage, the hedge is ochre, the status quo is slate. */
export function optionColor(index: number, count: number): string {
  if (count === 2) return index === 0 ? 'var(--sage)' : 'var(--slate)';
  return ['var(--sage)', 'var(--ochre)', 'var(--slate)'][index] ?? 'var(--sage)';
}

export const pct = (value: number): number => Math.round((Number.isFinite(value) ? value : 0) * 100);

export function dominant(options: Option[], stance: Record<string, number> | undefined) {
  let best = options[0];
  let prob = 0;
  for (const option of options) {
    const value = stance?.[option.id] ?? 0;
    if (value > prob) {
      best = option;
      prob = value;
    }
  }
  return { option: best, prob };
}

export function averageStance(
  personas: Persona[],
  stances: Record<string, Record<string, number>> | undefined,
  options: Option[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const option of options) {
    const values = personas.map((p) => stances?.[p.id]?.[option.id] ?? 0);
    out[option.id] = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  }
  return out;
}

/** A member's stance in words, for labels. */
export function leaning(options: Option[], stance: Record<string, number> | undefined): string {
  const { option, prob } = dominant(options, stance);
  const strength = prob >= 0.7 ? 'strongly ' : prob >= 0.5 ? '' : 'slightly ';
  return `${strength}${option.short}`;
}

export const SHIFT_THRESHOLD = 0.05;

export interface Shift {
  personaId: string;
  option: Option;
  /** Signed change in probability for `option`. */
  delta: number;
  from: Record<string, number>;
  to: Record<string, number>;
}

/** Members whose estimate moved by at least SHIFT_THRESHOLD between two waves. */
export function shiftsBetween(previous: Wave | null | undefined, next: Wave | null | undefined, options: Option[]): Shift[] {
  if (!next) return [];
  const out: Shift[] = [];
  for (const [personaId, to] of Object.entries(next.stances)) {
    const from = previous?.stances?.[personaId];
    if (!from) continue;
    let best: Shift | null = null;
    for (const option of options) {
      const delta = (to[option.id] ?? 0) - (from[option.id] ?? 0);
      if (Math.abs(delta) >= SHIFT_THRESHOLD && (!best || Math.abs(delta) > Math.abs(best.delta))) {
        best = { personaId, option, delta, from, to };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

export const signed = (value: number): string => `${value > 0 ? '+' : '−'}${Math.abs(Math.round(value * 100))}`;

export function firstSentence(text: string, max = 150): string {
  const match = text.trim().match(/^.+?[.!?](\s|$)/);
  const sentence = (match ? match[0] : text).trim();
  return sentence.length > max ? sentence.slice(0, max - 1).trimEnd() + '…' : sentence;
}

/** How long a turn stays on screen in Auto-Play without audio. */
export function readingMs(text: string): number {
  return Math.min(14000, Math.max(5000, 2500 + text.length * 22));
}

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
