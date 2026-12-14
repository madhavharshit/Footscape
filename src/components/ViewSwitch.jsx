export function ViewSwitch({ label, options, value, onChange }) {
  return <div className={`auth-tabs view-switch ${value === options[1].value ? 'is-signup' : 'is-login'}`}
    role="group" aria-label={label}>
    <span className="auth-tab-indicator" aria-hidden="true" />
    {options.map(({ value: key, icon: Icon, label: title }) =>
      <button type="button" key={key} aria-pressed={value === key} className={value === key ? 'active' : ''}
        onClick={() => onChange(key)}>
        <Icon size={16} aria-hidden="true" /> {title}
      </button>)}
  </div>;
}
