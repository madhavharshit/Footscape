import { Link } from 'react-router-dom';
import { Brand } from '../components/Navigation';

// The image and the passing route share coordinates so the marks follow
// the players even when the panel crops to a different aspect ratio.
export function PitchPlay({ className }) {
  return <svg className={className} viewBox="0 0 720 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <image href="/brand/pitch.webp" width="720" height="480" />
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7">
      <g stroke="white" opacity=".84">
        <path className="auth-pass" strokeDasharray="5 6" d="M325 344 Q342 269 436 230" />
        <path d="M426 228 L436 230 L431 239" />
      </g>
      <g stroke="currentColor">
        <path className="auth-pass" strokeDasharray="5 6" d="M445 205 Q382 114 260 125" />
        <path d="M269 117 L260 125 L270 131" />
        <ellipse cx="460" cy="221" rx="26" ry="19" transform="rotate(-16 460 221)" />
        <ellipse cx="237" cy="130" rx="19" ry="15" transform="rotate(-16 237 130)" />
      </g>
    </g>
  </svg>;
}

export function AuthPitch() {
  return <div className="auth-pitch">
    <PitchPlay className="auth-play" />
    <Link className="auth-brand" to="/" aria-label="Footscape home"><Brand /></Link>
    <div className="auth-slogan" aria-hidden="true">
      <span>The football platform</span>
      Your football,<br /><em>organised.</em>
    </div>
  </div>;
}
