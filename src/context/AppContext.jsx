/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { apiRequest, clearAuthToken, getAuthToken, setAuthToken } from '../services/api';
import { canManageFixtures } from '../../backend/utils/communityRoles.mjs';

const AppContext = createContext(null);
const ACTIVE_COMMUNITY_KEY = 'footscape.activeCommunityId';
const THEME_KEY = 'footscape.theme';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:8000';

const newestNotificationFirst = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
  (a.id === b.id ? 0 : a.id > b.id ? -1 : 1);

export const canHostFixture = user => canManageFixtures(user?.communityRole);

export function AppProvider({ children }) {
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [communities, setCommunities] = useState([]);
  const [community, setCommunity] = useState(null);
  const [players, setPlayers] = useState([]);
  const venue = useRef({});
  const watchVenue = useCallback((id, refresh) => {
    venue.current.id = id;
    venue.current.refresh = refresh;
    venue.current.socket?.emit('venue:watch', id);
    return () => {
      venue.current.socket?.emit('venue:watch', null);
      venue.current.id = null;
      venue.current.refresh = null;
    };
  }, []);
  const [fixtures, setFixtures] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const removeFixture = useCallback(({ id }) => {
    setFixtures(current => current.filter(f => f.id !== id));
    setNotifications(current => current.filter(n => n.fixtureId !== id));
  }, []);
  const notificationCutoff = useRef(null);
  const notificationLoad = useRef(null);
  const deletedCommunities = useRef(new Set());
  const [adminRevision, setAdminRevision] = useState(0);
  const [authLoading, setAuthLoading] = useState(Boolean(getAuthToken()));
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (background) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const applyFixture = useCallback((fixture) => {
    if (fixture.communityId && fixture.communityId !== localStorage.getItem(ACTIVE_COMMUNITY_KEY)) return;
    setFixtures(current => {
      const previous = current.find(item => item.id === fixture.id);
      if (!previous) return [fixture, ...current];
      const order = new Date(fixture.updatedAt) - new Date(previous.updatedAt);
      // A newer public tally can arrive before the private response to our vote.
      const stale = order < 0 || (order === 0 && fixture.revision < previous.revision);
      const personal = Object.hasOwn(fixture, 'myVote') && fixture.revision >= (previous.voteRevision ?? 0);
      if (stale && !personal) return current;
      const latest = stale ? previous : fixture;
      const vote = personal ? fixture.myVote : previous.myVote;
      const side = ["A","B"].find(key => latest.teams[key].includes(authenticatedUser?.id));
      const mvpVote = personal ? fixture.myMvpVote : previous.myMvpVote;
      const onTeam = id => latest.teams.A.includes(id) || latest.teams.B.includes(id);
      const next = {
        ...latest,
        myVote: vote && onTeam(vote) ? vote : null,
        myMvpVote: side && latest.teams[side].includes(mvpVote) ? mvpVote : null,
        voteRevision: personal ? fixture.revision : previous.voteRevision,
      };
      return current.map(item => item.id === fixture.id ? next : item);
    });
  }, [authenticatedUser?.id]);

  const visibleNotification = useCallback((item) => !deletedCommunities.current.has(item.communityId) &&
    (!notificationCutoff.current || newestNotificationFirst(item, notificationCutoff.current) <= 0), []);

  const applyNotification = useCallback((notification) => {
    if (!visibleNotification(notification)) return;
    notificationLoad.current?.set(notification.id, notification);
    setNotifications(current => {
      const existing = current.find(item => item.id === notification.id);
      return [{ ...notification, read: notification.read || Boolean(existing?.read) },
        ...current.filter(item => item.id !== notification.id)].sort(newestNotificationFirst).slice(0, 40);
    });
  }, [visibleNotification]);

  const applyNotificationClear = useCallback(({ keepFrom }) => {
    if (!keepFrom || (notificationCutoff.current && newestNotificationFirst(keepFrom, notificationCutoff.current) > 0)) return;
    notificationCutoff.current = keepFrom;
    setNotifications(current => current.filter(visibleNotification));
  }, [visibleNotification]);

  const loadNotifications = useCallback(async () => {
    const token = getAuthToken();
    const arrivals = new Map();
    notificationLoad.current = arrivals;
    try {
      const { notifications: nextNotifications } = await apiRequest('/notifications');
      if (!token || getAuthToken() !== token || notificationLoad.current !== arrivals) return;
      setNotifications(current => {
        const readIds = new Set(current.filter(item => item.read).map(item => item.id));
        const stored = new Map(nextNotifications.map(item => [item.id, item]));
        for (const [id, item] of arrivals) stored.set(id, item);
        return [...stored.values()].filter(visibleNotification).sort(newestNotificationFirst).slice(0, 40)
          .map(item => readIds.has(item.id) ? { ...item, read: true } : item);
      });
    } finally {
      if (notificationLoad.current === arrivals) notificationLoad.current = null;
    }
  }, [visibleNotification]);

  const loadCommunity = useCallback(async (communityId) => {
    const [communityData, fixtureData] = await Promise.all([apiRequest(`/communities/${communityId}`), apiRequest(`/fixtures/community/${communityId}`)]);
    if (deletedCommunities.current.has(communityId)) return;
    setCommunity(communityData.community);
    setPlayers(communityData.members);
    setFixtures(fixtureData.fixtures);
    localStorage.setItem(ACTIVE_COMMUNITY_KEY, communityId);
  }, []);

  const loadCommunities = useCallback(async () => {
    const { communities: results } = await apiRequest('/communities');
    const nextCommunities = results.filter(item => !deletedCommunities.current.has(item.id));
    setCommunities(nextCommunities);
    if (!nextCommunities.length) { setCommunity(null); setPlayers([]); setFixtures([]); return; }
    const target = nextCommunities.find((item) => item.id === localStorage.getItem(ACTIVE_COMMUNITY_KEY)) || nextCommunities[0];
    await loadCommunity(target.id);
  }, [loadCommunity]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    const controller = new AbortController();
    const { signal } = controller;
    apiRequest('/auth/me', { signal }).then(({ user }) => {
      if (signal.aborted || token !== getAuthToken()) return;
      setAuthenticatedUser(user);
      return Promise.allSettled([loadCommunities(), loadNotifications()]);
    }).catch(error => {
      if (!signal.aborted && token === getAuthToken() && error.status === 401) clearAuthToken();
    }).finally(() => { if (!signal.aborted) setAuthLoading(false); });
    return () => controller.abort();
  }, [loadCommunities, loadNotifications]);

  const logout = useCallback(() => {
    clearAuthToken(); localStorage.removeItem(ACTIVE_COMMUNITY_KEY);
    notificationCutoff.current = null;
    notificationLoad.current = null;
    setAuthenticatedUser(null); setNeedsOnboarding(false); setCommunities([]); setCommunity(null); setPlayers([]); setFixtures([]); setNotifications([]);
  }, []);

  useEffect(() => {
    if (!authenticatedUser) return undefined;
    const token = getAuthToken();
    const socket = io(SOCKET_URL, { auth: { token } });
    const subscription = venue.current;
    subscription.socket = socket;
    socket.on('venue:changed', id => {
      if (id === subscription.id) subscription.refresh?.();
    });
    const communityId = community?.id;
    const refreshMembers = () => {
      if (!communityId) return;
      apiRequest(`/communities/${communityId}`)
        .then(data => {
          if (socket.connected && localStorage.getItem(ACTIVE_COMMUNITY_KEY) === communityId) {
            setPlayers(data.members);
            setCommunity(data.community);
          }
        })
        .catch(() => {});
    };
    let reconnectTimer;
    socket.on('connect_error', error => {
      if (error.message === 'Authentication required' && getAuthToken() === token) logout();
      if (error.message === 'Session verification unavailable') {
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          if (!socket.connected && getAuthToken() === token) socket.connect();
        }, 10000);
      }
    });
    socket.on('connect', () => {
      if (subscription.id) {
        socket.emit('venue:watch', subscription.id);
        subscription.refresh?.();
      }
      loadNotifications().catch(() => {});
      setAdminRevision(value => value + 1);
      apiRequest('/auth/me').then(({ user }) => {
        if (socket.connected && getAuthToken() === token && user.globalRole !== authenticatedUser.globalRole) {
          setAuthenticatedUser(user);
        }
      }).catch(() => {});
      if (!communityId) {
        loadCommunities().catch(() => {});
        return;
      }
      socket.emit('community:join', communityId, joined => {
        if (!joined) {
          loadCommunities().catch(() => {});
          return;
        }
        refreshMembers();
        apiRequest(`/fixtures/community/${communityId}`)
          .then(data => { if (socket.connected) data.fixtures.forEach(applyFixture); })
          .catch(() => {});
      });
    });
    socket.on('account:communities-updated', ({ id, removed, deleted }) => {
      if (deleted) {
        deletedCommunities.current.add(id);
        setCommunities(current => current.filter(item => item.id !== id));
        setNotifications(current => current.filter(item => item.communityId !== id));
      }
      if (removed && id === localStorage.getItem(ACTIVE_COMMUNITY_KEY)) {
        localStorage.removeItem(ACTIVE_COMMUNITY_KEY);
        setCommunity(null);
        setPlayers([]);
        setFixtures([]);
      }
      loadCommunities().catch(() => {});
    });
    socket.on('community:details-updated', ({ id, name }) => {
      setCommunity(current => current?.id === id ? { ...current, name } : current);
      setCommunities(current => current.map(item => item.id === id ? { ...item, name } : item));
    });
    socket.on('account:role-updated', globalRole => {
      setAuthenticatedUser(current => current && ({ ...current, globalRole }));
    });
    socket.on('account:deleted', logout);
    socket.on('community:members-updated', refreshMembers);
    socket.on('fixture:updated', applyFixture);
    socket.on('fixture:deleted', removeFixture);
    socket.on('notification:new', applyNotification);
    socket.on('notification:read', applyNotification);
    socket.on('notifications:read-all', () => loadNotifications().catch(() => {}));
    socket.on('notifications:cleared', applyNotificationClear);
    socket.on('admin:changed', () => setAdminRevision(value => value + 1));
    return () => { clearTimeout(reconnectTimer); subscription.socket = null; socket.disconnect(); };
  }, [applyFixture, applyNotification, applyNotificationClear, authenticatedUser, community?.id, loadCommunities, loadNotifications, logout, removeFixture]);

  const setSignedInUser = useCallback(async ({ user, token, isNewUser }) => {
    setAuthToken(token);
    await Promise.allSettled([loadCommunities(), loadNotifications()]);
    setNeedsOnboarding(Boolean(isNewUser));
    setAuthenticatedUser(user);
  }, [loadCommunities, loadNotifications]);

  const requestSignupOtp = useCallback(async (data) => {
    try { return { ok: true, ...(await apiRequest('/auth/signup/request', { method: 'POST', body: JSON.stringify(data) })) }; }
    catch (error) { return { ok: false, message: error.message, field: error.field }; }
  }, []);
  const login = useCallback(async (data) => {
    try {
      const result = await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(data) });
      await setSignedInUser(result);
      return { ok: true, isNewUser: false };
    } catch (error) { return { ok: false, message: error.message, field: error.field }; }
  }, [setSignedInUser]);
  const verifyOtp = useCallback(async (verificationId, code) => {
    try {
      const result = await apiRequest('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ verificationId, code }) });
      await setSignedInUser(result);
      return { ok: true, isNewUser: result.isNewUser };
    } catch (error) { return { ok: false, message: error.message, field: error.field }; }
  }, [setSignedInUser]);
  const signInWithGoogle = useCallback(async (credential, nonce) => {
    try {
      const result = await apiRequest('/auth/google', { method: 'POST', body: JSON.stringify({ credential, nonce }) });
      await setSignedInUser(result);
      return { ok: true };
    } catch (error) { return { ok: false, message: error.status ? error.message : "Couldn’t reach Footscape. Try again.", status: error.status }; }
  }, [setSignedInUser]);
  const toggleTheme = useCallback(() => setTheme((current) => current === 'dark' ? 'light' : 'dark'), []);
  const createCommunity = useCallback(async (name) => {
    try {
      const { community: created } = await apiRequest('/communities', { method: 'POST', body: JSON.stringify({ name }) });
      await loadCommunities(); await loadCommunity(created.id);
      return { ok: true, community: created };
    } catch (error) { return { ok: false, message: error.message }; }
  }, [loadCommunities, loadCommunity]);
  const joinCommunity = useCallback(async (inviteCode, communityId) => {
    try {
      const { community: joined } = await apiRequest('/communities/join', { method: 'POST', body: JSON.stringify({ inviteCode, communityId }) });
      await loadCommunities(); await loadCommunity(joined.id);
      return { ok: true, community: joined };
    } catch (error) { return { ok: false, message: error.message }; }
  }, [loadCommunities, loadCommunity]);
  const addCommunityGuest = useCallback(async (communityId, name) => {
    const token = getAuthToken();
    const { guest } = await apiRequest(`/communities/${communityId}/guests`, {
      method: 'POST', body: JSON.stringify({ name }),
    });
    if (token === getAuthToken() && localStorage.getItem(ACTIVE_COMMUNITY_KEY) === communityId) {
      setPlayers(current => current.some(p => p.id === guest.id) ? current : [...current, guest]);
    }
    return guest;
  }, []);
  const manageMember = useCallback(async (communityId, playerId, action, value) => {
    const token = getAuthToken();
    const remove = action === 'remove';
    const path = `/communities/${communityId}/members/${playerId}`;
    const result = remove
      ? await apiRequest(path, { method: 'DELETE' })
      : await apiRequest(path + '/' + action, { method: 'PATCH', body: JSON.stringify({ [action]: value }) });
    if (token === getAuthToken() && localStorage.getItem(ACTIVE_COMMUNITY_KEY) === communityId) {
      setPlayers(current => remove ? current.filter(player => player.id !== playerId)
        : current.map(player => player.id === playerId ? { ...player, ...result } : player));
    }
  }, []);
  const renameCommunity = useCallback(async (id, name) => {
    const result = await apiRequest(`/communities/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) });
    setCommunity(current => current?.id === id ? { ...current, name: result.name } : current);
    setCommunities(current => current.map(item => item.id === id ? { ...item, name: result.name } : item));
  }, []);
  const confirmPasswordChange = useCallback(async (verificationId, code) => {
    const previous = getAuthToken();
    const { token } = await apiRequest('/auth/password/change/confirm', {
      method: 'POST', body: JSON.stringify({ verificationId, code }),
    });
    if (previous !== getAuthToken()) throw new Error('Your session changed. Please sign in again.');
    setAuthToken(token);
    // Password rotation disconnects all sockets. Reconnect this session with the new token.
    setAuthenticatedUser(user => user && ({ ...user }));
  }, []);
  const updateName = useCallback(async name => {
    const result = await apiRequest('/users/me/name', { method: 'PATCH', body: JSON.stringify({ name }) });
    setAuthenticatedUser(user => user && ({ ...user, ...result }));
    setPlayers(rows => rows.map(p => p.id === authenticatedUser.id ? { ...p, ...result } : p));
    return result.name;
  }, [authenticatedUser]);
  const selectCommunity = useCallback(async (communityId) => {
    try { await loadCommunity(communityId); return { ok: true }; }
    catch (error) { return { ok: false, message: error.message }; }
  }, [loadCommunity]);

  const currentUser = useMemo(() => authenticatedUser && ({ ...authenticatedUser, communityRole: community?.role, isAdmin: community?.isAdmin || false }), [authenticatedUser, community]);
  const getStatus = useCallback((fixture) => {
    if (['completed', 'abandoned', 'cancelled'].includes(fixture.status)) return 'past';
    return fixture.startedAt ? 'live' : 'upcoming';
  }, []);
  const getElapsed = useCallback((fixture) => {
    if (!fixture.startedAt) return 0;
    const timer = fixture.timer || {};
    const end = timer.paused && timer.pausedAt ? new Date(timer.pausedAt).getTime() : Date.now();
    return Math.max(0, Math.floor((end - new Date(fixture.startedAt).getTime()) / 1000) - (timer.pausedDurationSeconds || 0));
  }, []);
  const getScore = useCallback((fixture) => fixture.result
    ? { a: fixture.result.scoreA, b: fixture.result.scoreB }
    : fixture.score ?? {
      a: fixture.teams.A.reduce((score, id) => score + (fixture.stats[id]?.goals || 0), 0),
      b: fixture.teams.B.reduce((score, id) => score + (fixture.stats[id]?.goals || 0), 0),
    }, []);
  const getPlayer = useCallback((id) => players.find((player) => player.id === id), [players]);
  const getFixture = useCallback((id) => fixtures.find((fixture) => fixture.id === id), [fixtures]);

  const createFixture = useCallback(async (data) => {
    const { fixture } = await apiRequest(`/fixtures/community/${community.id}`, { method: 'POST', body: JSON.stringify(data) });
    applyFixture(fixture);
    return fixture.id;
  }, [applyFixture, community]);
  const changeFixture = useCallback(async (fixtureId, action, data) => {
    const path = `/fixtures/${fixtureId}${action ? `/${action}` : ''}`;
    const { fixture } = await apiRequest(path, { method: 'PATCH', body: JSON.stringify(data) });
    applyFixture(fixture);
    return fixture;
  }, [applyFixture]);
  const setFixtureRsvp = useCallback(async (fixtureId, response, slot) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/rsvp`, { method: 'PATCH', body: JSON.stringify({ response, slot }) });
    applyFixture(fixture);
  }, [applyFixture]);
  const setFixtureCapacity = useCallback(async (fixtureId, capacity) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/capacity`, { method: 'PATCH', body: JSON.stringify({ capacity }) });
    applyFixture(fixture);
  }, [applyFixture]);
  const assignTeam = useCallback(async (fixtureId, playerId, team, expectedTeam, correctionRevision) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/teams`, { method: 'PATCH', body: JSON.stringify({ playerId, team, expectedTeam, correctionRevision }) }); applyFixture(fixture);
  }, [applyFixture]);
  const updateStat = useCallback(async (fixtureId, playerId, field, delta, correctionRevision) => {
    const { fixture, update } = await apiRequest(`/fixtures/${fixtureId}/stats`, { method: 'PATCH', body: JSON.stringify({ playerId, field, delta, correctionRevision }) });
    applyFixture(fixture);
    return update;
  }, [applyFixture]);
  const setTimerPaused = useCallback(async (fixtureId, pause) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/timer`, { method: 'PATCH', body: JSON.stringify({ pause }) });
    applyFixture(fixture);
  }, [applyFixture]);
  const addMatchEvent = useCallback(async (fixtureId, message, correctionRevision) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/events`, { method: 'POST', body: JSON.stringify({ message, correctionRevision }) });
    applyFixture(fixture);
  }, [applyFixture]);
  const issueMatchCard = useCallback(async (fixtureId, playerId, card, correctionRevision) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/cards`, { method: 'POST', body: JSON.stringify({ playerId, card, correctionRevision }) });
    applyFixture(fixture);
    return fixture.events.at(-1).message;
  }, [applyFixture]);
  const overturnMatchEvent = useCallback(async (fixtureId, eventId, correctionRevision) => {
    const { fixture, update } = await apiRequest(`/fixtures/${fixtureId}/events/${eventId}/overturn`, { method: 'POST', body: JSON.stringify({ correctionRevision }) });
    applyFixture(fixture);
    return update;
  }, [applyFixture]);
  const endMatch = useCallback(async (fixtureId) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/end`, { method: 'PATCH' });
    applyFixture(fixture);
    return fixture;
  }, [applyFixture]);

  const markNotificationRead = useCallback(async (notificationId) => {
    const token = getAuthToken();
    const { notification } = await apiRequest(`/notifications/${notificationId}/read`, { method: 'PATCH' });
    if (token === getAuthToken()) applyNotification(notification);
    return notification;
  }, [applyNotification]);
  const markAllNotificationsRead = useCallback(async () => {
    const token = getAuthToken();
    await apiRequest('/notifications/read-all', { method: 'PATCH' });
    if (token === getAuthToken()) await loadNotifications();
  }, [loadNotifications]);
  const clearOlderNotifications = useCallback(async () => {
    const token = getAuthToken();
    const result = await apiRequest('/notifications/clear-older', { method: 'PATCH' });
    if (token === getAuthToken()) applyNotificationClear(result);
  }, [applyNotificationClear]);
  const loadPlayerProfile = useCallback(async (playerId, { publicProfile, signal } = {}) => apiRequest(
    publicProfile ? `/leaderboards/players/${playerId}` : `/users/${playerId}/profile`, { signal },
  ), []);

  return <AppContext.Provider value={{ confirmPasswordChange, updateName, removeFixture, watchVenue, fixtures, players, community, communities, currentUser, authLoading, needsOnboarding, notifications, loadNotifications, adminRevision, theme, toggleTheme, login, requestSignupOtp, verifyOtp, signInWithGoogle, logout, createCommunity, joinCommunity, selectCommunity, addCommunityGuest, manageMember, renameCommunity, getStatus, getElapsed, getScore, createFixture, changeFixture, setFixtureRsvp, setFixtureCapacity, assignTeam, updateStat, setTimerPaused, addMatchEvent, issueMatchCard, overturnMatchEvent, endMatch, markNotificationRead, markAllNotificationsRead, clearOlderNotifications, loadPlayerProfile, getPlayer, getFixture }}>{children}</AppContext.Provider>;
}
export const useApp = () => useContext(AppContext);
