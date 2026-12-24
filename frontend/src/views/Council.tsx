/** The council, seated: review the framing, customize, begin. */
import { useState } from 'react';
import { Play, Users } from 'lucide-react';
import { startDebate } from '../lib/director';
import { optionColor } from '../lib/format';
import { useSession } from '../lib/store';
import { RoundTable } from '../components/RoundTable';
import { PersonaModal } from '../components/PersonaModal';
import { Button } from '../components/ui';

export function Council() {
  const s = useSession();
  const [customize, setCustomize] = useState(false);

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col items-center px-4 pb-10 pt-6">
      <RoundTable
        center={
          <div className="card animate-rise rounded-2xl p-4 text-center">
            <h2 className="font-display text-[16px] font-semibold leading-snug text-ink">{s.title || 'The question before the council'}</h2>
            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
              {s.options.map((option, i) => (
                <span
                  key={option.id}
                  className="rounded-full px-2.5 py-1 text-[11.5px] font-medium"
                  style={{ color: optionColor(i, s.options.length), background: `color-mix(in oklab, ${optionColor(i, s.options.length)} 12%, transparent)` }}
                >
                  {option.label}
                </span>
              ))}
            </div>
            <div className="mt-3 flex justify-center gap-2">
              <Button kind="line" onClick={() => setCustomize(true)}>
                <Users size={14} /> Customize
              </Button>
              <Button onClick={() => void startDebate()}>
                <Play size={14} /> Begin the debate
              </Button>
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-subtle">
              {s.personas.length} members · each holds a private condition for changing their mind
            </p>
          </div>
        }
      />
      <PersonaModal open={customize} onClose={() => setCustomize(false)} />
    </div>
  );
}
