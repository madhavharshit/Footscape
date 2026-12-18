import { useState } from 'react';
import { useApp } from '../context/AppContext';

// Leave the previous community mounted until its replacement is ready.
export function useCommunitySwitch() {
  const { selectCommunity } = useApp();
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState('');

  async function switchCommunity(id) {
    setSwitchError('');
    setSwitching(true);
    const result = await selectCommunity(id);
    setSwitching(false);
    if (!result.ok) setSwitchError(result.message);
  }

  return { switching, switchCommunity, switchError };
}
