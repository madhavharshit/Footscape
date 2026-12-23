import { AdminConfirmation } from '../components/AdminConfirmation';
import { DeleteFixture } from '../components/DeleteFixture';
import { MatchScore, MatchTabs } from '../components/MatchTabs';
import { Shootout } from '../components/Shootout';
import { MatchPoster } from '../components/MatchPoster';
import { Lineup } from '../components/Lineup';
import { useMatchView } from '../utils/useMatchView';
import { NicknameBadge, PlayerLink } from '../components/CommunityPlayer';
import { useEffect, useState } from 'react';
import { ArrowLeft, Clock3, MessageSquarePlus, Pause, Play, Send, Trophy, Undo2 } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';
import { StatCounter } from '../components/shared';
import { CardMark } from '../components/MatchCard';
import { CardControl } from '../components/CardControl';
import { Dropdown } from '../components/Dropdown';
import { matchLabels } from '../utils/lineup';
import { cardLabels, activePlayerCards, refereeLabels } from '../utils/matchRecap';
import './LiveMatchPage.css';

function StraightRed({ fixture, getPlayer, cards, busy, onIssue }) {
  const [id, setId] = useState('');
  const eligible = ['A', 'B'].flatMap(team => fixture.teams[team]
    .filter(id => !cards.has(id) || cards.get(id).type === 'yellow-card')
    .map(id => ({ value: id, label: (getPlayer(id)?.name || 'Former player') + ' · Team ' + team, team })));
  const player = eligible.find(p => p.value === id);
  return <details className="direct-dismissal">
    <summary><CardMark type="red-card" />Straight red card</summary>
    <div>
      <Dropdown label="Player for straight red card" value={player ? id : ''} disabled={busy}
        onChange={setId} options={[{ value: '', label: 'Choose a player' }, ...eligible]} />
      <button type="button" className="btn btn-secondary" disabled={busy || !player}
        onClick={() => { onIssue(id); setId(''); }}>Give red card</button>
    </div>
  </details>;
}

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

export function LiveMatchPage({ params, navigate, correcting = false, scoring = false }) {
  const { community, players, getFixture, getStatus, updateStat, getScore, getElapsed, getPlayer, currentUser, setTimerPaused, addMatchEvent, issueMatchCard, overturnMatchEvent, changeFixture } = useApp();
  const fixture = getFixture(params.fixtureId);
  const [tab, setTab] = useMatchView(correcting || scoring ? 'stats' : 'lineup');
  const [confirmEnd, setConfirmEnd] = useState(false);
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
  const host = canHostFixture(currentUser);
  const matchStatus = getStatus(fixture);
  if (correcting && (fixture.status !== 'completed' || !currentUser?.isAdmin || fixture.shootout)) {
    return <Navigate to={`/fixtures/${fixture.id}/summary`} replace />;
  }
  const correctionRevision = correcting ? fixture.revision : undefined;
  if (matchStatus === 'upcoming' && (timed || !host)) return <Navigate to={`/fixtures/${fixture.id}`} replace />;
  if (matchStatus === 'past' && !correcting) {
    return <Navigate to={`/fixtures/${fixture.id}/summary`} replace />;
  }
  const score = getScore(fixture);
  const kickoffLabel = new Date(fixture.dateTime).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  });
  const penalties = fixture.shootout;
  const extraTime = Boolean(fixture.extraTimeStartedAt);
  const tied = score.a === score.b;
  const canHost = host && !early && !penalties;
  const isPaused = Boolean(fixture.timer?.paused);
  const events = [...(fixture.events || [])].reverse().sort((a, b) => b.elapsedSeconds - a.elapsedSeconds);
  const cards = activePlayerCards(fixture.events);
  const labels = matchLabels({ teams: fixture.teams }, players);
  const busy = decisionBusy || ending || isSavingEvent;
  const hasPlayers = fixture.teams.A.length + fixture.teams.B.length > 0;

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

  const savePhase = async (action, data = {}) => {
    if (ending) return;
    setEnding(true);
    setEndError('');
    try {
      const revision = fixture.revision;
      if (action === 'publish' || action === 'end') {
        await changeFixture(fixture.id, 'end', { revision, publishShootout: action === 'publish' });
      } else {
        await changeFixture(fixture.id, 'decider', { action, revision, ...data });
      }
      setConfirmEnd(false);
      setMatchUpdate('');
    }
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
    const member = getPlayer(playerId);
    const Player = member ? PlayerLink : 'div';
    const player = member ?? (correcting ? { name: 'Former player', initials: '?' } : null);
    if (!player) return null;
    const stats = fixture.stats[playerId] || { goals: 0, assists: 0 };
    const card = cards.get(playerId);
    const short = labels.get(playerId);
    return <div className="live-stat-row" key={playerId} data-team={team}>
      <Player {...(member && { id: playerId })}
        className="live-player" title={[player.name, player.nickname].filter(Boolean).join(' · ')}>
        <div className="avatar">{player.initials}</div>
        <div>
          <span className="scorer-full">{player.name}</span>
          <span className="scorer-short">{short}</span>
          <small className={team === 'A' ? 'team-a-text' : 'team-b-text'}>Team {team}{player.nickname && ' · ' + player.nickname}</small>
        </div>
      </Player>
      {['goals', 'assists'].map(field => <div className="live-stat" key={field}>
        {canHost ? <StatCounter label={field + ' for ' + player.name} value={stats[field]} disabled={busy}
          onDecrement={() => changeStat(playerId, field, -1)} onIncrement={() => changeStat(playerId, field, 1)} />
          : <strong>{stats[field]}</strong>}
      </div>)}
      {canHost ? <CardControl name={player.name} card={card} disabled={busy}
        onBook={() => giveCard(playerId, 'yellow')}
        onRevoke={eventId => saveDecision(() => overturnMatchEvent(fixture.id, eventId, correctionRevision))} />
        : <span className="card-view" role="img" aria-label={card ? cardLabels[card.type] || 'Yellow and red cards' : 'No cards'}>
          {card ? <CardMark type={card.type} /> : '–'}
        </span>}
    </div>;
  };
  const giveCard = (playerId, color) => saveDecision(() => issueMatchCard(fixture.id, playerId, color, correctionRevision));
  const changeStat = (playerId, field, delta) => saveDecision(() => updateStat(fixture.id, playerId, field, delta, correctionRevision));

  return <>
    <div className="live-header pitch-banner">
      <div className="live-topbar">
        <button aria-label={correcting ? 'Back to recap' : scoring ? 'Back to fixture' : 'Back to home'}
          onClick={() => navigate(correcting ? 'summary' : scoring ? 'fixture' : 'home', { fixtureId: fixture.id })}><ArrowLeft size={19} /></button>
        {penalties ? <strong>After extra time · {score.a}–{score.b}</strong>
          : correcting ? <strong>Edit scores</strong> : !timed ? <strong>{fixture.startedAt ? 'In play' : 'Track Scores'}</strong> :
          <div className="live-timer-wrap">
            <LiveTimer key={fixture.id + (fixture.timer?.pausedAt || '') + fixture.timer?.pausedDurationSeconds}
              fixture={fixture} getElapsed={getElapsed} isPaused={isPaused} />
            {canHost ? <button className={'timer-control ' + (isPaused ? 'resume' : 'pause')} onClick={toggleTimer} disabled={timerBusy}
              aria-label={isPaused ? 'Resume timer' : 'Pause timer'}>
              {isPaused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
              {timerBusy ? 'Saving…' : isPaused ? 'Resume' : 'Pause'}
            </button> : <span className={isPaused ? 'timer-paused' : 'live-badge'}>{isPaused ? 'PAUSED' : 'LIVE'}</span>}
          </div>}
        {!correcting && fixture.shareKey ? <MatchPoster compact community={community?.name} match={fixture} score={fixture.startedAt ? score : null} /> : <span className="live-topbar-spacer" />}
      </div>
      <h1 className="live-title">{fixture.title}</h1>
      <p className="live-meta">{[correcting && 'Full time', extraTime && !penalties && 'Extra time', kickoffLabel, fixture.venue, fixture.city,
        fixture.playersPerSide && fixture.playersPerSide + ' a side', fixture.category === 'friendly' && 'Friendly'].filter(Boolean).join(' · ')}</p>
    </div>

    <div className={`page-content live-content${canHost ? ' live-content-host' : ''}`}>
      {penalties && <Shootout match={fixture} getPlayer={getPlayer} onAction={host ? savePhase : undefined}
        busy={ending} error={endError} />}
      {host && !penalties && <div className="score-tools">
        {(correcting || !fixture.lineupLocked || fixture.startedAt) && <button className="btn btn-secondary"
          disabled={busy} onClick={() => navigate('manage-teams', { fixtureId: fixture.id })}>Manage Teams</button>}
        {correcting ? <button className="btn btn-primary" disabled={busy}
          onClick={() => navigate('summary', { fixtureId: fixture.id })}>Back to recap</button>
          : canHost && <button type="button" className="btn btn-primary" disabled={busy || timerBusy}
            onClick={() => { setEndError(''); setConfirmEnd(true); }}>{extraTime ? 'End extra time' : 'End Match'}</button>}
      </div>}
      <MatchTabs value={tab} onChange={setTab} live={!correcting && timed} />
      {(tab !== 'lineup' || !hasPlayers || !fixture.startedAt && !correcting) && <MatchScore score={score} />}
      {host && !penalties && (early || tab !== 'lineup') && <small role="status" className="scoring-status">
        {early ? 'Scoring opens at the scheduled kickoff.' : busy ? 'Saving…' : 'Changes save automatically'}
      </small>}
      {endError && !penalties && !confirmEnd && <p className="form-error" role="alert">{endError}</p>}
      {tab === 'lineup' && (hasPlayers
        ? <Lineup match={fixture} displayOnly busy={busy} />
        : <p className="live-empty">Teams have not been assigned yet.</p>)}
      {tab === 'stats' && <>
        <div className="live-table-heading"><span>Player</span><span>Goals</span><span>Assists</span>
          <span>Card</span>
        </div>
        {!hasPlayers ? <p className="live-empty">Teams have not been assigned yet.</p>
          : ['A', 'B'].flatMap(team => fixture.teams[team].map(id => renderPlayer(id, team)))}
        {canHost && hasPlayers && <p className="card-hint">Tap for yellow, tap again for red. Hold to undo the last card.</p>}
      </>}
      {tab === 'events' && <>
        {canHost && hasPlayers && <StraightRed fixture={fixture} getPlayer={getPlayer} cards={cards} busy={busy} onIssue={id => giveCard(id, 'red')} />}
        {canHost && <form className="event-composer" onSubmit={saveCustomEvent}><MessageSquarePlus size={18} /><input aria-label="Match update" value={customEvent} onChange={(event) => setCustomEvent(event.target.value)} maxLength={240} placeholder="Add a match update…" /><button type="submit" disabled={busy || !customEvent.trim()} aria-label="Add event"><Send size={16} /></button></form>}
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
                  className="btn btn-secondary event-overturn-button" disabled={busy}
                  onClick={() => saveDecision(() => overturnMatchEvent(fixture.id, item.id, correctionRevision))}>
                  <Undo2 size={15} aria-hidden="true" />{goal ? 'Disallow goal' : 'Revoke card'}
                </button>}
              </div>
            </div>;
          })}
        </div>}
      </>}
      {matchUpdate && <p className="attendance-status" role="status">{matchUpdate}</p>}
      {!correcting && fixture.startedAt && <DeleteFixture fixture={fixture} />}
    </div>
    {confirmEnd && canHost && <AdminConfirmation title={extraTime ? 'End extra time?' : 'End this match?'}
      description={`Team A ${score.a} – ${score.b} Team B. ` + (tied
        ? extraTime ? 'Start a shootout to decide the winner, or publish the draw.' : 'Play extra time for a decider, or publish the draw.'
        : 'Publish the final score and open Player of the Match voting.')}
      actionLabel={tied ? 'Publish draw' : 'End Match'} busy={ending} error={endError}
      onCancel={() => { setConfirmEnd(false); setEndError(''); }} onConfirm={() => savePhase('end')}>
      {tied && <button type="button" className="btn btn-secondary penalty-choice" disabled={ending}
        onClick={() => savePhase(extraTime ? 'penalties' : 'extra-time')}>
        {extraTime ? <Trophy size={17} /> : <Clock3 size={17} />}
        {extraTime ? 'Start penalties' : 'Start extra time'}
      </button>}
    </AdminConfirmation>}
  </>;
}
