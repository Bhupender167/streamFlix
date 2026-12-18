/**
 * Single unified loading spinner used across the entire application.
 */
export default function Spinner({ className = '' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={`flex items-center justify-center ${className}`}
    >
      <div className="w-10 h-10 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
