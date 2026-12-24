import { ChevronDown } from 'lucide-react';
import './GoalBreakdown.css';

export function GoalToggle({ stats, expanded, onToggle }) {
  return <button className="goal-toggle" type="button" aria-expanded={expanded}
    aria-label={'Goals ' + stats.goals + ', goal breakdown'} onClick={onToggle}>
    Goals <ChevronDown size={14} aria-hidden="true" />
  </button>;
}

export function GoalBreakdown({ stats }) {
  const pens = stats.penaltyGoals ?? 0;
  return <div className="goal-breakdown">
    <span>Normal goals <strong>{stats.goals - pens}</strong></span>
    <span>Penalty goals <strong>{pens}</strong></span>
  </div>;
}
