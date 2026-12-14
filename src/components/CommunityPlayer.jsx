import { Link, useLocation } from 'react-router-dom';
import { Avatar } from './shared';

export function NicknameBadge({ nickname }) {
  return nickname ? <span className="community-nickname">{nickname}</span> : null;
}

export function CommunityPlayerName({ name, nickname }) {
  return <span className="community-player-name">{name}<NicknameBadge nickname={nickname} /></span>;
}

export function CommunityPlayerLink({ player }) {
  const { pathname } = useLocation();
  return <Link className="community-player-link" to={`/players/${player.id}`} state={{ fromFixture: pathname }}>
    <Avatar initials={player.initials} />
    <CommunityPlayerName name={player.name} nickname={player.nickname} />
    {player.isGuest && <span className="badge badge-upcoming">Guest</span>}
  </Link>;
}
