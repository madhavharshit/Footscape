import { useSearchParams } from 'react-router-dom';

export function useMatchView(defaultView = 'lineup') {
  const [params, setParams] = useSearchParams();
  const requested = params.get('view');
  const current = ['stats', 'lineup', 'events'].includes(requested) ? requested : defaultView;

  function select(view) {
    const next = new URLSearchParams(params);
    if (view === defaultView) next.delete('view');
    else next.set('view', view);
    // Back should leave the fixture, not replay every tab selection.
    setParams(next, { replace: true, preventScrollReset: true });
  }

  return [current, select];
}
