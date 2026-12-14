import { useEffect, useMemo, useState } from 'react';
import { localPlayerHistory } from './playerHistory';
import { useApp } from '../context/AppContext';

// The profile API covers all shared communities. While it loads, only use
// completed fixtures that the viewer already has in their active community.
export function usePlayerProfile(playerId, publicProfile = false, refreshKey) {
  const { currentUser, fixtures, getPlayer, getScore, loadPlayerProfile } = useApp();
  const [result, setResult] = useState(null);
  const local = useMemo(() => {
    if (publicProfile) return null;
    const player = currentUser?.id === playerId ? currentUser : getPlayer(playerId);
    if (!player) return null;
    return { player, ...localPlayerHistory(fixtures, playerId, getScore) };
  }, [currentUser, fixtures, getPlayer, getScore, playerId, publicProfile]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadPlayerProfile(playerId, { publicProfile, signal }).then(data => {
      if (!signal.aborted) setResult({ playerId, publicProfile, data });
    }).catch(error => {
      if (!signal.aborted) setResult({ playerId, publicProfile, error: error.message });
    });
    return () => controller.abort();
  }, [loadPlayerProfile, playerId, publicProfile, refreshKey]);

  const current = result && result.playerId === playerId && result.publicProfile === publicProfile ? result : null;
  return { data: current?.data ?? local, error: current?.error, localOnly: !current?.data };
}
