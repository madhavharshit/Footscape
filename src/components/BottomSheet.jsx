import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './BottomSheet.css';

export function BottomSheet({ title, onClose, children }) {
  const titleId = useId();
  const dialog = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    const panel = dialog.current;
    const trigger = document.activeElement;
    panel.showModal();
    return () => {
      panel.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  function start(event) {
    if (event.button !== 0 || !event.isPrimary || event.target.closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, y: event.clientY };
  }
  function move(event) {
    if (event.pointerId !== drag.current?.id) return;
    dialog.current.style.translate = '0 ' + Math.max(0, event.clientY - drag.current.y) + 'px';
  }
  function finish(event) {
    if (event.pointerId !== drag.current?.id) return;
    const distance = event.clientY - drag.current.y;
    drag.current = null;
    dialog.current.style.translate = '';
    if (event.type === 'pointerup' && distance > 75) onClose();
  }

  return createPortal(<dialog ref={dialog} className="bottom-sheet" aria-labelledby={titleId}
    onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="sheet-body">
      <header className="sheet-grip" onPointerDown={start} onPointerMove={move}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
        <h2 id={titleId}>{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose}><X size={19} /></button>
      </header>
      {children}
    </div>
  </dialog>, document.body);
}
