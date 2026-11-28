"use client";

import React, { useState, useEffect, useRef } from "react";

interface GradeInputProps {
  value?: number;
  onChange: (grade: number | null) => void;
  ariaLabel?: string;
  autoFocus?: boolean;
}

/**
 * Compact integer input (0, or 4..10) for a subject's final grade ("Nota final").
 * Keeps a local draft string so users can type "10" without premature clamping.
 */
export default function GradeInput({ value, onChange, ariaLabel = "Nota final", autoFocus = false }: GradeInputProps) {
  const [draft, setDraft] = useState<string>(value !== undefined ? String(value) : "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value !== undefined ? String(value) : "");
  }, [value]);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [autoFocus]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, "").slice(0, 2);
    setDraft(raw);

    if (raw === "") {
      onChange(null);
      return;
    }

    const num = parseInt(raw, 10);
    if (num === 0 || (num >= 4 && num <= 10)) {
      onChange(num);
    }
  };

  const handleBlur = () => {
    if (draft === "") {
      onChange(null);
      return;
    }
    const num = parseInt(draft, 10);
    if (Number.isNaN(num) || (num !== 0 && (num < 4 || num > 10))) {
      setDraft(value !== undefined ? String(value) : "");
    } else {
      setDraft(String(num));
      onChange(num);
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      maxLength={2}
      className="grade-input"
      placeholder="Nota"
      aria-label={ariaLabel}
      title="Nota final (0, o 4 a 10)"
      value={draft}
      onChange={handleChange}
      onBlur={handleBlur}
      onClick={(e) => e.stopPropagation()}
    />
  );
}
