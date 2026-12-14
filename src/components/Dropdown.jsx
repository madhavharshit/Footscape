import { useCallback, useState } from 'react';
import * as Select from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp, Clock3, MapPin, UsersRound } from 'lucide-react';
import './Dropdown.css';

// Radix reserves the empty string for clearing a selection. A prefix lets
// callers use it for an actual option, such as the "All cities" filter.
const encodeValue = value => ':' + value;

export function Dropdown({ id, label, value, options, onChange, className = '', leadingIcon, disabled }) {
  const [container, setContainer] = useState(null);
  const attach = useCallback(node => {
    if (node) setContainer(node.closest('dialog'));
  }, []);
  const Icon = { 'field-city': MapPin, 'field-duration': Clock3, 'field-format': UsersRound }[id];
  return (
    <Select.Root value={encodeValue(value)} onValueChange={next => onChange(next.slice(1))} disabled={disabled}>
      <Select.Trigger ref={attach} id={id} aria-label={label} className={`dropdown-trigger ${className}`}>
        {leadingIcon || (Icon && <Icon className="dropdown-leading-icon" size={17} aria-hidden="true" />)}
        <span className="dropdown-value"><Select.Value /></span>
        <Select.Icon asChild><ChevronDown className="dropdown-chevron" size={16} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal container={container}>
        <Select.Content className="dropdown-menu" position="popper" align="start" sideOffset={6} collisionPadding={12}>
          <Select.ScrollUpButton className="dropdown-scroll"><ChevronUp size={16} /></Select.ScrollUpButton>
          <Select.Viewport className="dropdown-options">
            {options.map(option => (
              <Select.Item key={option.value} value={encodeValue(option.value)} disabled={option.disabled} className="dropdown-option" data-team={option.team}>
                {option.team && <i aria-hidden="true" />}
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator asChild><span className="dropdown-tick"><Check size={13} strokeWidth={3} aria-hidden="true" /></span></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="dropdown-scroll"><ChevronDown size={16} /></Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
