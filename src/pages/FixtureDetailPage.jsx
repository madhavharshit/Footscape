import { DeleteFixture } from '../components/DeleteFixture';
import { LiveMatchPage } from './LiveMatchPage';
import { FixtureAttendance } from '../components/FixtureAttendance';
import { useState } from 'react';
import { ArrowLeft, CalendarDays, MapPin, ClipboardList, Pencil, Play, XCircle } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { canHostFixture, useApp } from '../context/AppContext';
import { AdminConfirmation } from '../components/AdminConfirmation';
import { StatusBadge } from '../components/shared';

export function FixtureDetailPage({ params, navigate }) {
  const { getFixture, getStatus, currentUser, changeFixture } = useApp();
  const fixture = getFixture(params.fixtureId);
  const [callingOff, setCallingOff] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  if (!fixture) return null;
  const status = getStatus(fixture);
  if (status === 'past') return <Navigate to={`/fixtures/${fixture.id}/summary`} replace />;
  if (status === 'live') return <LiveMatchPage params={params} navigate={navigate} />;
  const canHost = canHostFixture(currentUser);
  const liveTracking = fixture.liveTracking !== false;

  const date = new Date(fixture.dateTime);
  const dateStr = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const timeStr = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  const handleManageTeams = () => navigate('manage-teams', { fixtureId: fixture.id });
  const saveKickoff = async (action) => {
    setError('');
    setPending(true);
    try {
      await changeFixture(fixture.id, action);
    } catch (failure) {
      setError(failure.message);
    } finally { setPending(false); }
  };

  return (
    <>
      <div className="page-header">
        <button className="back-btn" aria-label="Go back" onClick={() => navigate('home')}>
          <ArrowLeft size={18} />
        </button>
        <h1>Fixture details</h1>
      </div>

      <div className="page-content">
        <section className="pitch-banner fixture-overview">
          <div><StatusBadge status={status} /> <small className="match-type">{fixture.category === 'friendly' ? 'Friendly' : 'Season match'}</small></div>
          <h2>{fixture.title}</h2>
          <p className="attendance-hint">{liveTracking
            ? 'The match starts when the host starts the timer.'
            : 'Scoring opens at kickoff. The first saved action closes signups.'}</p>

          <div className="fixture-facts">
            <span><CalendarDays size={16} /> {dateStr} · {timeStr}</span>
            {fixture.playersPerSide != null && <span>{fixture.playersPerSide} vs {fixture.playersPerSide}</span>}
            {(fixture.venue || fixture.city) && <span><MapPin size={16} />{[fixture.venue, fixture.city].filter(Boolean).join(' · ')}</span>}
          </div>
        </section>

        {canHost && <section className="card fixture-host-card" aria-label="Match controls">
          {liveTracking ? <button type="button" className="btn btn-primary" disabled={pending} onClick={() => saveKickoff('start')}>
            <Play size={17} /> {pending && !callingOff ? 'Starting…' : 'Start timer'}
          </button> : <button type="button" className="btn btn-primary" disabled={pending}
            onClick={() => navigate('record-result', { fixtureId: fixture.id })}><ClipboardList size={17} /> Track Scores</button>}
          <button type="button" className="btn btn-secondary" disabled={pending}
            onClick={() => navigate('edit-fixture', { fixtureId: fixture.id })}><Pencil size={17} /> Edit fixture</button>
        </section>}
        {error && !callingOff && <p className="form-error" role="alert">{error}</p>}
        <FixtureAttendance fixture={fixture} onManageTeams={handleManageTeams} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {currentUser.isAdmin && <button type="button" className="btn admin-danger-button" disabled={pending}
            onClick={() => { setError(''); setCallingOff(true); }}><XCircle size={17} /> Call off match</button>}
          <DeleteFixture fixture={fixture} />
        </div>
      </div>
      {callingOff && <AdminConfirmation title="Call off this match?"
        description="Team selection will close and the community will be notified."
        actionLabel="Call off match" danger busy={pending} error={error}
        onCancel={() => { setCallingOff(false); setError(''); }} onConfirm={() => saveKickoff('cancel')} />}
    </>
  );
}
