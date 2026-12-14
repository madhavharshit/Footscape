import { Link, useLocation } from 'react-router-dom';
import { House, UsersRound, MapPin, Trophy, UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';

const destinations = [
  { path: 'home', label: 'Home', icon: House },
  { path: 'community', label: 'Community', icon: UsersRound },
  { path: 'venues', label: 'Venues', icon: MapPin },
  { path: 'leaderboards', label: 'Leaderboards', icon: Trophy },
  { path: 'profile', label: 'Profile', icon: UserRound },
];

export function BrandMark() {
  return <img src="/brand/mark.webp?v=4" alt="" width="38" height="38" />;
}

export function Brand() {
  return <span className="brand-lockup"><BrandMark />Footscape</span>;
}

export function Navigation() {
  const { pathname } = useLocation();
  const { currentUser } = useApp();
  const segment = pathname.split('/')[1];
  const active = ({
    fixtures: 'home',
    players: pathname.endsWith('/public') ? 'leaderboards' : 'community',
    admin: 'profile',
  })[segment] || segment;
  return <header className="app-navigation">
    <div className="navigation-inner">
      <Link className="app-brand" to="/home" aria-label="Footscape home"><Brand /></Link>
      <nav aria-label="Main navigation">
        {destinations.map(({ path, label, icon: Icon }) => <Link key={path} to={`/${path}`}
          aria-current={active === path ? 'page' : undefined} className="destination">
          <Icon size={20} aria-hidden="true" /><span>{label}</span>
        </Link>)}
      </nav>
      <Link to="/profile" className="app-account" aria-label="Your profile" aria-current={active === 'profile' ? 'page' : undefined}><span className="avatar">{currentUser.initials}</span><span>{currentUser.name}</span></Link>
    </div>
  </header>;
}
