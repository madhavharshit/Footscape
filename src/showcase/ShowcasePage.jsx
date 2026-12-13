import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUpRight, Plus } from 'lucide-react';
import { PublicFrame } from './PublicFrame';
import { MatchBall } from './MatchBall';
import { PlatformDemo } from './PlatformDemo';

const questions = [
  ['Can I play without a team?', 'Yes. Sign in and open Venues to find public matches. Pick a game with space on either side and reserve your spot.'],
  ['How do I invite my teammates?', 'Open your community and share its invite link or code. Players can sign in or create an account from the link before joining.'],
  ['Does it cost anything to join a game?', 'Public matches can be free or paid. Check the listed price before booking. A paid spot is confirmed once payment is captured.'],
  ['Are my private games on the public leaderboard?', 'No. Community results stay in your community standings. Only completed public venue matches count towards the global leaderboard and public player stats.'],
  ['Can I use Footscape on my phone?', <>Yes. Open Footscape in your mobile browser or follow the <Link to="/install">installation guide</Link> to add it to your home screen.</>],
];

export function ShowcasePage({ signedIn }) {
  const start = <Link className="fs-button fs-primary" to={signedIn ? '/home' : '/auth'}>
    {signedIn ? 'Open Footscape' : 'Get started'} <ArrowUpRight size={20} />
  </Link>;

  return <PublicFrame signedIn={signedIn}>
    <section className="fs-hero fs-wrap" aria-labelledby="fs-title">
      <div className="fs-copy">
        <div className="fs-kicker">The football platform</div>
        <h1 id="fs-title">Your football,<br /><em>organised.</em></h1>
        <p>Plan matches with your squad, find games nearby and track every goal, assist and appearance.</p>
        <div className="fs-actions">
          {start}
          <a className="fs-button fs-secondary" href="#platform">Explore platform <ArrowDown size={18} /></a>
        </div>
      </div>
      <MatchBall />
    </section>
    <PlatformDemo />
    <section className="fs-steps" id="how">
      <div className="fs-wrap">
        <div className="fs-kicker">How it works</div>
        <h2>From invite to full-time.</h2>
        <ol>
          <li><h3>Find your game</h3><p>Follow a teammate’s invite, create a community or look for an open match in your city.</p></li>
          <li><h3>Pick a side</h3><p>Check the pitch and kick-off time, then claim your place. The host can see both lineups before matchday.</p></li>
          <li><h3>Follow your season</h3><p>Once the host records the result, revisit the match recap and see how your numbers have changed.</p></li>
        </ol>
      </div>
    </section>
    <section className="fs-wrap fs-split fs-faq" id="faq">
      <div><div className="fs-kicker">FAQ</div><h2>Before kick-off.</h2></div>
      <div>{questions.map(([question, answer]) =>
        <details key={question}><summary>{question}<Plus size={20} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div>
    </section>
    <section className="fs-wrap fs-cta">
      <h2>Ready to play?</h2>
      <div className="fs-actions">{start}<Link to="/install" className="fs-link">Get the app <ArrowRight size={18} /></Link></div>
    </section>
  </PublicFrame>;
}
