"use client";

import React, { useState, useEffect } from "react";

interface GradeInputProps {
  value?: number;
  onChange: (grade: number | null) => void;
  ariaLabel?: string;
}

/**
 * Compact integer input (4..10) for a subject's final grade ("Nota final").
 * Keeps a local draft string so users can type "10" without premature clamping.
 */
export default function GradeInput({ value, onChange, ariaLabel = "Nota final" }: GradeInputProps) {
  const [draft, setDraft] = useState<string>(value !== undefined ? String(value) : "");

  useEffect(() => {
    setDraft(value !== undefined ? String(value) : "");
  }, [value]);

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
