import { useRef, useState } from 'react';
import { ClipboardPaste } from 'lucide-react';
import { parseCommunityCode } from '../utils/communityCode';

export function CommunityCodeInput({ value, onChange, disabled, invalid }) {
  const slots = useRef([]);
  const [pasteMessage, setPasteMessage] = useState('');

  function fillCode(text) {
    const code = parseCommunityCode(text);
    if (!code) return false;
    const prefix = Array.from({ length: 3 }, (_, index) => code.prefix[index] ?? '');
    onChange([...prefix, ...code.digits]);
    setPasteMessage('');
    slots.current[6]?.focus();
    return true;
  }

  async function pasteCode() {
    try {
      if (!fillCode(await navigator.clipboard.readText())) {
        setPasteMessage('Copy a complete invite code, then paste it here.');
      }
    } catch {
      slots.current[0]?.focus();
      setPasteMessage('Use your device’s Paste command in any box.');
    }
  }

  function renderSlot(index) {
    const isDigit = index >= 3;
    return <input
      key={index}
      ref={node => { slots.current[index] = node; }}
      className="input-field community-code-slot"
      type="text"
      inputMode={isDigit ? 'numeric' : 'text'}
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      aria-label={isDigit ? `Code digit ${index - 2} of 4` : `Community prefix character ${index + 1} of 3`}
      aria-invalid={invalid || undefined}
      tabIndex={index === 0 || index === 3 ? undefined : -1}
      disabled={disabled}
      value={value[index]}
      onFocus={event => event.currentTarget.select()}
      onPaste={event => {
        const text = event.clipboardData.getData('text');
        if (fillCode(text)) event.preventDefault();
        else if (text.trim().length !== 1) {
          event.preventDefault();
          setPasteMessage('Paste a complete invite code.');
        }
      }}
      onChange={event => {
        const text = event.target.value;
        if (text.length > 2 && fillCode(text)) return;
        const character = text.slice(-1);
        if (character && !(isDigit ? /^[0-9]$/ : /^[a-z0-9]$/i).test(character)) return;
        setPasteMessage('');
        onChange(value.map((item, position) => position === index ? character.toUpperCase() : item));
        if (character) slots.current[index + 1]?.focus();
      }}
      onKeyDown={event => {
        let nextIndex;
        if (!isDigit && event.key === '-') nextIndex = 3;
        if (event.key === 'ArrowLeft' || (event.key === 'Backspace' && !value[index])) nextIndex = index - 1;
        if (event.key === 'ArrowRight') nextIndex = index + 1;
        if (slots.current[nextIndex]) {
          event.preventDefault();
          slots.current[nextIndex].focus();
        }
      }}
    />;
  }

  return <div className="community-code-input" role="group" aria-labelledby="community-code-label"
    aria-describedby={invalid ? 'community-code-hint community-entry-error' : 'community-code-hint'}>
    <div className="community-code-heading">
      <span id="community-code-label">Invite code</span>
      <button type="button" className="btn-ghost" disabled={disabled} onClick={pasteCode}>
        <ClipboardPaste size={16} aria-hidden="true" /> Paste code
      </button>
    </div>
    <div className="community-code-slots">
      {[0, 1, 2].map(renderSlot)}
      <span className="community-code-divider" aria-hidden="true">–</span>
      {[3, 4, 5, 6].map(renderSlot)}
    </div>
    <small id="community-code-hint">Enter the 1–3 character community prefix, then the four digits.</small>
    {pasteMessage && <small role="status">{pasteMessage}</small>}
  </div>;
}
