import React from 'react';
import { AbsoluteFill } from 'remotion';
import { loadFont as loadOutfit } from '@remotion/google-fonts/Outfit';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadMono } from '@remotion/google-fonts/IBMPlexMono';
import { COLORS } from '../theme';
import { DoychaLogoMark } from '../components/DoychaLogoMark';

const outfit = loadOutfit('normal', { weights: ['700', '800', '900'] });
const inter = loadInter('normal', { weights: ['500', '600', '700', '800'] });
const mono = loadMono('normal', { weights: ['600', '700'] });

export interface CoverCardProps {
  badge: string;
  headline: string;
  wrongLabel: string;
  rightLabel: string;
  footerTag?: string;
}

/**
 * Reusable 1080x1920 Reels cover card.
 * Core content stays strictly inside the center 1080x1080 square (y: 420–1500)
 * so nothing is cropped on Instagram's 3x3 profile grid or in Reels feed.
 */
export const CoverCard: React.FC<CoverCardProps> = ({
  badge,
  headline,
  wrongLabel,
  rightLabel,
  footerTag = 'doycha.uz · @doychabot',
}) => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.bgLight,
        fontFamily: inter.fontFamily,
        overflow: 'hidden',
      }}
    >
      {/* Subtle architectural grid background (no gradients) */}
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(27,32,74,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(27,32,74,0.05) 1px, transparent 1px)',
          backgroundSize: '90px 90px',
        }}
      />

      {/* Top & bottom solid brand bars */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 18,
          backgroundColor: COLORS.navy,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 18,
          backgroundColor: COLORS.coral,
        }}
      />

      {/* 1:1 Profile Grid Safe Square (top: 420, height: 1080, width: 1080) */}
      <div
        style={{
          position: 'absolute',
          top: 420,
          left: 0,
          width: 1080,
          height: 1080,
          padding: '64px 72px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          boxSizing: 'border-box',
        }}
      >
        {/* Top Row: Logo + Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <DoychaLogoMark size={68} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span
                style={{
                  fontFamily: outfit.fontFamily,
                  fontWeight: 900,
                  fontSize: 48,
                  lineHeight: 0.95,
                  letterSpacing: '-0.03em',
                  color: COLORS.navy,
                }}
              >
                doycha
              </span>
              <span
                style={{
                  fontFamily: mono.fontFamily,
                  fontWeight: 600,
                  fontSize: 22,
                  color: COLORS.inkMuted,
                }}
              >
                doycha.uz
              </span>
            </div>
          </div>

          <div
            style={{
              backgroundColor: COLORS.yellow,
              color: COLORS.navy,
              border: `3px solid ${COLORS.navy}`,
              borderRadius: 6,
              padding: '12px 22px',
              fontFamily: mono.fontFamily,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: '0.04em',
            }}
          >
            {badge}
          </div>
        </div>

        {/* Center Hero Headline + Contrast Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <h1
            style={{
              margin: 0,
              fontFamily: outfit.fontFamily,
              fontWeight: 900,
              fontSize: 88,
              lineHeight: 1.04,
              letterSpacing: '-0.03em',
              color: COLORS.navy,
            }}
          >
            {headline}
          </h1>

          {/* Wrong card (high contrast white X badge) */}
          <div
            style={{
              backgroundColor: COLORS.wrong,
              color: '#FFFFFF',
              border: `4px solid ${COLORS.navy}`,
              borderRadius: 8,
              padding: '24px 32px',
              boxShadow: `10px 10px 0px ${COLORS.navy}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 20,
            }}
          >
            <span
              style={{
                fontFamily: outfit.fontFamily,
                fontSize: 66,
                fontWeight: 900,
                letterSpacing: '-0.025em',
                textDecoration: 'line-through',
                textDecorationThickness: 7,
                textDecorationColor: '#FFFFFF',
              }}
            >
              {wrongLabel}
            </span>
            <span
              style={{
                width: 66,
                height: 66,
                borderRadius: 8,
                backgroundColor: '#FFFFFF',
                color: COLORS.wrong,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: outfit.fontFamily,
                fontSize: 44,
                fontWeight: 900,
                flexShrink: 0,
              }}
            >
              ✕
            </span>
          </div>

          {/* Right card (high contrast emerald check badge) */}
          <div
            style={{
              backgroundColor: COLORS.correctTint,
              color: COLORS.correct,
              border: `4px solid ${COLORS.correct}`,
              borderRadius: 8,
              padding: '24px 32px',
              boxShadow: `10px 10px 0px ${COLORS.correct}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 20,
            }}
          >
            <span
              style={{
                fontFamily: outfit.fontFamily,
                fontSize: 68,
                fontWeight: 900,
                letterSpacing: '-0.025em',
              }}
            >
              {rightLabel}
            </span>
            <span
              style={{
                width: 66,
                height: 66,
                borderRadius: 8,
                backgroundColor: COLORS.correct,
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: outfit.fontFamily,
                fontSize: 42,
                fontWeight: 900,
                flexShrink: 0,
              }}
            >
              ✓
            </span>
          </div>
        </div>

        {/* Bottom row inside 1:1 grid safe area */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: `3px solid ${COLORS.navy}`,
            paddingTop: 18,
          }}
        >
          <span
            style={{
              fontFamily: inter.fontFamily,
              fontSize: 28,
              fontWeight: 800,
              color: COLORS.navy,
            }}
          >
            Bitta so‘z — boshqa ma’no
          </span>
          <span
            style={{
              fontFamily: mono.fontFamily,
              fontSize: 22,
              fontWeight: 700,
              color: COLORS.coral,
            }}
          >
            {footerTag}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const CoverD0109: React.FC = () => (
  <CoverCard
    badge="NEMIS TILI · A1"
    headline="«Menga sovuq»"
    wrongLabel="Ich bin kalt"
    rightLabel="Mir ist kalt"
    footerTag="@doychabot"
  />
);

export const CoverD0114: React.FC = () => (
  <AbsoluteFill
    style={{
      backgroundColor: COLORS.bgDark,
      fontFamily: inter.fontFamily,
      overflow: 'hidden',
    }}
  >
    <AbsoluteFill
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
        backgroundSize: '90px 90px',
      }}
    />
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 18, backgroundColor: COLORS.yellow }} />
    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 18, backgroundColor: COLORS.coral }} />

    <div
      style={{
        position: 'absolute',
        top: 420,
        left: 0,
        width: 1080,
        height: 1080,
        padding: '64px 72px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <DoychaLogoMark size={68} inverted />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span
              style={{
                fontFamily: outfit.fontFamily,
                fontWeight: 900,
                fontSize: 48,
                lineHeight: 0.95,
                letterSpacing: '-0.03em',
                color: '#FFFFFF',
              }}
            >
              doycha
            </span>
            <span
              style={{
                fontFamily: mono.fontFamily,
                fontWeight: 600,
                fontSize: 22,
                color: COLORS.yellow,
              }}
            >
              doycha.uz
            </span>
          </div>
        </div>
        <div
          style={{
            backgroundColor: COLORS.coral,
            color: '#FFFFFF',
            borderRadius: 6,
            padding: '12px 22px',
            fontFamily: mono.fontFamily,
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: '0.04em',
          }}
        >
          KULGI · NEMIS TILI
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <h1
          style={{
            margin: 0,
            fontFamily: outfit.fontFamily,
            fontWeight: 900,
            fontSize: 84,
            lineHeight: 1.05,
            letterSpacing: '-0.03em',
            color: '#FFFFFF',
          }}
        >
          Kassir «Hallo» dedi…
        </h1>

        <div
          style={{
            backgroundColor: COLORS.yellow,
            color: COLORS.navy,
            borderRadius: 8,
            padding: '24px 32px',
            boxShadow: `10px 10px 0px ${COLORS.coral}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span
            style={{
              fontFamily: mono.fontFamily,
              fontSize: 26,
              fontWeight: 700,
            }}
          >
            BOSHDA:
          </span>
          <span
            style={{
              fontFamily: outfit.fontFamily,
              fontSize: 58,
              fontWeight: 900,
              letterSpacing: '-0.02em',
            }}
          >
            der · die · das
          </span>
        </div>

        <div
          style={{
            backgroundColor: COLORS.correctTint,
            color: COLORS.correct,
            border: `4px solid ${COLORS.correct}`,
            borderRadius: 8,
            padding: '22px 30px',
            boxShadow: `10px 10px 0px ${COLORS.correct}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <span
            style={{
              fontFamily: mono.fontFamily,
              fontSize: 22,
              fontWeight: 700,
              color: COLORS.correct,
            }}
          >
            JAVOB:
          </span>
          <span
            style={{
              fontFamily: outfit.fontFamily,
              fontSize: 46,
              fontWeight: 900,
              letterSpacing: '-0.02em',
            }}
          >
            Hallo! Mit Karte, bitte.
          </span>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTop: '2px solid rgba(255,255,255,0.2)',
          paddingTop: 18,
        }}
      >
        <span
          style={{
            fontFamily: inter.fontFamily,
            fontSize: 28,
            fontWeight: 800,
            color: '#FFFFFF',
          }}
        >
          3 yil o‘qidingiz-a?
        </span>
        <span
          style={{
            fontFamily: mono.fontFamily,
            fontSize: 22,
            fontWeight: 700,
            color: COLORS.yellow,
          }}
        >
          @doychabot
        </span>
      </div>
    </div>
  </AbsoluteFill>
);
