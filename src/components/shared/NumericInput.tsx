'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * Number field that behaves the way a cashier expects.
 *
 * A plain `type="number"` bound to a number state cannot show a leading zero
 * and cannot be emptied: `Number('')` is 0, so clearing the box instantly puts
 * a 0 back and the next digit lands after it. This keeps the typed text as the
 * single source of truth, so the field can be empty while typing, an explicit
 * 0 stays a 0, and Arabic-Indic digits (٠١٢…) are accepted because the whole
 * app is Arabic.
 */
const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/g;

export function normalizeDigits(value: string): string {
  return value.replace(ARABIC_INDIC, (d) => {
    const code = d.charCodeAt(0);
    const base = code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - base);
  });
}

export const NumericInput: React.FC<{
  value: number;
  onNumberChange: (n: number) => void;
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  className?: string;
  placeholder?: string;
  id?: string;
  'aria-label'?: string;
  onBlur?: () => void;
}> = ({ value, onNumberChange, min = 0, max = Number.MAX_SAFE_INTEGER, allowDecimal = false, className, placeholder, id, onBlur, ...rest }) => {
  const toText = (n: number) => (Number.isFinite(n) ? String(n) : '');
  const [text, setText] = useState(() => toText(value));
  const focused = useRef(false);

  // Follow outside changes (loading a device, a reset) without fighting the
  // user's own typing while the field has focus.
  useEffect(() => {
    if (focused.current) return;
    if (Number(text || 0) !== value) setText(toText(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (raw: string) => {
    const cleaned = normalizeDigits(raw)
      .replace(allowDecimal ? /[^\d.]/g : /[^\d]/g, '')
      .replace(/(\..*)\./g, '$1');
    setText(cleaned);
    const parsed = cleaned === '' || cleaned === '.' ? min : Number(cleaned);
    const safe = Number.isFinite(parsed) ? parsed : min;
    onNumberChange(Math.max(min, Math.min(max, safe)));
  };

  return (
    <input
      id={id}
      aria-label={rest['aria-label']}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      dir="ltr"
      value={text}
      placeholder={placeholder}
      className={className}
      onFocus={(e) => {
        focused.current = true;
        // The field usually opens on its current value (0 for a fresh drawer
        // count); selecting it means the first digit replaces it instead of
        // landing after a leading zero.
        e.currentTarget.select();
      }}
      onChange={(e) => commit(e.target.value)}
      onBlur={() => {
        focused.current = false;
        const parsed = Number(text === '' ? min : text);
        const safe = Math.max(min, Math.min(max, Number.isFinite(parsed) ? parsed : min));
        setText(String(safe));
        onNumberChange(safe);
        onBlur?.();
      }}
    />
  );
};
