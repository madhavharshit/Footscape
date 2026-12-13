import { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Check, MapPin, Radio, Shirt, Trophy, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { rankPlayers } from '../utils/communitySeason';

const features = [
  {
    name: 'Communities', icon: UsersRound, title: 'Get the squad together.',
    body: 'Create a private group for your regular games. Share one invite link or code, then keep the fixtures, results and standings with the people who play.',
  },
  {
    name: 'Fixtures', icon: CalendarDays, title: 'Know who’s playing.',
    body: 'Set a time, pitch and player limit. Teammates can pick a side, and latecomers can join the waitlist when the game fills up.',
  },
  {
    name: 'Live scoring', icon: Radio, title: 'Keep score as you play.',
    body: 'Run the clock, log goals and assists, and record cards as they happen. Prefer to put the phone away? Enter the result after full-time.',
  },
  {
    name: 'Leaderboards', icon: Trophy, title: 'See how you stack up.',
    body: 'Compare goals, assists and appearances across your community. Public venue results count towards separate global and city rankings.',
  },
  {
    name: 'Venues', icon: MapPin, title: 'Short a few players?',
    body: 'Find a public match by city or venue. Check the time, price and available places, then choose a side without joining a private group.',
  },
];

const squad = [
  { id: '1', name: 'Aarav S.', goals: 12, assists: 5 },
  { id: '2', name: 'Kabir M.', goals: 10, assists: 8 },
  { id: '3', name: 'Ishaan K.', goals: 8, assists: 11 },
];

function Sample({ feature, next }) {
  const [side, setSide] = useState('');
  const [goals, setGoals] = useState(0);
  const [metric, setMetric] = useState('goals');
  const [venue, setVenue] = useState('');
  const team = side || 'A';
  const players = squad.map(player => player.id === '2' ? { ...player, goals: player.goals + goals } : player);

  switch (feature) {
    case 'Communities':
      return <>
        <h3>Sunday Kickers</h3>
        <p>Private community · 18 members</p>
        <div className="fs-members">{['AS','KM','IK','DJ','+14'].map(member => <span key={member}>{member}</span>)}</div>
        <button className="fs-demo-action" onClick={next}>View next fixture <ArrowRight size={16} /></button>
      </>;
    case 'Fixtures':
      return <>
        <h3>Sunday five-a-side</h3>
        <p>7:00 pm · Green Park Turf</p>
        <div className="fs-options">{['A','B'].map(id =>
          <button key={id} aria-pressed={side === id} onClick={() => setSide(side === id ? '' : id)}>
            <Shirt size={18} /> Team {id} · {side === id ? 5 : 4}/5
          </button>)}</div>
        <button className="fs-demo-action" onClick={next} disabled={!side}>{side ? 'Start sample match' : 'Pick a side to play'} <ArrowRight size={16} /></button>
      </>;
    case 'Live scoring':
      return <>
        <div className="fs-score" aria-live="polite"><span>Team A</span><strong>{2 + (team === 'A' ? goals : 0)} – {1 + (team === 'B' ? goals : 0)}</strong><span>Team B</span></div>
        <p>32′ · Kabir M. plays for Team {team}</p>
        <div className="fs-options">
          <button disabled={goals === 0} onClick={() => setGoals(goals-1)}>Undo</button>
          <button disabled={goals >= 9} onClick={() => setGoals(goals+1)}>+ Goal for Kabir</button>
        </div>
        <button className="fs-demo-action" onClick={next}>See standings <ArrowRight size={16} /></button>
      </>;
    case 'Leaderboards':
      return <>
        <div className="fs-options" role="group" aria-label="Rank players by">
          {['goals','assists'].map(item => <button key={item} aria-pressed={metric === item} onClick={() => setMetric(item)}>{item === 'goals' ? 'Goals' : 'Assists'}</button>)}
        </div>
        <ol aria-live="polite">{rankPlayers(players, metric).map(player => <li key={player.id}><span>{player.rank}</span>{player.name}<b>{player[metric]}</b></li>)}</ol>
      </>;
    case 'Venues':
      return <>
        <h3>Friday night football</h3>
        <p>8:30 pm · City Arena, Delhi · Free</p>
        <div className="fs-options">{['A','B'].map(id => <button key={id} aria-pressed={venue === id} onClick={() => setVenue(venue === id ? '' : id)}>
          <Shirt size={18} /> Team {id}
        </button>)}</div>
        <p role="status">{venue ? <><Check size={16} /> Sample spot reserved on Team {venue}</> : 'Choose a side to try a booking.'}</p>
      </>;
  }
}

export function PlatformDemo() {
  const [index, setIndex] = useState(0);
  const { name, title, body } = features[index];
  const next = () => setIndex((index+1) % features.length);
  return <section id="platform" aria-label="Explore the platform">
    <div className="fs-rail">
      <div className="fs-wrap" role="group" aria-label="Features">
        {features.map(({ name: label, icon: Icon }, i) =>
          <button key={label} aria-pressed={index === i} onClick={() => {
            setIndex(i);
            document.getElementById('platform').scrollIntoView();
          }}><Icon aria-hidden="true" />{label}</button>)}
      </div>
    </div>
    <div className="fs-wrap fs-split fs-demo">
      <div aria-live="polite">
        <div className="fs-kicker">Platform tour / 0{index+1}</div>
        <h2>{title}</h2>
        <p>{body}</p>
        {name === 'Leaderboards' && <Link className="fs-link" to="/leaderboards">Open leaderboards <ArrowRight size={16} /></Link>}
        <div className="fs-arrows">
          <button aria-label="Previous feature" onClick={() => setIndex((index+features.length-1) % features.length)}><ArrowLeft /></button>
          <button aria-label="Next feature" onClick={next}><ArrowRight /></button>
        </div>
      </div>
      <div className="fs-preview">
        <div className="fs-sample">
          <div className="fs-sample-head"><span>{name}</span> Interactive demo</div>
          <Sample feature={name} next={next} />
        </div>
      </div>
    </div>
  </section>;
}
