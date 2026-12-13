import { Link } from 'react-router-dom';
import { Brand } from '../components/Navigation';

const privacy = [
  ['Signing in with Google', 'Footscape receives your name, verified email address, and a Google account identifier. We store these to create your account and recognize it on future sign-ins. Footscape uses this information only for account creation and sign-in.'],
  ['Your Footscape activity', 'Footscape stores the account details, community memberships, match participation, and stats needed to run the app. Your display name and stats from public venue matches can appear on public leaderboards and player profiles.'],
  ['Email and hosting', 'If you use email verification or password recovery, our transactional email provider receives your address to deliver the code. Our hosting and database providers process the information needed to run Footscape.'],
];

export function PublicInfoPage({ signedIn = false }) {
  return <main className="entry-layout">
    <div className="entry-image"><Brand /></div>
    <section className="entry-content info-content">
      <header className="entry-title">
        <h1>Privacy policy</h1>
        <p>How Footscape uses your sign-in and match information.</p>
      </header>
      <div className="info-sections">
        {privacy.map(([heading, description]) => <section key={heading} className="card">
          <h2>{heading}</h2>
          <p>{description}</p>
        </section>)}
        <Link className="btn btn-primary" to={signedIn ? '/home' : '/auth'}>{signedIn ? 'Open Footscape' : 'Sign in or create an account'}</Link>
      </div>
      <nav className="auth-public-links" aria-label="Explore Footscape">
        <Link to="/about">About</Link>
        <Link to="/leaderboards">Leaderboards</Link>
        <Link to="/install">Install the app</Link>
      </nav>
    </section>
  </main>;
}
