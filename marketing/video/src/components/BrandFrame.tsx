import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { COLORS, SAFE_ZONE } from '../theme';
import { DoychaLogoMark } from './DoychaLogoMark';

interface BrandFrameProps {
  children: React.ReactNode;
  subtitle?: string;
  tag?: string;
  darkBg?: boolean;
  subtitleFontSize?: number;
  fontDisplay: string;
  fontBody: string;
  fontMono: string;
}

export const BrandFrame: React.FC<BrandFrameProps> = ({
  children,
  subtitle,
  tag = 'FOYDA · 01',
  darkBg = false,
  subtitleFontSize = 28,
  fontDisplay,
  fontBody,
  fontMono,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));

  const bg = darkBg ? COLORS.bgDark : COLORS.bgLight;
  const fg = darkBg ? COLORS.inkLight : COLORS.navy;
  const border = darkBg ? 'rgba(255,255,255,0.16)' : COLORS.rule;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bg,
        fontFamily: fontBody,
        overflow: 'hidden',
      }}
    >
      {/* Subtle animated architectural grid (keeps even transition frames alive) */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          backgroundImage: `linear-gradient(to right, ${
            darkBg ? 'rgba(255,255,255,0.038)' : 'rgba(27,32,74,0.045)'
          } 1px, transparent 1px), linear-gradient(to bottom, ${
            darkBg ? 'rgba(255,255,255,0.038)' : 'rgba(27,32,74,0.045)'
          } 1px, transparent 1px)`,
          backgroundSize: '90px 90px',
          backgroundPosition: `${(frame * 0.4) % 90}px ${(frame * 0.25) % 90}px`,
        }}
      />

      {/* Top progress bar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: 10,
          backgroundColor: darkBg ? 'rgba(255,255,255,0.12)' : 'rgba(27,32,74,0.1)',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${progress * 100}%`,
            backgroundColor: COLORS.coral,
          }}
        />
      </div>

      {/* Persistent Brand Header strictly inside safe-zone (top: 220px, right: 140px) */}
      <div
        style={{
          position: 'absolute',
          top: SAFE_ZONE.top,
          left: SAFE_ZONE.left,
          right: SAFE_ZONE.right,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          paddingBottom: 14,
          borderBottom: `2px solid ${border}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <DoychaLogoMark size={48} inverted={darkBg} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span
              style={{
                fontFamily: fontDisplay,
                fontWeight: 900,
                fontSize: 36,
                lineHeight: 0.95,
                letterSpacing: '-0.03em',
                color: fg,
              }}
            >
              doycha
            </span>
            <span
              style={{
                fontFamily: fontMono,
                fontSize: 18,
                fontWeight: 600,
                color: darkBg ? COLORS.yellow : COLORS.inkMuted,
                letterSpacing: '0.02em',
              }}
            >
              doycha.uz
            </span>
          </div>
        </div>

        <div
          style={{
            fontFamily: fontMono,
            fontSize: 19,
            fontWeight: 700,
            letterSpacing: '0.06em',
            color: darkBg ? COLORS.navy : COLORS.surface,
            backgroundColor: darkBg ? COLORS.yellow : COLORS.navy,
            padding: '9px 16px',
            borderRadius: 6,
          }}
        >
          {tag}
        </div>
      </div>

      {/* Main Content Safe Area: top 315px to bottom 575px (leaves room for subtitle + handle inside 450px bottom safe) */}
      <div
        style={{
          position: 'absolute',
          top: SAFE_ZONE.top + 96,
          left: SAFE_ZONE.left,
          right: SAFE_ZONE.right,
          bottom: SAFE_ZONE.bottom + 140,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        {children}
      </div>

      {/* Single non-duplicating subtitle strictly ABOVE bottom 450px safe-zone */}
      {subtitle ? (
        <div
          style={{
            position: 'absolute',
            left: SAFE_ZONE.left,
            right: SAFE_ZONE.right,
            bottom: SAFE_ZONE.bottom + 42,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              backgroundColor: darkBg ? 'rgba(255,255,255,0.14)' : COLORS.navy,
              color: '#FFFFFF',
              border: `2px solid ${darkBg ? 'rgba(255,255,255,0.24)' : COLORS.navy}`,
              borderRadius: 8,
              padding: '14px 24px',
              fontFamily: fontBody,
              fontSize: subtitleFontSize,
              fontWeight: 700,
              lineHeight: 1.24,
              textAlign: 'center',
              maxWidth: '100%',
            }}
          >
            {subtitle}
          </div>
        </div>
      ) : null}

      {/* Compact persistent handle bar sitting cleanly at bottom: 450px */}
      <div
        style={{
          position: 'absolute',
          left: SAFE_ZONE.left,
          right: SAFE_ZONE.right,
          bottom: SAFE_ZONE.bottom,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTop: `2px solid ${border}`,
          paddingTop: 8,
        }}
      >
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 19,
            fontWeight: 600,
            color: darkBg ? 'rgba(245,243,238,0.82)' : COLORS.inkMuted,
          }}
        >
          doycha.uz
        </span>
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 19,
            fontWeight: 600,
            color: darkBg ? COLORS.yellow : COLORS.coral,
          }}
        >
          @doychabot
        </span>
      </div>
    </AbsoluteFill>
  );
};
