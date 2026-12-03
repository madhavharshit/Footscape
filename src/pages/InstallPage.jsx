import { useEffect } from 'react';
import { ArrowDownToLine, ArrowRight, Compass, EllipsisVertical, Globe, House, Share, Smartphone, SquarePlus } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Brand } from '../components/Navigation';
import { ShareButton } from '../components/ShareButton';
import './InstallPage.css';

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

export function InstallPage() {
  const { hash } = useLocation();
  useEffect(() => {
    const guide = document.getElementById(hash.slice(1));
    if (guide) guide.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [hash]);

  return <div className="install-page">
    <header className="install-header">
      <Link to="/" aria-label="Footscape home"><Brand /></Link>
      <Link to="/" className="btn btn-secondary">Open Footscape <ArrowRight size={16} aria-hidden="true" /></Link>
    </header>
    <main className="install-content">
      <section className="install-hero" aria-labelledby="install-title">
        <div className="install-pitch">
          <img src="/brand/icon-192.png?v=2" alt="" width="96" height="96" />
          <span><House size={14} aria-hidden="true" /> Home screen</span>
        </div>
        <div>
          <h1 id="install-title">Install Footscape</h1>
          <p>Add Footscape to your phone’s home screen directly from your browser.</p>
          <nav className="install-jump" aria-label="Jump to your phone’s instructions">
            {guides.map(guide => <a key={guide.id} href={`#${guide.id}`} className="btn btn-secondary"><Smartphone size={16} aria-hidden="true" />{guide.name}</a>)}
          </nav>
        </div>
      </section>
      <div className="install-guides">
        {guides.map(({ id, name, browser, icon: Icon, steps, help }) => <section key={id} id={id} className="card install-guide" aria-labelledby={`install-${id}-title`}>
          <header><span className="install-browser"><Icon size={22} aria-hidden="true" /></span>
            <h2 id={`install-${id}-title`}>{name} <small>· {browser}</small></h2>
          </header>
          <ol>
            {steps.map(({ icon: StepIcon, title, instruction }) => <li key={title}>
              <span className="install-step-icon"><StepIcon size={18} aria-hidden="true" /></span>
              <div><h3>{title}</h3><p>{instruction}</p></div>
            </li>)}
          </ol>
          <a className="install-help" href={help}>{browser} help <ArrowRight size={14} aria-hidden="true" /></a>
        </section>)}
      </div>
      <footer className="install-footer"><ShareButton title="Install Footscape" label="Share this guide" /></footer>
    </main>
  </div>;
}
