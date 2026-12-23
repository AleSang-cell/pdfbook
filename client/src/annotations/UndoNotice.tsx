import { useEffect, useEffectEvent, useState } from 'react';

const DURATION = 8000;

interface UndoNoticeProps {
  message: string;
  onUndo: () => void;
  onExpire: () => void;
}

/** Desaparece solo, salvo que tenga el mouse o el foco encima. */
export function UndoNotice({ message, onUndo, onExpire }: UndoNoticeProps) {
  const [hasMouse, setHasMouse] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const isHeld = hasMouse || hasFocus;

  const expire = useEffectEvent(onExpire);
  useEffect(() => {
    if (isHeld) return;
    const timer = setTimeout(() => expire(), DURATION);
    return () => clearTimeout(timer);
  }, [isHeld]);

  return (
    <div
      className="reader-alert"
      role="status"
      onMouseEnter={() => setHasMouse(true)}
      onMouseLeave={() => setHasMouse(false)}
      onFocus={() => setHasFocus(true)}
      onBlur={() => setHasFocus(false)}
    >
      <p>{message}</p>
      <button className="button" type="button" onClick={onUndo}>
        Deshacer
      </button>
    </div>
  );
}
