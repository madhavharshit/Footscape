import { useEffect } from 'react';
import { ArrowDownToLine, ArrowUpRight, Compass, EllipsisVertical, Globe, Share, SquarePlus } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { PublicFrame } from '../showcase/PublicFrame';
import { ShareButton } from '../components/ShareButton';
import './Guides.css';

const guides = [
  {
    id: 'android',
    name: 'Android',
    browser: 'Chrome',
    icon: Globe,
    steps: [
      { icon: Globe, title: 'Open this page in Chrome', instruction: 'If you opened this link in a chat app, copy it and paste it into Chrome.' },
      { icon: EllipsisVertical, title: 'Open the three-dot menu', instruction: <>Choose <strong>Install and create shortcut</strong> or <strong>Add to Home screen</strong>, depending on your Chrome version.</> },
      { icon: ArrowDownToLine, title: 'Tap Install', instruction: 'Follow the prompt, then open Footscape from your home screen or app drawer.' },
    ],
    help: 'https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en',
  },
  {
    id: 'iphone',
    name: 'iPhone',
    browser: 'Safari',
    icon: Compass,
    steps: [
      { icon: Compass, title: 'Open this page in Safari', instruction: 'If this link opened inside another app, copy it and paste it into Safari.' },
      { icon: Share, title: 'Open the Share menu', instruction: <>Tap <strong>Share</strong> in the toolbar. If it’s hidden, open the page menu and choose <strong>Share</strong>.</> },
      { icon: SquarePlus, title: 'Add to Home Screen', instruction: <>Choose <strong>Add to Home Screen</strong>, turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>. If the action is missing, look under <strong>Edit Actions</strong>.</> },
    ],
    help: 'https://support.apple.com/en-az/guide/iphone/iphea86e5236/26/ios/26',
  },
];

function PhonePreview({ guide }) {
  const Action = guide.steps[1].icon;
  return <div className="guide-art" aria-hidden="true">
    <div className="guide-phone">
      <div className="guide-wallpaper">
        <img src="/brand/icon-192.png?v=2" alt="" width="68" height="68" />
        <strong>Footscape</strong>
      </div>
      <div className="guide-sheet" key={guide.id}>
        <Action size={21} />
        <span>{guide.browser}<b>Add to Home Screen</b></span>
        <SquarePlus size={20} />
      </div>
    </div>
  </div>;
}

export function InstallPage({ signedIn }) {
  const { hash } = useLocation();
  const preferred = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'iphone' : 'android';
  const guide = guides.find(item => '#' + item.id === hash) || guides.find(item => item.id === preferred);
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return <PublicFrame signedIn={signedIn} guide install>
    <div className="fs-wrap guide-page install-guide">
      <div className="guide-intro">
        <div className="fs-kicker">Installation guide</div>
        <h1>Install <em>Footscape.</em></h1>
        <p>Add Footscape to your home screen and open your next fixture in a tap.</p>
      </div>
      <PhonePreview guide={guide} />
      <section className="guide-instructions" aria-label="Installation steps">
        <div className="guide-devices" role="group" aria-label="Choose your phone">
          {guides.map(({ id, name, icon: Icon }) => <Link to={'#' + id} key={id}
            aria-current={guide.id === id ? 'page' : undefined}><Icon size={17} />{name}</Link>)}
        </div>
        <div aria-live="polite">
          <ol className="guide-list" key={guide.id}>
            {guide.steps.map(({ icon: Icon, title, instruction }, i) => <li key={title} style={{ '--i': i }}>
              <span className="guide-symbol"><Icon size={20} aria-hidden="true" /></span>
              <div><h2>{title}</h2><p>{instruction}</p></div>
            </li>)}
          </ol>
        </div>
        <div className="guide-actions">
          <ShareButton title="Install Footscape" label="Share this guide" path={`/share/install/${guide.id}/guide/1`} />
          <a className="fs-link" href={guide.help}>{guide.browser} help <ArrowUpRight size={16} /></a>
        </div>
      </section>
    </div>
  </PublicFrame>;
}
