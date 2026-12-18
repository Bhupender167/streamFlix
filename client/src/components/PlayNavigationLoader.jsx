import { useInfoModal } from '../context/InfoModalContext';
import Spinner from './Spinner';

/**
 * Transition spinner shown from clicking Play in the Info Panel until WatchPage mounts.
 */
export default function PlayNavigationLoader() {
  const { playTransition } = useInfoModal();

  if (!playTransition) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className="fixed inset-0 z-[9995] bg-[#070a12] flex items-center justify-center"
    >
      <Spinner />
    </div>
  );
}
