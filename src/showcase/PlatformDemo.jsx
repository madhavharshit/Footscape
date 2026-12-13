import { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Check, MapPin, Radio, RotateCcw, Shirt, Trophy, UsersRound } from 'lucide-react';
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

const positions = [[20, 50], [62, 24], [62, 76], [96, 52]];

function Pitch({ side, shot }) {
  return <svg viewBox="0 0 300 100" className="tour-pitch" aria-hidden="true">
    <g stroke="currentColor" strokeWidth="1" fill="none">
      <rect x="7" y="4" width="286" height="92" rx="3" />
      <path d="M150 4v92M7 19h30v62H7m286 0h-30V19h30M7 39H2v22h5m286 0h5V39h-5" />
      <circle cx="150" cy="50" r="21" />
    </g>
    {['A', 'B'].map(id => <g key={id} transform={id === 'B' ? 'translate(300 0) scale(-1 1)' : undefined}
      fill={id === 'A' ? 'var(--lime)' : '#98ccff'}>
      {positions.map(([x,y]) => <circle key={y} cx={x} cy={y} r="4.5" />)}
      <circle cx="122" cy="32" r="6" fill="none" stroke="currentColor" strokeDasharray="3 2" />
      {side === id && <circle className="tour-player" cx="122" cy="32" r="6" />}
    </g>)}
    {shot && <g key={shot} className="tour-shot" transform={side === 'B' ? 'translate(300 0) scale(-1 1)' : undefined}>
      <path d="M122 32 Q220 -9 294 50" pathLength="1" fill="none" stroke="white" strokeWidth="1.7" />
      <circle className="tour-ball" r="4.5" fill="white" />
      <circle className="tour-net" cx="294" cy="50" r="13" stroke="var(--lime)" strokeWidth="3" fill="none" />
    </g>}
  </svg>;
}

function TeamPicker({ side, choose, capacity = false }) {
  return <div className="fs-options">{['A','B'].map(id =>
    <button key={id} aria-pressed={side === id} onClick={() => choose(side === id ? '' : id)}>
      <Shirt size={18} /> Team {id}{capacity && ` · ${side === id ? 5 : 4}/5`}
    </button>)}</div>;
}

function Standings({ goals }) {
  const [metric, setMetric] = useState('goals');
  const players = squad.map(player => player.id === '2' ? { ...player, goals: player.goals + goals } : player);
  const ranked = rankPlayers(players, metric);
  return <>
    <div className="fs-options" role="group" aria-label="Rank players by">
      {['goals','assists'].map(item => <button key={item} aria-pressed={metric === item} onClick={() => setMetric(item)}>{item === 'goals' ? 'Goals' : 'Assists'}</button>)}
    </div>
    <ol className="tour-ranks" aria-live="polite">{ranked.map((player, index) =>
      <li key={player.id} style={{ '--row': index, '--total': player[metric] / ranked[0][metric] }}>
        <span>{player.rank}</span>{player.name}<b key={metric}>{player[metric]}</b>
      </li>)}</ol>
  </>;
}

function Sample({ index, next, restart }) {
  const [side, setSide] = useState('');
  const [goals, setGoals] = useState(0);
  const [scored, setScored] = useState(false);
  const [venue, setVenue] = useState('');
  const team = side || 'A';
  const panels = [
    <>
      <h3>Sunday Kickers</h3>
      <p>Private community · 18 members</p>
      <div className="fs-members">{['AS','KM','IK','DJ','+14'].map((member,i) =>
        <span key={member} style={{ '--i': i }}>{member}</span>)}</div>
      <button className="fs-demo-action" onClick={next}>View next fixture <ArrowRight size={16} /></button>
    </>,
    <>
      <h3>Sunday five-a-side</h3>
      <p>7:00 pm · Green Park Turf</p>
      <Pitch side={side} />
      <TeamPicker side={side} capacity choose={value => { setSide(value); setGoals(0); setScored(false); }} />
      <button className="fs-demo-action" onClick={next} disabled={!side}>{side ? 'Start sample match' : 'Pick a side to play'} <ArrowRight size={16} /></button>
    </>,
    <>
      <div className="fs-score" aria-live="polite"><span>Team A</span>
        <strong key={goals} className={scored ? 'tour-scored' : ''}>{2 + (team === 'A' ? goals : 0)} – {1 + (team === 'B' ? goals : 0)}</strong>
        <span>Team B</span>
      </div>
      <Pitch side={team} shot={scored ? goals : null} />
      <p>32′ · Kabir M. plays for Team {team}</p>
      <div className="fs-options">
        <button disabled={goals === 0} onClick={() => { setScored(false); setGoals(goals-1); }}>Undo</button>
        <button disabled={goals >= 9} onClick={() => { setScored(true); setGoals(goals+1); }}>+ Goal for Kabir</button>
      </div>
      <button className="fs-demo-action" onClick={next}>See standings <ArrowRight size={16} /></button>
    </>,
    <>
      <Standings goals={goals} />
      <button className="fs-demo-action" onClick={next}>Try a venue booking <ArrowRight size={16} /></button>
    </>,
    <>
      <h3>Friday night football</h3>
      <p>8:30 pm · City Arena, Delhi · Free</p>
      <TeamPicker side={venue} choose={setVenue} />
      <p role="status" className="tour-booking" key={venue}>{venue ? <><Check size={16} /> Sample spot reserved on Team {venue}</> : 'Choose a side to try a booking.'}</p>
      <button className="fs-demo-action" onClick={restart}>Restart demo <RotateCcw size={16} /></button>
    </>,
  ];

  // Stack the screens in a single grid cell. The tallest screen sets a
  // stable stage height and the previous one can finish its exit animation.
  return <div className="tour-stack">{panels.map((panel, i) =>
    <div key={features[i].name} className="tour-panel" style={{ '--offset': Math.sign(i-index) }}
      inert={index !== i} aria-hidden={index !== i}>{panel}</div>)}</div>;
}

export function PlatformDemo() {
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const next = () => setIndex((index+1) % features.length);
  const step = () => {
    next();
    document.getElementById('tour-screen').focus({ preventScroll: true });
  };
  return <section id="platform" aria-label="Explore the platform" style={{ '--step': index }}>
    <div className="fs-rail">
      <div className="fs-wrap" role="group" aria-label="Features">
        {features.map(({ name, icon: Icon }, i) =>
          <button key={name} aria-pressed={index === i} onClick={() => {
            setIndex(i);
            const section = document.getElementById('platform');
            if (section.getBoundingClientRect().top > 50) section.scrollIntoView();
          }}><Icon aria-hidden="true" />{name}</button>)}
      </div>
    </div>
    <div className="fs-wrap fs-split fs-demo">
      <div>
        <div className="fs-kicker">Platform tour / 0{index+1}</div>
        <div className="tour-stack" aria-live="polite">
          {features.map(({ name, title, body }, i) => <div key={name} className="tour-copy" inert={index !== i}
            aria-hidden={index !== i} style={{ '--offset': Math.sign(i-index) }}>
            <h2>{title}</h2>
            <p>{body}</p>
            {name === 'Leaderboards' && <Link className="fs-link" to="/leaderboards">Open leaderboards <ArrowRight size={16} /></Link>}
          </div>)}
        </div>
        <div className="fs-arrows">
          <button aria-label="Previous feature" onClick={() => setIndex((index+features.length-1) % features.length)}><ArrowLeft /></button>
          <button aria-label="Next feature" onClick={next}><ArrowRight /></button>
        </div>
      </div>
      <div className="fs-preview">
        <div className="fs-sample" id="tour-screen" tabIndex={-1} role="group" aria-label={features[index].name}>
          <div className="fs-sample-head"><span key={index}>{features[index].name}</span> Interactive demo</div>
          <Sample key={run} index={index} next={step} restart={() => { setRun(run + 1); step(); }} />
        </div>
      </div>
    </div>
  </section>;
}
