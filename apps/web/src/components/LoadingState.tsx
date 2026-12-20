'use client';

import React from 'react';

interface LoadingStateProps {
  label?: string;
  compact?: boolean;
  fullScreen?: boolean;
}

export function LoadingState({
  label = 'Đang tải dữ liệu',
  compact = false,
  fullScreen = false,
}: LoadingStateProps) {
  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2.5 py-8 text-sm font-medium"
        style={{ color: 'var(--text-muted)' }}
      >
        <span
          className="inline-block w-5 h-5 rounded-full border-2 border-current/25 animate-spin shrink-0"
          style={{ borderTopColor: 'var(--accent)' }}
        />
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full flex flex-col items-center justify-center gap-3 ${
        fullScreen ? 'min-h-screen' : 'min-h-[260px] py-12'
      }`}
    >
      <div
        className="w-11 h-11 rounded-full border-[3px] animate-spin"
        style={{
          borderColor: 'var(--border-subtle)',
          borderTopColor: 'var(--accent)',
        }}
      />
      <p className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
        {label}
      </p>
    </div>
  );
}
