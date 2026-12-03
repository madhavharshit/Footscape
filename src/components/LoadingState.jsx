export function LoadingState({ label }) {
  return <div className="loading-state" role="status">
    <p>{label}</p>
    <div className="loading-state-bars" aria-hidden="true"><span /><span /><span /></div>
  </div>;
}
