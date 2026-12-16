import { Link, useLocation, useNavigate } from 'react-router';
import { Gatehouse } from '@/components/Gatehouse';
import { KeepMark } from '@/components/icons';

/**
 * The gatehouse on its own page, open to anyone: the same room the loading screen shows,
 * with the gate up and time to look around. `knock` sends a real request and traces it.
 * `leave` goes back to wherever the visitor came from.
 */
export function GatehousePage() {
  const navigate = useNavigate();
  const location = useLocation();
  // The first entry in this tab's history has nowhere to go back to.
  const leave = () => void (location.key === 'default' ? navigate('/') : navigate(-1));
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2 text-text-strong">
          <KeepMark size={20} />
          <span className="font-serif text-xl font-medium">The Keep</span>
        </Link>
        <h1 className="eyebrow">The gatehouse</h1>
      </header>
      <Gatehouse className="mt-5 flex-1" onLeave={leave} />
    </main>
  );
}
