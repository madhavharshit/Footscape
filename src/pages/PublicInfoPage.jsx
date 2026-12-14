import { Link } from 'react-router-dom';
import { ArrowUpRight, Fingerprint, Mail, Share2, UsersRound } from 'lucide-react';
import { PublicFrame } from '../showcase/PublicFrame';
import './Guides.css';

const privacy = [
  ['google', Fingerprint, 'Signing in with Google', 'Footscape receives your name, verified email address, and a Google account identifier. We store these to create your account and recognize it on future sign-ins. Footscape uses this information only for account creation and sign-in.'],
  ['activity', UsersRound, 'Your Footscape activity', 'Footscape stores the account details, community memberships, match participation, and stats needed to run the app. For Player of the Match, we store your selection with your account so you can change it. Community members see totals and winners. Your display name and stats from public venue matches can appear on public leaderboards and player profiles.'],
  ['sharing', Share2, 'Links and posters', 'Invite previews show the community name and member and match counts. Anyone with a shared match link can follow kickoff details, the venue, live scores and the final recap without signing in. They can see the community name, short lineup names, player stats, goals, cards and the confirmed Player of the Match. Signed-in viewers can vote for Player of the Match without joining the community. Only share these links with people you want to have access. Messaging apps may cache previews. Downloadable posters are made on your device and can include the lineup and player stats.'],
  ['hosting', Mail, 'Email and hosting', 'If you use email verification or password recovery, our transactional email provider receives your address to deliver the code. Our hosting and database providers process the information needed to run Footscape.'],
];

export function PublicInfoPage({ signedIn = false }) {
  return <PublicFrame signedIn={signedIn} guide>
    <div className="fs-wrap guide-page privacy-guide">
      <div className="guide-intro">
        <div className="fs-kicker">Your data</div>
        <h1>Privacy <em>policy.</em></h1>
        <p>How Footscape uses your sign-in and match information.</p>
        <div className="privacy-index">
          {privacy.map(([id, , title], i) => <a key={id} href={'#' + id}>
            <span>0{i+1}</span>{title}<ArrowUpRight size={16} />
          </a>)}
        </div>
      </div>
      <div className="privacy-details">
        {privacy.map(([id, Icon, heading, description], i) => <section key={id} id={id} style={{ '--i': i }}>
          <span className="guide-symbol"><Icon size={22} aria-hidden="true" /></span>
          <h2>{heading}</h2>
          <p>{description}</p>
        </section>)}
        <Link className="fs-button fs-primary" to={signedIn ? '/home' : '/auth'}>
          {signedIn ? 'Open Footscape' : 'Sign in or create an account'} <ArrowUpRight size={18} />
        </Link>
      </div>
    </div>
  </PublicFrame>;
}
