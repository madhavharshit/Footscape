export function LoadingState({ label }) {
  return <div className="loading-state" role="status">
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
    <p>{label}</p>
  </div>;
}
