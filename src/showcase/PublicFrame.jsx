import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpRight, Menu, X } from 'lucide-react';
import { Brand } from '../components/Navigation';
import './showcase.css';
import './motion.css';

function SectionLink({ guide, hash, ...props }) {
  return guide ? <Link to={'/about' + hash} {...props} /> : <a href={hash} {...props} />;
}

function Header({ signedIn, guide, install }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const menu = useRef(null);
  useEffect(() => {
    if (open) menu.current.querySelector('a').focus();
  }, [open]);

  return <header className="fs-header fs-wrap" onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      toggle.current.focus();
    }
  }} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <SectionLink guide={guide} hash="#top" aria-label="Footscape home" onClick={() => setOpen(false)}><Brand /></SectionLink>
    <nav ref={menu} id="fs-menu" aria-label="Explore Footscape" className={open ? 'is-open' : ''} onClick={() => setOpen(false)}>
      <SectionLink guide={guide} hash="#platform">Platform</SectionLink>
      <SectionLink guide={guide} hash="#how">How it works</SectionLink>
      <Link to="/leaderboards">Leaderboards</Link>
      <SectionLink guide={guide} hash="#faq">FAQ</SectionLink>
      {!install && <Link className="fs-mobile-install" to="/install">Get the app</Link>}
    </nav>
    <div className="fs-account">
      <Link to={signedIn ? '/home' : '/auth?mode=login'}>{signedIn ? 'Open app' : 'Sign in'}</Link>
      {install ? <Link to={signedIn ? '/about' : '/auth'} className="fs-button fs-install">
        {signedIn ? 'Platform' : 'Get started'} <ArrowUpRight size={16} />
      </Link> : <Link to="/install" className="fs-button fs-install">Get the app <ArrowDownToLine size={16} /></Link>}
      <button aria-expanded={open} aria-controls="fs-menu" aria-label={open ? 'Close menu' : 'Open menu'} ref={toggle} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </div>
  </header>;
}

export function PublicFrame({ signedIn, guide = false, install = false, children }) {
  return <div className="fs" id="top">
    <Header signedIn={signedIn} guide={guide} install={install} />
    <main>{children}</main>
    <footer className="fs-wrap">
      <Link to="/about" aria-label="About Footscape"><Brand /></Link>
      <Link to="/leaderboards">Leaderboards</Link>
      <Link to="/install">Install</Link>
      <Link to="/privacy">Privacy</Link>
    </footer>
  </div>;
}
