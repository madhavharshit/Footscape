import { useEffect, useState } from 'react';

export function useClock(deadlines) {
  const [now, setNow] = useState(Date.now);
  const nextClose = Math.min(...deadlines.filter(end => end > now));
  useEffect(() => {
    if (!Number.isFinite(nextClose)) return;
    // A fixture can be scheduled beyond the browser's maximum timeout.
    const delay = Math.min(2147483647, Math.max(0, nextClose - Date.now()) + 10);
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [nextClose, now]);
  return now;
}
