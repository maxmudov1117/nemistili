'use client';

import React from 'react';
import { PersonaAvatar } from './PersonaAvatar';

export type StageState = 'idle' | 'speaking' | 'listening' | 'thinking';
export type PersonaEmotion =
  | 'happy'
  | 'excited'
  | 'curious'
  | 'caring'
  | 'strict'
  | 'proud'
  | 'thinking';

interface AnimatedPersonaStageProps {
  personaId: string;
  personaName: string;
  roleLabel: string;
  voiceGender: 'male' | 'female';
  voiceMaleLabel: string;
  voiceFemaleLabel: string;
  stageState: StageState;
  emotion?: PersonaEmotion | string;
  themeColor: string;
  tintColor: string;
  elapsedSec: number;
  timerLabel: string;
  statusLabel: string;
  showTimer?: boolean;
  micLevel?: number;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Original Sprachwerk AI Audio-Orb + Editorial Portrait stage.
 * Zero Tailwind dependency; uses semantic .sw-orb-* classes in globals.css.
 */
export function AnimatedPersonaStage({
  personaId,
  personaName,
  roleLabel,
  voiceGender,
  voiceMaleLabel,
  voiceFemaleLabel,
  stageState,
  themeColor,
  tintColor,
  elapsedSec,
  timerLabel,
  statusLabel,
  showTimer = true,
  micLevel = 0,
}: AnimatedPersonaStageProps) {
  const isSpeaking = stageState === 'speaking';
  const isListening = stageState === 'listening';
  const isThinking = stageState === 'thinking';

  const clampedMic = Math.max(0, Math.min(1, micLevel));
  const micScale = (1 + Math.min(0.18, clampedMic * 0.65)).toFixed(3);
  const orbAccent = isListening ? '#10B981' : themeColor;
  const stateClass = isSpeaking
    ? 'is-speaking'
    : isListening
    ? 'is-listening'
    : isThinking
    ? 'is-thinking'
    : '';

  return (
    <div
      className="sw-stage-wrap"
      style={
        {
          ['--persona-color' as string]: themeColor,
          ['--orb-accent' as string]: orbAccent,
          ['--mic-scale' as string]: micScale,
        } as React.CSSProperties
      }
    >
      <div className="sw-orb-stage">
        <div className={`sw-orb-aura ${stateClass}`} aria-hidden="true" />
        <div className={`sw-orb-wave ${stateClass}`} aria-hidden="true" />
        <div className={`sw-orb-wave-2 ${stateClass}`} aria-hidden="true" />
        <div className={`sw-orb-ring-spin ${stateClass}`} aria-hidden="true" />

        <div
          role="img"
          aria-label={`${personaName} AI portrait`}
          className={`sw-orb-core ${stateClass}`}
          style={{
            boxShadow: isSpeaking
              ? `0 18px 44px ${themeColor}42, 0 0 0 3px ${themeColor}22`
              : isListening
              ? '0 16px 40px rgba(16, 185, 129, 0.28), 0 0 0 3px rgba(16, 185, 129, 0.16)'
              : `0 14px 36px ${themeColor}26`,
          }}
        >
          <PersonaAvatar
            avatarKey={personaId}
            name={personaName}
            size={136}
            accentColor={themeColor}
            tintColor={tintColor}
            ringless
          />
        </div>
      </div>

      {/* 7-bar minimal audio equalizer (replaces pill 4-dots) */}
      <div className={`sw-orb-eq ${stateClass}`} aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
          const boost = isListening && clampedMic > 0.02
            ? 0.45 + Math.min(0.8, clampedMic * 2.2) * (1 - Math.abs(idx - 3) * 0.18)
            : undefined;
          return (
            <span
              key={idx}
              className="sw-orb-eq-bar"
              style={
                boost != null
                  ? { transform: `scaleY(${boost.toFixed(2)})` }
                  : undefined
              }
            />
          );
        })}
      </div>

      <h2
        className="font-serif"
        style={{ fontSize: '1.7rem', fontWeight: 800, color: 'var(--ink)', lineHeight: 1.15 }}
      >
        <span style={{ color: themeColor }}>{personaName}</span>{' '}
        <span style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
          · {roleLabel}
        </span>
      </h2>

      <span
        className="font-mono"
        style={{
          fontSize: '0.72rem',
          fontWeight: 700,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: 'var(--ink-muted)',
        }}
      >
        {voiceGender === 'female' ? voiceFemaleLabel : voiceMaleLabel}
      </span>

      <span
        style={{
          fontSize: '0.92rem',
          fontWeight: 700,
          color: isSpeaking ? '#E11D48' : isListening ? '#059669' : isThinking ? themeColor : 'var(--ink-muted)',
        }}
      >
        {statusLabel}
      </span>

      {showTimer && (
        <div className="sw-stage-timer-pill" style={{ marginTop: '0.2rem' }}>
          <span
            className="sw-stage-live-dot"
            style={{
              backgroundColor: isSpeaking || isListening ? '#E11D48' : themeColor,
            }}
            aria-hidden="true"
          />
          <span>
            {timerLabel}: {formatTimer(elapsedSec)}
          </span>
        </div>
      )}
    </div>
  );
}
