import { cardLabels } from '../utils/matchRecap';
import './MatchCard.css';

export function CardMark({ type }) {
  return <span className={`match-card-mark match-card-mark--${type}`} aria-hidden="true" />;
}

export function PlayerCardStatus({ type }) {
  if (!type) return null;
  const label = type === 'yellow-and-red' ? 'Yellow card and straight red card' : cardLabels[type];
  return <span className={`match-card-status ${type === 'yellow-card' ? 'is-booked' : 'is-sent-off'}`} title={label}>
    <CardMark type={type} />{type === 'yellow-card' ? 'Booked' : 'Sent off'}
  </span>;
}
