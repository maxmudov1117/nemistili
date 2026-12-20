'use client';

import React from 'react';

const BANDS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;

interface CefrScaleBarProps {
  label: string;
  band: string;
  score: number; // 0 to 100
  confidenceMargin?: number;
  highlight?: boolean;
}

export function CefrScaleBar({
  label,
  band,
  score,
  confidenceMargin,
  highlight = false,
}: CefrScaleBarProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const rangeStart = confidenceMargin ? Math.max(0, clamped - confidenceMargin) : null;
  const rangeEnd = confidenceMargin ? Math.min(100, clamped + confidenceMargin) : null;

  return (
    <div className="stack-xs" style={{ paddingBlock: '0.5rem' }}>
      <div className="row-between">
        <span className="small" style={{ fontWeight: 500 }}>
          {label}
        </span>
        <span className="font-mono small">
          <strong style={{ color: highlight ? 'var(--accent)' : 'var(--ink)' }}>{band}</strong>{' '}
          <span className="muted">
            {clamped}/100{confidenceMargin ? ` (±${confidenceMargin})` : ''}
          </span>
        </span>
      </div>

      <div
        role="meter"
        aria-label={`${label}: ${band}, ${clamped} out of 100`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        style={{
          position: 'relative',
          height: '14px',
          backgroundColor: 'var(--surface-alt)',
          border: '1px solid var(--rule)',
        }}
      >
        {/* CEFR band hairline dividers */}
        {[20, 40, 60, 80].map((pct) => (
          <span
            key={pct}
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: `${pct}%`,
              top: 0,
              bottom: 0,
              width: '1px',
              backgroundColor: 'var(--rule)',
              zIndex: 2,
            }}
          />
        ))}

        {/* Precision solid fill bar */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${clamped}%`,
            backgroundColor: highlight ? 'var(--accent)' : 'var(--ink)',
            zIndex: 1,
          }}
        />

        {/* Confidence interval bracket */}
        {rangeStart !== null && rangeEnd !== null && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: `${rangeStart}%`,
              width: `${rangeEnd - rangeStart}%`,
              top: '-3px',
              bottom: '-3px',
              borderLeft: '2px solid var(--accent)',
              borderRight: '2px solid var(--accent)',
              zIndex: 3,
            }}
          />
        )}
      </div>

      <div
        aria-hidden="true"
        className="font-mono xs muted"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
        }}
      >
        {BANDS.map((b) => (
          <span key={b}>{b}</span>
        ))}
      </div>
    </div>
  );
}
