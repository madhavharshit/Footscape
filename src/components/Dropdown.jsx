import * as Select from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import './Dropdown.css';

// Radix reserves the empty string for clearing a selection. A prefix lets
// callers use it for an actual option, such as the "All cities" filter.
const encodeValue = value => ':' + value;

export function Dropdown({ id, label, value, options, onChange, className = '', leadingIcon, disabled }) {
  return (
    <Select.Root value={encodeValue(value)} onValueChange={next => onChange(next.slice(1))} disabled={disabled}>
      <Select.Trigger id={id} aria-label={label} className={`dropdown-trigger ${className}`}>
        {leadingIcon}
        <span className="dropdown-value"><Select.Value /></span>
        <Select.Icon asChild><ChevronDown className="dropdown-chevron" size={16} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="dropdown-menu" position="popper" align="start" sideOffset={6} collisionPadding={10}>
          <Select.ScrollUpButton className="dropdown-scroll"><ChevronUp size={16} /></Select.ScrollUpButton>
          <Select.Viewport className="dropdown-options">
            {options.map(option => (
              <Select.Item key={option.value} value={encodeValue(option.value)} disabled={option.disabled} className="dropdown-option">
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator asChild><Check size={16} aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="dropdown-scroll"><ChevronDown size={16} /></Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
