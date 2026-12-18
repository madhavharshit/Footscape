import './LoadingState.css';

function LoadingStatus({ label }) {
  return <div className="loading-status" role="status">
    <span aria-hidden="true" />{label}
  </div>;
}

function Lines() {
  return <div className="skeleton-copy" aria-hidden="true">
    <span className="skeleton" /><span className="skeleton" />
  </div>;
}

function Rows({ count, label }) {
  return Array.from({ length: count }, (_, i) =>
    <div className="skeleton-row card" key={i}>
      <span className="skeleton skeleton-avatar" aria-hidden="true" />
      {i === 0 && label ? <LoadingStatus label={label} /> : <Lines />}
    </div>);
}

export function LoadingState({ layout, label }) {
  switch (layout) {
    case 'admin':
      return <div className="admin-list"><Rows count={3} label={label} /></div>;
    case 'list':
      return <div className="skeleton-stack"><Rows count={4} label={label} /></div>;
    case 'venues':
      return <div className="venue-columns">
        <div className="venue-section">
          <h2 className="section-label">Upcoming matches</h2>
          <div className="card skeleton-panel"><LoadingStatus label={label} /><Lines /></div>
        </div>
        <div className="venue-section">
          <h2 className="section-label">Pitches &amp; venues</h2>
          <div className="skeleton-stack"><Rows count={2} /></div>
        </div>
      </div>;
    case 'profile':
      return <>
        <div className="profile-hero pitch-banner">
          <div className="avatar-xl skeleton" aria-hidden="true" />
          <div><LoadingStatus label={label} /><Lines /></div>
        </div>
        <div className="skeleton-stack" aria-hidden="true">
          <span className="skeleton skeleton-heading" />
          <div className="profile-stat-grid profile-stat-grid-primary">
            {[1, 2, 3].map(i => <div key={i} className="stat-box"><Lines /></div>)}
          </div>
          <div className="card skeleton-panel"><Lines /><Lines /></div>
        </div>
        <div className="skeleton-stack" aria-hidden="true">
          <span className="skeleton skeleton-heading" /><Rows count={3} />
        </div>
      </>;
    case 'match':
      return <>
        <div className="pitch-banner venue-detail-hero">
          <div className="skeleton-stack"><LoadingStatus label={label} /><Lines /></div>
        </div>
        <div className="card skeleton-panel" aria-hidden="true"><Lines /><Lines /></div>
        <span className="skeleton skeleton-action" aria-hidden="true" />
      </>;
  }

  return <div className="loading-state">
    <svg className="pass-map" viewBox="0 0 180 108" fill="none" stroke="currentColor" aria-hidden="true">
      <g opacity=".26">
        <rect x="5" y="5" width="170" height="98" rx="9" />
        <path d="M90 5v98M5 28h23v52H5m170 0h-23V28h23" />
        <circle cx="90" cy="54" r="17" />
      </g>
      <path d="M41 73 86 24 138 69Z" strokeDasharray="3 4" opacity=".5" />
      {[[41,73], [86,24], [138,69]].map(([cx,cy], i) => <g key={cx}>
        <circle cx={cx} cy={cy} r="7" strokeWidth="2" />
        <circle cx={cx} cy={cy} r="9" className="pass-pulse" style={{ animationDelay: i * .84 + 's' }} />
      </g>)}
      <circle className="pass-ball" r="4.5" fill="currentColor" stroke="none" />
    </svg>
    <LoadingStatus label={label} />
  </div>;
}
