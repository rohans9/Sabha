/** Customize the council: edit anyone, remove down to three, add up to seven, with live suggestions. */
import { useEffect, useState } from 'react';
import { Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { addPersona, removePersona, suggestDrafts, updatePersona } from '../lib/director';
import { dominant, personaTint, pct } from '../lib/format';
import { currentWave } from '../lib/selectors';
import { useSession } from '../lib/store';
import type { PersonaDraft } from '../lib/types';
import { AvatarArt } from './avatars';
import { Button, Spinner, TextInput, TextArea } from './ui';
import { twMerge } from './tw';

const ARCHETYPES: { id: string; label: string }[] = [
  { id: 'warm_guide', label: 'Warm guide' },
  { id: 'clear_professional', label: 'Clear professional' },
  { id: 'energetic', label: 'Energetic' },
  { id: 'calm_narrator', label: 'Calm narrator' },
  { id: 'assertive', label: 'Assertive' },
];

const emptyDraft: PersonaDraft = {
  name: '',
  role: '',
  priority: '',
  change_condition: '',
  intro: '',
  voice_archetype: 'clear_professional',
};

function DraftForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: PersonaDraft;
  submitLabel: string;
  onSubmit: (draft: PersonaDraft) => Promise<boolean>;
  onCancel: () => void;
}) {
  const options = useSession((s) => s.options);
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const patch = (part: Partial<PersonaDraft>) => setDraft((d) => ({ ...d, ...part }));

  const save = async () => {
    if (!draft.name.trim() || !draft.role.trim() || !draft.priority.trim() || !draft.change_condition.trim()) {
      useSession.getState().set({ error: 'Every member needs a name, a role, what they care about, and what would change their mind.' });
      return;
    }
    setBusy(true);
    const ok = await onSubmit(draft);
    setBusy(false);
    if (ok) onCancel();
  };

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2.5">
        <TextInput value={draft.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Name" />
        <select
          value={draft.voice_archetype}
          onChange={(e) => patch({ voice_archetype: e.target.value })}
          className="h-10 rounded-xl border border-line bg-raised px-2.5 text-[13px] text-ink outline-none focus:border-vermilion/60"
        >
          {ARCHETYPES.map((a) => (
            <option key={a.id} value={a.id}>{a.label}</option>
          ))}
        </select>
      </div>
      <TextInput value={draft.role} onChange={(e) => patch({ role: e.target.value })} placeholder="Role — who are they in this story?" />
      <TextArea rows={2} value={draft.priority} onChange={(e) => patch({ priority: e.target.value })} placeholder="What they care about most in this decision" />
      <TextArea rows={2} value={draft.change_condition} onChange={(e) => patch({ change_condition: e.target.value })} placeholder="What would change their mind (kept private as their test)" />
      {options.length > 0 && (
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span className="text-subtle">Leans toward</span>
          <div className="flex gap-1">
            {options.map((option, i) => (
              <button
                key={option.id}
                onClick={() => patch({ lean: 'ABC'[i] })}
                className={twMerge(
                  'rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors',
                  draft.lean === 'ABC'[i] ? 'border-vermilion bg-vermilion-soft text-vermilion-deep' : 'border-line text-muted hover:text-ink',
                )}
              >
                {option.short}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <Button kind="ghost" onClick={onCancel}>Cancel</Button>
        <Button onClick={save} disabled={busy}>
          {busy ? <Spinner /> : null}
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

export function PersonaModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSession();
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [suggestions, setSuggestions] = useState<PersonaDraft[]>([]);
  const [seed, setSeed] = useState<PersonaDraft | null>(null);
  const [suggestBusy, setSuggestBusy] = useState(false);
  const wave = currentWave(s);

  useEffect(() => {
    if (!open) {
      setEditing(null);
      setAdding(false);
      setSuggestions([]);
    }
  }, [open]);

  if (!open) return null;

  const loadSuggestions = async () => {
    setSuggestBusy(true);
    try {
      setSuggestions(await suggestDrafts());
    } catch (err) {
      useSession.getState().set({ error: err instanceof Error ? err.message : 'No suggestions right now.' });
    } finally {
      setSuggestBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div className="card-float animate-rise relative flex max-h-[88vh] w-[min(620px,94vw)] flex-col overflow-hidden rounded-3xl">
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h2 className="font-display text-[18px] font-semibold text-ink">The council, as you want it</h2>
            <p className="text-[12px] text-muted">3 members minimum, 7 at most. Each keeps a private condition for changing their mind.</p>
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 text-subtle hover:bg-sunken hover:text-ink" aria-label="Close">
            <X size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-4">
          {s.personas.map((persona, index) => {
            const mine = wave?.stances?.[persona.id];
            const lead = dominant(s.options, mine);
            return (
              <div key={persona.id} className="rounded-xl border border-line bg-raised p-3">
                {editing === persona.id ? (
                  <DraftForm
                    initial={{ name: persona.name, role: persona.role, priority: persona.priority, change_condition: persona.change_condition, intro: persona.intro, voice_archetype: persona.voice.archetype }}
                    submitLabel="Save member"
                    onCancel={() => setEditing(null)}
                    onSubmit={async (draft) => {
                      updatePersona(persona.id, {
                        name: draft.name.trim() || persona.name,
                        role: draft.role.trim() || persona.role,
                        priority: draft.priority.trim() || persona.priority,
                        change_condition: draft.change_condition.trim() || persona.change_condition,
                      });
                      return true;
                    }}
                  />
                ) : (
                  <div className="flex items-start gap-3">
                    <AvatarArt avatarId={s.avatarIds[persona.id] ?? 'a01'} background={personaTint(index)} className="h-10 w-10 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[14px] font-semibold text-ink">{persona.name}</span>
                        <span className="truncate text-[12px] text-muted">{persona.role}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-muted">{persona.priority}</p>
                      <p className="mt-0.5 line-clamp-1 text-[11.5px] text-subtle" title="Private condition for changing their mind">
                        changes if: {persona.change_condition}
                      </p>
                      {mine && (
                        <p className="mt-1 text-[11px] text-subtle">
                          now {pct(lead.prob)}% toward <span className="font-medium text-ink">{lead.option.short}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button onClick={() => setEditing(persona.id)} className="rounded-full p-1.5 text-subtle hover:bg-sunken hover:text-ink" title="Edit">
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => removePersona(persona.id)}
                        disabled={s.personas.length <= 3}
                        className="rounded-full p-1.5 text-subtle hover:bg-vermilion-soft hover:text-vermilion-deep disabled:opacity-30"
                        title={s.personas.length <= 3 ? 'A council needs at least three' : 'Remove from the table'}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {adding ? (
            <div className="rounded-xl border border-vermilion/40 bg-vermilion-soft/30 p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-ink">Seat a new member</h3>
                <button
                  onClick={loadSuggestions}
                  disabled={suggestBusy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-2.5 py-1 text-[12px] font-medium text-muted hover:text-ink"
                >
                  {suggestBusy ? <Spinner /> : <Sparkles size={13} className="text-ochre" />}
                  Suggest
                </button>
              </div>
              {suggestions.length > 0 && (
                <div className="mb-2.5 space-y-1.5">
                  {suggestions.map((draft, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        setSeed(draft);
                        setSuggestions([]);
                      }}
                      className="w-full rounded-lg border border-line bg-raised px-2.5 py-1.5 text-left text-[12px] text-ink hover:border-vermilion/50"
                      title="Tap to fill the form with this suggestion"
                    >
                      <span className="font-semibold">{draft.name}</span> · {draft.role}
                      <span className="block text-[11px] text-subtle">cares about: {draft.priority}</span>
                    </button>
                  ))}
                </div>
              )}
              <DraftForm
                key={seed ? `${seed.name}:${seed.role}` : 'blank'}
                initial={seed ?? emptyDraft}
                submitLabel="Seat them"
                onCancel={() => setAdding(false)}
                onSubmit={addPersona}
              />
            </div>
          ) : (
            s.personas.length < 7 && (
              <button
                onClick={() => setAdding(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong py-3 text-[13px] font-medium text-muted transition-colors hover:border-vermilion/60 hover:text-ink"
              >
                <Plus size={15} /> Add a member
              </button>
            )
          )}
        </div>

        <footer className="border-t border-line px-5 py-3 text-[11.5px] text-subtle">
          Editing keeps their voice and history; new members get a fresh voice nobody at the table is using.
        </footer>
      </div>
    </div>
  );
}
