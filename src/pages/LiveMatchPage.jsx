import { MatchPoster } from '../components/MatchPoster';
import { Lineup } from '../components/Lineup';
import { CommunityPlayerName, NicknameBadge } from '../components/CommunityPlayer';
import { useEffect, useState } from 'react';
import { ArrowLeft, Clock3, MessageSquarePlus, Pause, Play, Send, Trophy, Undo2 } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';
import { StatCounter } from '../components/shared';
import { CardMark, PlayerCardStatus } from '../components/MatchCard';
import { cardLabels, playerCards, refereeLabels } from '../utils/matchRecap';

const formatTime = (seconds = 0) => [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');

function LiveTimer({ fixture, getElapsed, isPaused }) {
  const [elapsed, setElapsed] = useState(() => getElapsed(fixture));

  useEffect(() => {
    if (isPaused) return undefined;
    const timer = setInterval(() => setElapsed(getElapsed(fixture)), 1000);
    return () => clearInterval(timer);
  }, [fixture, getElapsed, isPaused]);

  return <div className="live-timer"><Clock3 size={17} /> {formatTime(elapsed)}</div>;
}

export function LiveMatchPage({ params, navigate, correcting = false }) {
  const { community, getFixture, getStatus, updateStat, getScore, getElapsed, getPlayer, currentUser, setTimerPaused, addMatchEvent, issueMatchCard, overturnMatchEvent, endMatch } = useApp();
  const fixture = getFixture(params.fixtureId);
  const [tab, setTab] = useState('stats');
  const [customEvent, setCustomEvent] = useState('');
  const [isSavingEvent, setIsSavingEvent] = useState(false);
  const [timerBusy, setTimerBusy] = useState(false);
  const [eventError, setEventError] = useState('');
  const [ending, setEnding] = useState(false);
  const [endError, setEndError] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [matchUpdate, setMatchUpdate] = useState('');

  const [now, setNow] = useState(() => Date.now());
  const kickoff = Date.parse(fixture?.dateTime);
  const early = !correcting && fixture?.liveTracking === false && kickoff > now;
  useEffect(() => {
    if (!early) return;
    const timeout = setTimeout(() => setNow(Date.now()), Math.min(kickoff - Date.now(), 2147483647));
    return () => clearTimeout(timeout);
  }, [early, kickoff, now]);

  if (!fixture) return null;
  const timed = fixture.liveTracking !== false;
  const host = canHostFixture(currentUser, fixture);
  const matchStatus = getStatus(fixture);
  if (correcting && (fixture.status !== 'completed' || !currentUser?.isAdmin)) {
    return <Navigate to={`/fixtures/${fixture.id}/summary`} replace />;
  }
  const correctionRevision = correcting ? fixture.revision : undefined;
  if (matchStatus === 'upcoming' && (timed || !host)) return <Navigate to={`/fixtures/${fixture.id}`} replace />;
  if (matchStatus === 'past' && !correcting) {
    return <Navigate to={`/fixtures/${fixture.id}/summary`} replace />;
  }
  const score = getScore(fixture);
  const canHost = host && !early;
  const isPaused = Boolean(fixture.timer?.paused);
  const events = [...(fixture.events || [])].reverse().sort((a, b) => b.elapsedSeconds - a.elapsedSeconds);
  const cards = playerCards(fixture.events);

  const saveCustomEvent = async (event) => {
    event.preventDefault();
    if (!customEvent.trim()) return;
    setIsSavingEvent(true);
    setEventError('');
    try { await addMatchEvent(fixture.id, customEvent, correctionRevision); setCustomEvent(''); }
    catch (error) { setEventError(error.message || 'Could not add this event.'); }
    finally { setIsSavingEvent(false); }
  };
  const toggleTimer = async () => {
    setTimerBusy(true);
    setEndError('');
    try { await setTimerPaused(fixture.id, !isPaused); }
    catch (failure) { setEndError(failure.message); }
    finally { setTimerBusy(false); }
  };

  const finalizeMatch = async () => {
    setEnding(true);
    setEndError('');
    try { await endMatch(fixture.id); }
    catch (error) { setEndError(error.message || 'Couldn’t finalize this match. Please try again.'); }
    finally { setEnding(false); }
  };

  const saveDecision = async (action) => {
    setEndError('');
    setMatchUpdate('');
    setDecisionBusy(true);
    try { setMatchUpdate((await action()) || ''); }
    catch (failure) { setEndError(failure.message); }
    finally { setDecisionBusy(false); }
  };
  const renderPlayer = (playerId, team) => {
    const player = getPlayer(playerId) ?? (correcting ? { name: 'Former player', initials: '?' } : null);
    if (!player) return null;
    const stats = fixture.stats[playerId] || { goals: 0, assists: 0 };
    const card = cards.get(playerId);
    const yellowLabel = `Give ${card ? 'second yellow card' : 'yellow card'} to ${player.name}`;
    const redLabel = `Give red card to ${player.name}`;
    return <div className="live-stat-row" key={playerId}>
      <div className="live-player"><div className="avatar">{player.initials}</div><div><div><CommunityPlayerName name={player.name} nickname={player.nickname} /></div><small className={team === 'A' ? 'team-a-text' : 'team-b-text'}>Team {team}</small><PlayerCardStatus type={card} /></div></div>
      <div className="live-stat"><span>Goals</span>{canHost ? <StatCounter label={`goals for ${player.name}`} value={stats.goals} disabled={decisionBusy} onDecrement={() => changeStat(playerId, 'goals', -1)} onIncrement={() => changeStat(playerId, 'goals', 1)} /> : <strong>{stats.goals}</strong>}</div>
      <div className="live-stat"><span>Assists</span>{canHost ? <StatCounter label={`assists for ${player.name}`} value={stats.assists} disabled={decisionBusy} onDecrement={() => changeStat(playerId, 'assists', -1)} onIncrement={() => changeStat(playerId, 'assists', 1)} /> : <strong>{stats.assists}</strong>}</div>
      {canHost && (!card || card === 'yellow-card') && <div className="live-card-actions">
        <button type="button" className="btn btn-secondary yellow" disabled={decisionBusy}
          aria-label={yellowLabel} title={yellowLabel} onClick={() => saveDecision(() => issueMatchCard(fixture.id, playerId, 'yellow', correctionRevision))}>
          <CardMark type="yellow-card" />
        </button>
        <button type="button" className="btn btn-secondary red" disabled={decisionBusy}
          aria-label={redLabel} title={redLabel} onClick={() => saveDecision(() => issueMatchCard(fixture.id, playerId, 'red', correctionRevision))}>
          <CardMark type="red-card" />
        </button>
      </div>}
    </div>;
  };
  const changeStat = (playerId, field, delta) => saveDecision(() => updateStat(fixture.id, playerId, field, delta, correctionRevision));

  return <>
    <div className="live-header pitch-banner">
      <div className="live-topbar"><button aria-label="Back to fixture" onClick={() => navigate(correcting ? 'summary' : 'fixture', { fixtureId: fixture.id })}><ArrowLeft size={19} /></button>{correcting ? <strong>Edit scores</strong> : timed ? <span className="live-badge">LIVE</span> : <strong>Track Scores</strong>}{!correcting && fixture.shareKey ? <MatchPoster compact community={community?.name} match={fixture} score={fixture.startedAt ? score : null} /> : <span className="live-topbar-spacer" />}</div>
      {correcting && <p className="correction-title">{fixture.title} · Full time</p>}
      {!correcting && timed && <div className="live-timer-wrap"><LiveTimer key={`${fixture.id}:${fixture.timer?.pausedAt || ''}:${fixture.timer?.pausedDurationSeconds || 0}`} fixture={fixture} getElapsed={getElapsed} isPaused={isPaused} />{isPaused && <span className="timer-paused">PAUSED</span>}</div>}
      {!correcting && timed && canHost && <button className={`timer-control ${isPaused ? 'resume' : 'pause'}`} onClick={toggleTimer} disabled={timerBusy}>{isPaused ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}{timerBusy ? 'Saving…' : isPaused ? 'Resume timer' : 'Pause timer'}</button>}
      <div className="live-score"><div><small>Team A</small><strong key={score.a}>{score.a}</strong></div><span>–</span><div><small>Team B</small><strong key={score.b}>{score.b}</strong></div></div>
    </div>

    <div className="live-tabs" role="group" aria-label="Match view">
      {Object.entries({
        stats: 'Stats',
        lineup: 'Lineup',
        events: events.length ? `Events (${events.length})` : 'Events',
      }).map(([key, label]) => <button key={key} aria-pressed={tab === key} className={tab === key ? 'active' : ''}
        onClick={() => setTab(key)}>{label}</button>)}
    </div>
    <div className={`page-content live-content${canHost ? ' live-content-host' : ''}`}>
      {host && <div className="score-tools">
        <small role="status">{early ? 'Scoring opens at the scheduled kickoff.' : decisionBusy || isSavingEvent ? 'Saving…' : correcting ? 'Edits save immediately and update the final result.' : 'Changes save automatically'}</small>
        {(correcting || !fixture.lineupLocked || fixture.startedAt) && <button className="btn btn-secondary" onClick={() => navigate('manage-teams', { fixtureId: fixture.id })}>Manage Teams</button>}
      </div>}
      {tab === 'lineup' && (fixture.teams.A.length || fixture.teams.B.length
        ? <Lineup match={fixture} displayOnly />
        : <p className="live-empty">Teams have not been assigned yet.</p>)}
      {tab === 'stats' && <>
        <div className="live-table-heading"><span>Player</span><span>Goals</span><span>Assists</span>
          {canHost && <span className="live-cards-heading">Cards</span>}
        </div>
        {fixture.teams.A.length === 0 && fixture.teams.B.length === 0 ? <p className="live-empty">Teams have not been assigned yet.</p>
          : ['A', 'B'].flatMap(team => fixture.teams[team].map(id => renderPlayer(id, team)))}
      </>}
      {tab === 'events' && <>
        {canHost && <form className="event-composer" onSubmit={saveCustomEvent}><MessageSquarePlus size={18} /><input aria-label="Match update" value={customEvent} onChange={(event) => setCustomEvent(event.target.value)} maxLength={240} placeholder="Add a match update…" /><button type="submit" disabled={isSavingEvent || !customEvent.trim()} aria-label="Add event"><Send size={16} /></button></form>}
        {eventError && <p className="live-event-error">{eventError}</p>}
        {events.length === 0 ? <div className="live-empty"><Trophy size={25} /><p>Goals, cards, and match updates will appear here.</p></div> : <div className={timed ? 'event-list' : 'event-list untimed'}>
          {events.map(item => {
            const card = cardLabels[item.type];
            const decision = refereeLabels[item.type];
            const goal = item.type === 'goal';
            const label = card || decision || (goal ? 'Goal' : 'Match update');
            return <div className={`event-item ${item.type}${item.overturned ? ' event-overturned' : ''}`} key={item.id}>
              {timed && <span className="event-time">{item.postMatch ? 'FT' : formatTime(item.elapsedSeconds)}</span>}
              <div><strong className="match-card-event-label">
                {card && <CardMark type={item.type} />}{decision && <Undo2 size={15} aria-hidden="true" />}
                {label}{item.team && ` · Team ${item.team}`}{item.overturned && (goal ? ' · Overturned' : ' · Revoked')}
              </strong>
                <p>{item.message}<NicknameBadge nickname={getPlayer(item.playerId)?.nickname} /></p>
                {canHost && item.playerId && !item.overturned && (goal || card) && <button type="button"
                  className="btn btn-secondary event-overturn-button" disabled={decisionBusy}
                  onClick={() => saveDecision(() => overturnMatchEvent(fixture.id, item.id, correctionRevision))}>
                  <Undo2 size={15} aria-hidden="true" />{goal ? 'Disallow goal' : 'Revoke card'}
                </button>}
              </div>
            </div>;
          })}
        </div>}
      </>}
      {matchUpdate && <p className="attendance-status" role="status">{matchUpdate}</p>}
      {endError && <p className="form-error" role="alert">{endError}</p>}
      {correcting && <button className="btn btn-primary live-end-button" disabled={decisionBusy || isSavingEvent}
        onClick={() => navigate('summary', { fixtureId: fixture.id })}>Back to recap</button>}
      {canHost && !correcting && <button className="btn btn-primary live-end-button" onClick={finalizeMatch} disabled={ending || decisionBusy || isSavingEvent}>{ending ? 'Finalizing…' : 'End Match'}</button>}
    </div>
  </>;
}
