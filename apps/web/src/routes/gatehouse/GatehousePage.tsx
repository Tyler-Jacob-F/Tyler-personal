import { Link, useLocation, useNavigate } from 'react-router';
import { Gatehouse } from '@/components/Gatehouse';
import { KeepMark } from '@/components/icons';
import { CHROME } from '@/lib/gatehouse-world';

/**
 * The gatehouse on its own page, open to anyone in any ring: the same game the loading
 * screen shows, with time to play it. `leave` goes back to wherever the visitor came from.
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
        <h1 className="eyebrow">{CHROME.heading}</h1>
      </header>
      <Gatehouse className="mt-5 flex-1" onLeave={leave} />
    </main>
  );
}
