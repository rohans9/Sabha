/** Assembly: the model reads the dilemma, frames options, and the seats fill one by one. */
import { skipAssembly } from '../lib/director';
import { useSession } from '../lib/store';
import { RoundTable } from '../components/RoundTable';
import { Button, Spinner } from '../components/ui';

export function Assembly() {
  const status = useSession((s) => s.assemblyStatus);

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col items-center px-4 pb-10 pt-6">
      <RoundTable
        center={
          <div className="card animate-rise rounded-2xl p-4 text-center">
            <Spinner className="mx-auto text-vermilion" />
            <p className="mt-2.5 text-[13px] leading-relaxed text-ink">{status}</p>
          </div>
        }
      />
      <Button kind="line" onClick={() => skipAssembly()} className="mt-4">
        Skip ahead
      </Button>
    </div>
  );
}
