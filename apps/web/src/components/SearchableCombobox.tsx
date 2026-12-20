'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IconX } from './Icons';

export interface ComboboxOption {
  value: string;
  label?: string;
  subLabel?: string;
  badge?: string;
}

interface SearchableComboboxProps {
  value: string;
  onChange: (nextValue: string, selectedOption?: ComboboxOption) => void;
  options: ComboboxOption[];
  placeholder?: string;
  required?: boolean;
  emptyText?: string;
  id?: string;
}

function normalizeVietnamese(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export function SearchableCombobox({
  value,
  onChange,
  options,
  placeholder,
  required,
  emptyText = 'Không có dữ liệu gợi ý phù hợp',
  id,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Close when tapping/clicking outside
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = normalizeVietnamese(value);
    if (!q) return options;
    return options.filter((opt) => {
      const hay = normalizeVietnamese(`${opt.label ?? opt.value} ${opt.subLabel ?? ''}`);
      return hay.includes(q);
    });
  }, [options, value]);

  // When the user opens dropdown while input already equals an exact option,
  // still show all options if they clicked the toggle chevron, or filtered while typing.
  const [showAllOnOpen, setShowAllOnOpen] = useState(false);
  const visibleOptions = showAllOnOpen ? options : filtered;

  useEffect(() => {
    setHighlightIdx(0);
  }, [value, open, showAllOnOpen]);

  const handleSelect = (opt: ComboboxOption) => {
    onChange(opt.value, opt);
    setOpen(false);
    setShowAllOnOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(visibleOptions.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && visibleOptions[highlightIdx]) {
      e.preventDefault();
      handleSelect(visibleOptions[highlightIdx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const hasExactMatch = useMemo(() => {
    const q = normalizeVietnamese(value);
    if (!q) return true;
    return options.some((o) => normalizeVietnamese(o.value) === q);
  }, [options, value]);

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          required={required}
          value={value}
          placeholder={placeholder}
          onFocus={() => {
            setShowAllOnOpen(true);
            setOpen(true);
          }}
          onClick={() => {
            setShowAllOnOpen(true);
            setOpen(true);
          }}
          onChange={(e) => {
            setShowAllOnOpen(false);
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full pl-3 pr-14 py-2 rounded-xl border text-sm"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: open ? 'var(--accent)' : 'var(--border-subtle)',
          }}
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Xóa giá trị"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange('');
                setShowAllOnOpen(true);
                setOpen(true);
                inputRef.current?.focus();
              }}
              className="p-1 rounded-md opacity-65 hover:opacity-100 cursor-pointer"
            >
              <IconX size={14} />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? 'Đóng danh sách' : 'Mở danh sách chọn'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (open) {
                setOpen(false);
              } else {
                setShowAllOnOpen(true);
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
            className="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-1 z-40 rounded-xl border shadow-xl max-h-60 overflow-y-auto py-1"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {visibleOptions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              {emptyText}
            </div>
          ) : (
            visibleOptions.map((opt, idx) => {
              const isSelected = normalizeVietnamese(opt.value) === normalizeVietnamese(value);
              const isHighlighted = idx === highlightIdx;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(opt);
                  }}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  className="w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--accent-soft)'
                      : isHighlighted
                        ? 'var(--bg-subtle)'
                        : 'transparent',
                    color: isSelected ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="font-medium leading-snug break-words">
                      {opt.label ?? opt.value}
                    </div>
                    {opt.subLabel && (
                      <div className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {opt.subLabel}
                      </div>
                    )}
                  </div>
                  {opt.badge && (
                    <span
                      className="text-[11px] px-1.5 py-0.5 rounded-md shrink-0 font-medium"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {opt.badge}
                    </span>
                  )}
                </button>
              );
            })
          )}

          {value.trim() && !hasExactMatch && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setOpen(false);
              }}
              className="w-full px-3 py-2 text-left text-xs font-semibold border-t cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent)',
                backgroundColor: 'var(--bg-subtle)',
              }}
            >
              + Dùng giá trị mới: &ldquo;{value.trim()}&rdquo;
            </button>
          )}
        </div>
      )}
    </div>
  );
}
