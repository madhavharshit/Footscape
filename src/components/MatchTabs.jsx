import { Activity, ChartColumn, UsersRound } from 'lucide-react';
import './MatchTabs.css';

export function MatchTabs({ value, onChange, live = false }) {
  const options = [
    ['stats', 'Stats', ChartColumn],
    ['lineup', 'Lineup', UsersRound],
    ['events', live ? 'Live events' : 'Timeline', Activity],
  ];
  return <div className="match-tabs" role="group" aria-label="Match view" data-view={value}>
    {options.map(([key, label, Icon]) => <button key={key} type="button"
      onClick={() => onChange(key)} aria-pressed={value === key}>
      <Icon size={16} aria-hidden="true" />{label}
    </button>)}
  </div>;
}

export function MatchScore({ score }) {
  return <div className="live-score" aria-live="polite" aria-atomic="true">
    <div><small>Team A</small><strong key={score.a}>{score.a}</strong></div><span>–</span>
    <div><small>Team B</small><strong key={score.b}>{score.b}</strong></div>
  </div>;
}
