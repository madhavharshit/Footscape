/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { apiRequest, clearAuthToken, getAuthToken, setAuthToken } from '../services/api';

const AppContext = createContext(null);
const ACTIVE_COMMUNITY_KEY = 'footscape.activeCommunityId';
const THEME_KEY = 'footscape.theme';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:8000';

export function AppProvider({ children }) {
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [communities, setCommunities] = useState([]);
  const [community, setCommunity] = useState(null);
  const [players, setPlayers] = useState([]);
  const [fixtures, setFixtures] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [adminRevision, setAdminRevision] = useState(0);
  const [authLoading, setAuthLoading] = useState(Boolean(getAuthToken()));
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const applyFixture = useCallback((fixture) => {
    if (fixture.communityId && fixture.communityId !== localStorage.getItem(ACTIVE_COMMUNITY_KEY)) return;
    setFixtures(current => {
      const previous = current.find(item => item.id === fixture.id);
      if (!previous) return [fixture, ...current];
      const order = new Date(fixture.updatedAt) - new Date(previous.updatedAt);
      if (order < 0 || (order === 0 && fixture.revision < previous.revision)) return current;
      return current.map(item => item.id === fixture.id ? fixture : item);
    });
  }, []);

  const applyNotification = useCallback((notification) => {
    setNotifications((current) => current.some((item) => item.id === notification.id)
      ? current.map((item) => item.id === notification.id ? notification : item)
      : [notification, ...current]);
  }, []);

  const loadNotifications = useCallback(async () => {
    const token = getAuthToken();
    const { notifications: nextNotifications } = await apiRequest('/notifications');
    if (!token || getAuthToken() !== token) return;
    setNotifications(current => {
      const stored = new Map(nextNotifications.map(item => [item.id, item]));
      for (const item of current) {
        const latest = stored.get(item.id);
        if (!latest || item.read) stored.set(item.id, item);
      }
      return [...stored.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 40);
    });
  }, []);

  const loadCommunity = useCallback(async (communityId) => {
    const [communityData, fixtureData] = await Promise.all([apiRequest(`/communities/${communityId}`), apiRequest(`/fixtures/community/${communityId}`)]);
    setCommunity(communityData.community);
    setPlayers(communityData.members);
    setFixtures(fixtureData.fixtures);
    localStorage.setItem(ACTIVE_COMMUNITY_KEY, communityId);
  }, []);

  const loadCommunities = useCallback(async () => {
    const { communities: nextCommunities } = await apiRequest('/communities');
    setCommunities(nextCommunities);
    if (!nextCommunities.length) { setCommunity(null); setPlayers([]); setFixtures([]); return; }
    const target = nextCommunities.find((item) => item.id === localStorage.getItem(ACTIVE_COMMUNITY_KEY)) || nextCommunities[0];
    await loadCommunity(target.id);
  }, [loadCommunity]);

  useEffect(() => {
    if (!getAuthToken()) return;
    apiRequest('/auth/me').then(({ user }) => {
      setAuthenticatedUser(user);
      return Promise.allSettled([loadCommunities(), loadNotifications()]);
    }).catch(clearAuthToken).finally(() => setAuthLoading(false));
  }, [loadCommunities, loadNotifications]);

  const logout = useCallback(() => {
    clearAuthToken(); localStorage.removeItem(ACTIVE_COMMUNITY_KEY);
    setAuthenticatedUser(null); setNeedsOnboarding(false); setCommunities([]); setCommunity(null); setPlayers([]); setFixtures([]); setNotifications([]);
  }, []);

  useEffect(() => {
    if (!authenticatedUser) return undefined;
    const token = getAuthToken();
    const socket = io(SOCKET_URL, { auth: { token } });
    const communityId = community?.id;
    const refreshMembers = () => {
      if (!communityId) return;
      apiRequest(`/communities/${communityId}`)
        .then(data => {
          if (socket.connected && localStorage.getItem(ACTIVE_COMMUNITY_KEY) === communityId) setPlayers(data.members);
        })
        .catch(() => {});
    };
    socket.on('connect_error', error => {
      if (error.message === 'Authentication required' && getAuthToken() === token) logout();
    });
    socket.on('connect', () => {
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
    socket.on('account:communities-updated', ({ id, removed }) => {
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
    socket.on('notification:new', applyNotification);
    socket.on('admin:changed', () => setAdminRevision(value => value + 1));
    return () => socket.disconnect();
  }, [applyFixture, applyNotification, authenticatedUser, community?.id, loadCommunities, loadNotifications, logout]);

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
  const toggleTheme = useCallback(() => setTheme((current) => current === 'dark' ? 'light' : 'dark'), []);
  const createCommunity = useCallback(async (name) => {
    try {
      const { community: created } = await apiRequest('/communities', { method: 'POST', body: JSON.stringify({ name }) });
      await loadCommunities(); await loadCommunity(created.id);
      return { ok: true, community: created };
    } catch (error) { return { ok: false, message: error.message }; }
  }, [loadCommunities, loadCommunity]);
  const joinCommunity = useCallback(async (inviteCode) => {
    try {
      const { community: joined } = await apiRequest('/communities/join', { method: 'POST', body: JSON.stringify({ inviteCode }) });
      await loadCommunities(); await loadCommunity(joined.id);
      return { ok: true, community: joined };
    } catch (error) { return { ok: false, message: error.message }; }
  }, [loadCommunities, loadCommunity]);
  const selectCommunity = useCallback(async (communityId) => {
    try { await loadCommunity(communityId); return { ok: true }; }
    catch (error) { return { ok: false, message: error.message }; }
  }, [loadCommunity]);

  const currentUser = useMemo(() => authenticatedUser && ({ ...authenticatedUser, isAdmin: community?.isAdmin || false }), [authenticatedUser, community]);
  const getStatus = useCallback((fixture) => {
    if (fixture.status === 'completed' || fixture.status === 'abandoned') return 'past';
    const now = Date.now(), start = new Date(fixture.dateTime).getTime(), end = start + fixture.duration * 60000;
    return now < start ? 'upcoming' : now < end ? 'live' : 'past';
  }, []);
  const getElapsed = useCallback((fixture) => {
    const timer = fixture.timer || {};
    const end = timer.paused && timer.pausedAt ? new Date(timer.pausedAt).getTime() : Date.now();
    return Math.max(0, Math.floor((end - new Date(fixture.dateTime).getTime()) / 1000) - (timer.pausedDurationSeconds || 0));
  }, []);
  const getScore = useCallback((fixture) => fixture.result
    ? { a: fixture.result.scoreA, b: fixture.result.scoreB }
    : {
      a: fixture.teams.A.reduce((score, id) => score + (fixture.stats[id]?.goals || 0), 0),
      b: fixture.teams.B.reduce((score, id) => score + (fixture.stats[id]?.goals || 0), 0),
    }, []);
  const getPlayer = useCallback((id) => players.find((player) => player.id === id), [players]);
  const getFixture = useCallback((id) => fixtures.find((fixture) => fixture.id === id), [fixtures]);

  const createFixture = useCallback(async (data) => {
    try {
      const { fixture } = await apiRequest(`/fixtures/community/${community.id}`, { method: 'POST', body: JSON.stringify({ ...data, dateTime: new Date(`${data.date}T${data.time}`).toISOString(), duration: Number(data.duration) || 90 }) });
      applyFixture(fixture); return fixture.id;
    } catch { return null; }
  }, [applyFixture, community]);
  const setFixtureRsvp = useCallback(async (fixtureId, response) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/rsvp`, { method: 'PATCH', body: JSON.stringify({ response }) });
    applyFixture(fixture);
  }, [applyFixture]);
  const setFixtureLeaderboard = useCallback(async (fixtureId, settings) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/leaderboard`, { method: 'PATCH', body: JSON.stringify(settings) });
    applyFixture(fixture);
  }, [applyFixture]);
  const setFixtureCapacity = useCallback(async (fixtureId, capacity) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/capacity`, { method: 'PATCH', body: JSON.stringify({ capacity }) });
    applyFixture(fixture);
  }, [applyFixture]);
  const assignTeam = useCallback(async (fixtureId, playerId, team) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/teams`, { method: 'PATCH', body: JSON.stringify({ playerId, team }) }); applyFixture(fixture);
  }, [applyFixture]);
  const updateStat = useCallback(async (fixtureId, playerId, field, delta) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/stats`, { method: 'PATCH', body: JSON.stringify({ playerId, field, delta }) }); applyFixture(fixture);
  }, [applyFixture]);
  const setTimerPaused = useCallback(async (fixtureId, pause) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/timer`, { method: 'PATCH', body: JSON.stringify({ pause }) });
    applyFixture(fixture);
  }, [applyFixture]);
  const addMatchEvent = useCallback(async (fixtureId, message) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/events`, { method: 'POST', body: JSON.stringify({ message }) });
    applyFixture(fixture);
  }, [applyFixture]);
  const endMatch = useCallback(async (fixtureId) => {
    const { fixture } = await apiRequest(`/fixtures/${fixtureId}/end`, { method: 'PATCH' });
    applyFixture(fixture);
    return fixture;
  }, [applyFixture]);

  const markNotificationRead = useCallback(async (notificationId) => {
    const { notification } = await apiRequest(`/notifications/${notificationId}/read`, { method: 'PATCH' });
    applyNotification(notification);
    return notification;
  }, [applyNotification]);
  const markAllNotificationsRead = useCallback(async () => {
    await apiRequest('/notifications/read-all', { method: 'PATCH' });
    setNotifications((current) => current.map((notification) => ({ ...notification, read: true })));
  }, []);
  const loadPlayerProfile = useCallback(async (playerId) => apiRequest(`/users/${playerId}/profile`), []);

  return <AppContext.Provider value={{ fixtures, players, community, communities, currentUser, authLoading, needsOnboarding, notifications, adminRevision, theme, toggleTheme, login, requestSignupOtp, verifyOtp, logout, createCommunity, joinCommunity, selectCommunity, getStatus, getElapsed, getScore, createFixture, setFixtureRsvp, setFixtureLeaderboard, setFixtureCapacity, assignTeam, updateStat, setTimerPaused, addMatchEvent, endMatch, markNotificationRead, markAllNotificationsRead, loadPlayerProfile, getPlayer, getFixture }}>{children}</AppContext.Provider>;
}
export const useApp = () => useContext(AppContext);
