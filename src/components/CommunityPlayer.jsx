import { Link } from 'react-router-dom';
import { Avatar } from './shared';

export function NicknameBadge({ nickname }) {
  return nickname ? <span className="community-nickname">{nickname}</span> : null;
}

export function CommunityPlayerName({ name, nickname }) {
  return <span className="community-player-name">{name}<NicknameBadge nickname={nickname} /></span>;
}

export function PlayerLink({ id, publicProfile = false, ...props }) {
  return <Link {...props} to={'/players/' + id + (publicProfile ? '/public' : '')}
    state={{ fromPlayerLink: true }} />;
}

export function CommunityPlayerLink({ player }) {
  return <PlayerLink className="community-player-link" id={player.id}>
    <Avatar initials={player.initials} />
    <CommunityPlayerName name={player.name} nickname={player.nickname} />
    {player.isGuest && <span className="badge badge-upcoming">Guest</span>}
  </PlayerLink>;
}
