import { useEffect, useState } from 'react';

export function useClock(deadlines) {
  const [now, setNow] = useState(Date.now);
  const nextClose = Math.min(...deadlines.filter(end => end > now));
  useEffect(() => {
    if (!Number.isFinite(nextClose)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, nextClose - Date.now()) + 10);
    return () => clearTimeout(timer);
  }, [nextClose]);
  return now;
}
