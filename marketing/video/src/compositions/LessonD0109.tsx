import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { loadFont as loadOutfit } from '@remotion/google-fonts/Outfit';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadMono } from '@remotion/google-fonts/IBMPlexMono';
import timing from '../data/d01-09-timing.json';
import { COLORS } from '../theme';
import { BrandFrame } from '../components/BrandFrame';
import { DoychaLogoMark } from '../components/DoychaLogoMark';

const outfit = loadOutfit('normal', { weights: ['700', '800', '900'] });
const inter = loadInter('normal', { weights: ['500', '600', '700', '800'] });
const mono = loadMono('normal', { weights: ['500', '600', '700'] });

interface ClipItem {
  id: string;
  scene: number;
  lang: string;
  file: string;
  text: string;
  subtitle: string;
  durationSec: number;
  durationFrames: number;
  startFrame: number;
  endFrame: number;
}

const CLIPS: ClipItem[] = timing.clips as ClipItem[];
const SCENES = timing.scenes as Record<
  string,
  { startFrame: number; endFrame: number; durationFrames: number; clipIds: string[] }
>;

function getClip(id: string): ClipItem {
  const found = CLIPS.find((c) => c.id === id);
  if (!found) {
    throw new Error(`Missing clip ${id} in timing manifest`);
  }
  return found;
}

const AudioBars: React.FC<{ active: boolean; color: string; count?: number }> = ({
  active,
  color,
  count = 14,
}) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 52 }}>
      {Array.from({ length: count }).map((_, idx) => {
        const wave = active
          ? 0.3 + 0.7 * Math.abs(Math.sin(frame * 0.28 + idx * 0.65))
          : 0.2;
        return (
          <div
            key={idx}
            style={{
              width: 10,
              height: Math.max(10, Math.round(52 * wave)),
              borderRadius: 4,
              backgroundColor: color,
            }}
          />
        );
      })}
    </div>
  );
};

export const LessonD0109: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const activeClip = CLIPS.find((c) => frame >= c.startFrame - 6 && frame <= c.endFrame + 6);
  const currentScene = (() => {
    if (frame < SCENES['2'].startFrame) return 1;
    if (frame < SCENES['3'].startFrame) return 2;
    if (frame < SCENES['4'].startFrame) return 3;
    if (frame < SCENES['5'].startFrame) return 4;
    return 5;
  })();

  const s1 = SCENES['1'];
  const s2 = SCENES['2'];
  const s3 = SCENES['3'];
  const s4 = SCENES['4'];
  const s5 = SCENES['5'];

  const s2WrongClip = getClip('s2_de_wrong');
  const s2UzClip = getClip('s2_uz');
  const s3NormalClip = getClip('s3_de_normal');
  const s3SlowClip = getClip('s3_de_slow');
  const s4DeClip = getClip('s4_de');

  // Animations per scene
  const hookPop = spring({ frame, fps, config: { damping: 14, stiffness: 180 } });
  const hookBadgeTilt = interpolate(Math.sin(frame * 0.14), [-1, 1], [-2.5, 2.5]);

  const s2Local = frame - s2.startFrame;
  const s2CardPop = spring({ frame: s2Local, fps, config: { damping: 14, stiffness: 170 } });
  const s2RevealMeaning = frame >= s2UzClip.startFrame - 4;
  const s2MeaningPop = spring({
    frame: Math.max(0, frame - (s2UzClip.startFrame - 4)),
    fps,
    config: { damping: 15, stiffness: 160 },
  });
  const strikeProgress = interpolate(s2Local, [8, 22], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const s3Local = frame - s3.startFrame;
  const s3CardPop = spring({ frame: s3Local, fps, config: { damping: 14, stiffness: 170 } });
  const isNormalSpeaking = frame >= s3NormalClip.startFrame && frame <= s3NormalClip.endFrame;
  const isSlowSpeaking = frame >= s3SlowClip.startFrame && frame <= s3SlowClip.endFrame;
  const slowLocal = frame - s3SlowClip.startFrame;
  const slowWordIdx = isSlowSpeaking
    ? Math.min(2, Math.floor((slowLocal / Math.max(1, s3SlowClip.durationFrames)) * 3))
    : -1;

  const s4Local = frame - s4.startFrame;
  const s4CardPop = spring({ frame: s4Local, fps, config: { damping: 14, stiffness: 170 } });
  const s4FormulaVisible = frame >= s4DeClip.startFrame - 2;
  const s4FormulaPop = spring({
    frame: Math.max(0, frame - (s4DeClip.startFrame - 2)),
    fps,
    config: { damping: 15, stiffness: 160 },
  });

  const s5Local = frame - s5.startFrame;
  const s5Pop = spring({ frame: s5Local, fps, config: { damping: 14, stiffness: 170 } });

  const sceneTag =
    currentScene === 1
      ? 'FOYDA · 01'
      : currentScene === 2
        ? 'XATO ❌'
        : currentScene === 3
          ? isSlowSpeaking
            ? 'SEKIN · TAKROR'
            : 'TO‘G‘RISI ✅'
          : currentScene === 4
            ? 'YANA MISOL'
            : 'SAQLAB QO‘YING';

  return (
    <BrandFrame
      subtitle={currentScene === 5 ? undefined : activeClip?.subtitle}
      tag={sceneTag}
      darkBg={currentScene === 5}
      fontDisplay={outfit.fontFamily}
      fontBody={inter.fontFamily}
      fontMono={mono.fontFamily}
    >
      {/* Audio Tracks */}
      {CLIPS.map((clip) => (
        <Sequence
          key={clip.id}
          from={clip.startFrame}
          durationInFrames={clip.durationFrames + 6}
          name={`audio-${clip.id}`}
        >
          <Audio src={staticFile(`audio/${clip.file}`)} volume={1} />
        </Sequence>
      ))}
      {timing.hasBgm ? (
        <Audio src={staticFile('audio/bgm.mp3')} volume={0.14} loop />
      ) : null}

      {/* SCENE 1: HOOK (visible immediately at frame 0!) */}
      {currentScene === 1 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 32,
            transform: `scale(${0.94 + 0.06 * hookPop})`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                backgroundColor: COLORS.yellow,
                color: COLORS.navy,
                padding: '12px 22px',
                borderRadius: 6,
                border: `3px solid ${COLORS.navy}`,
                fontFamily: mono.fontFamily,
                fontSize: 26,
                fontWeight: 700,
                transform: `rotate(${hookBadgeTilt}deg)`,
              }}
            >
              <span>NEMIS TILI · A1</span>
            </div>
            <div
              style={{
                fontSize: 52,
                lineHeight: 1,
                transform: `rotate(${-hookBadgeTilt * 1.4}deg)`,
              }}
            >
              🥶
            </div>
          </div>

          <h1
            style={{
              margin: 0,
              fontFamily: outfit.fontFamily,
              fontWeight: 900,
              fontSize: 82,
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
              color: COLORS.navy,
            }}
          >
            «Menga sovuq»ni
          </h1>

          <div
            style={{
              backgroundColor: COLORS.wrong,
              color: '#FFFFFF',
              border: `4px solid ${COLORS.navy}`,
              borderRadius: 8,
              padding: '26px 32px',
              boxShadow: `10px 10px 0px ${COLORS.navy}`,
            }}
          >
            <div
              style={{
                fontFamily: mono.fontFamily,
                fontSize: 24,
                fontWeight: 700,
                opacity: 0.9,
                marginBottom: 8,
              }}
            >
              BUNDAY DEMANG ❌
            </div>
            <div
              style={{
                fontFamily: outfit.fontFamily,
                fontSize: 78,
                fontWeight: 900,
                lineHeight: 1.04,
                letterSpacing: '-0.025em',
              }}
            >
              “Ich bin kalt”
            </div>
          </div>

          <div
            style={{
              fontFamily: inter.fontFamily,
              fontSize: 36,
              fontWeight: 700,
              color: COLORS.ink,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <span
              style={{
                width: 14,
                height: 14,
                borderRadius: 4,
                backgroundColor: COLORS.coral,
                display: 'inline-block',
              }}
            />
            <span>Bitta so‘z — butunlay boshqa ma’no!</span>
          </div>
        </div>
      )}

      {/* SCENE 2: MISTAKE (Xato ❌ + literal meaning reveal) */}
      {currentScene === 2 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 28,
            transform: `translateY(${(1 - s2CardPop) * 32}px)`,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.surface,
              border: `4px solid ${COLORS.wrong}`,
              borderRadius: 8,
              padding: '38px 34px',
              boxShadow: `10px 10px 0px ${COLORS.wrong}`,
              position: 'relative',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 20,
              }}
            >
              <span
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 24,
                  fontWeight: 700,
                  color: COLORS.wrong,
                  backgroundColor: COLORS.wrongTint,
                  padding: '8px 16px',
                  borderRadius: 6,
                }}
              >
                XATO VARIANT
              </span>
              <span style={{ fontSize: 56, lineHeight: 1 }}>❌</span>
            </div>

            <div style={{ position: 'relative', display: 'inline-block' }}>
              <div
                style={{
                  fontFamily: outfit.fontFamily,
                  fontSize: 84,
                  fontWeight: 900,
                  color: COLORS.ink,
                  letterSpacing: '-0.03em',
                }}
              >
                Ich bin kalt
              </div>
              <div
                style={{
                  position: 'absolute',
                  left: -6,
                  top: '52%',
                  height: 10,
                  width: `${strikeProgress * 103}%`,
                  backgroundColor: COLORS.wrong,
                  borderRadius: 4,
                  transform: 'rotate(-2deg)',
                }}
              />
            </div>

            <div style={{ marginTop: 22 }}>
              <AudioBars
                active={frame >= s2WrongClip.startFrame && frame <= s2WrongClip.endFrame}
                color={COLORS.wrong}
                count={12}
              />
            </div>
          </div>

          {s2RevealMeaning && (
            <div
              style={{
                backgroundColor: COLORS.navy,
                color: '#FFFFFF',
                border: `4px solid ${COLORS.navy}`,
                borderRadius: 8,
                padding: '30px 34px',
                boxShadow: `10px 10px 0px ${COLORS.yellow}`,
                transform: `scale(${0.92 + 0.08 * s2MeaningPop})`,
              }}
            >
              <div
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 22,
                  fontWeight: 700,
                  color: COLORS.yellow,
                  marginBottom: 10,
                  letterSpacing: '0.05em',
                }}
              >
                ASL MA’NOSI:
              </div>
              <div
                style={{
                  fontFamily: inter.fontFamily,
                  fontSize: 44,
                  fontWeight: 800,
                  lineHeight: 1.22,
                }}
              >
                «Men sovuqqon, hissiyotsiz odamman» 😐
              </div>
            </div>
          )}
        </div>
      )}

      {/* SCENE 3: CORRECT (Mir ist kalt — normal + slow word highlight) */}
      {currentScene === 3 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 28,
            transform: `translateY(${(1 - s3CardPop) * 32}px)`,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.correctTint,
              border: `4px solid ${COLORS.correct}`,
              borderRadius: 8,
              padding: '40px 34px',
              boxShadow: `10px 10px 0px ${COLORS.correct}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 22,
              }}
            >
              <span
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 24,
                  fontWeight: 700,
                  color: '#FFFFFF',
                  backgroundColor: COLORS.correct,
                  padding: '8px 18px',
                  borderRadius: 6,
                }}
              >
                TO‘G‘RISI
              </span>
              <span style={{ fontSize: 56, lineHeight: 1 }}>✅</span>
            </div>

            {/* Word-by-word highlight during slow repetition */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 16,
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              {['Mir', 'ist', 'kalt'].map((word, idx) => {
                const isHighlighted = slowWordIdx === idx;
                return (
                  <span
                    key={word}
                    style={{
                      fontFamily: outfit.fontFamily,
                      fontSize: 92,
                      fontWeight: 900,
                      letterSpacing: '-0.03em',
                      lineHeight: 1,
                      padding: '8px 18px',
                      borderRadius: 8,
                      backgroundColor: isHighlighted ? COLORS.yellow : 'transparent',
                      color: isHighlighted ? COLORS.navy : COLORS.correct,
                      border: isHighlighted
                        ? `3px solid ${COLORS.navy}`
                        : '3px solid transparent',
                      transform: isHighlighted ? 'scale(1.06)' : 'scale(1)',
                    }}
                  >
                    {word}
                  </span>
                );
              })}
            </div>

            <div
              style={{
                fontFamily: inter.fontFamily,
                fontSize: 36,
                fontWeight: 700,
                color: COLORS.navy,
                marginBottom: 22,
              }}
            >
              = «Menga sovuq» 🥶
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                borderTop: `2px solid rgba(15,81,50,0.2)`,
                paddingTop: 18,
              }}
            >
              <AudioBars
                active={isNormalSpeaking || isSlowSpeaking}
                color={isSlowSpeaking ? COLORS.coral : COLORS.correct}
                count={12}
              />
              <div
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 22,
                  fontWeight: 700,
                  color: isSlowSpeaking ? '#FFFFFF' : COLORS.navy,
                  backgroundColor: isSlowSpeaking ? COLORS.coral : COLORS.yellow,
                  padding: '10px 18px',
                  borderRadius: 6,
                }}
              >
                {isSlowSpeaking
                  ? 'SEKIN · TAKRORLANG'
                  : isNormalSpeaking
                    ? 'ODDIY TEZLIK'
                    : 'DATIV SHAKLI'}
              </div>
            </div>
          </div>

          {/* Dativ mini grammar chip */}
          <div
            style={{
              backgroundColor: COLORS.navy,
              color: '#FFFFFF',
              borderRadius: 8,
              padding: '22px 28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span
              style={{
                fontFamily: mono.fontFamily,
                fontSize: 24,
                fontWeight: 700,
                color: COLORS.yellow,
              }}
            >
              Qoida:
            </span>
            <span
              style={{
                fontFamily: inter.fontFamily,
                fontSize: 31,
                fontWeight: 700,
              }}
            >
              Dativ: Mir + ist + holat
            </span>
          </div>
        </div>
      )}

      {/* SCENE 4: SECOND EXAMPLE (Mir ist warm) */}
      {currentScene === 4 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 28,
            transform: `translateY(${(1 - s4CardPop) * 32}px)`,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.amberTint,
              border: `4px solid ${COLORS.navy}`,
              borderRadius: 8,
              padding: '40px 34px',
              boxShadow: `10px 10px 0px ${COLORS.yellow}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 18,
              }}
            >
              <span
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 24,
                  fontWeight: 700,
                  color: COLORS.navy,
                  backgroundColor: COLORS.yellow,
                  padding: '8px 16px',
                  borderRadius: 6,
                }}
              >
                YANA BITTA MISOL
              </span>
              <span style={{ fontSize: 56, lineHeight: 1 }}>☀️</span>
            </div>

            <div
              style={{
                fontFamily: inter.fontFamily,
                fontSize: 36,
                fontWeight: 700,
                color: COLORS.inkMuted,
                marginBottom: 10,
              }}
            >
              «Menga issiq» deyish uchun:
            </div>

            <div
              style={{
                fontFamily: outfit.fontFamily,
                fontSize: 86,
                fontWeight: 900,
                color: COLORS.correct,
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
                marginBottom: 18,
              }}
            >
              Mir ist warm ✅
            </div>

            <AudioBars
              active={frame >= s4DeClip.startFrame && frame <= s4DeClip.endFrame}
              color={COLORS.amber}
              count={12}
            />
          </div>

          {s4FormulaVisible && (
            <div
              style={{
                backgroundColor: COLORS.surface,
                border: `3px solid ${COLORS.navy}`,
                borderRadius: 8,
                padding: '24px 30px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                transform: `scale(${0.94 + 0.06 * s4FormulaPop})`,
              }}
            >
              <span
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 22,
                  fontWeight: 700,
                  color: COLORS.coral,
                }}
              >
                ESLAB QOLING:
              </span>
              <div
                style={{
                  display: 'flex',
                  gap: 16,
                  flexWrap: 'wrap',
                  fontFamily: inter.fontFamily,
                  fontSize: 30,
                  fontWeight: 800,
                  color: COLORS.navy,
                }}
              >
                <span style={{ backgroundColor: COLORS.correctTint, padding: '8px 16px', borderRadius: 6 }}>
                  Mir ist kalt 🥶
                </span>
                <span style={{ backgroundColor: COLORS.amberTint, padding: '8px 16px', borderRadius: 6 }}>
                  Mir ist warm ☀️
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SCENE 5: CTA + BRAND OUTRO */}
      {currentScene === 5 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 34,
            transform: `scale(${0.92 + 0.08 * s5Pop})`,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.yellow,
              color: COLORS.navy,
              fontFamily: outfit.fontFamily,
              fontWeight: 900,
              fontSize: 52,
              padding: '20px 42px',
              borderRadius: 8,
              border: `4px solid ${COLORS.yellow}`,
            }}
          >
            Saqlab qo‘ying! 🔖
          </div>

          <div style={{ marginTop: 14 }}>
            <DoychaLogoMark size={160} inverted />
          </div>

          <h2
            style={{
              margin: 0,
              fontFamily: outfit.fontFamily,
              fontWeight: 900,
              fontSize: 62,
              lineHeight: 1.12,
              letterSpacing: '-0.025em',
              color: '#FFFFFF',
              maxWidth: 780,
            }}
          >
            Gapirishni{' '}
            <span style={{ color: COLORS.yellow }}>doycha.uz</span> bilan mashq
            qiling
          </h2>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              backgroundColor: COLORS.coral,
              color: '#FFFFFF',
              fontFamily: mono.fontFamily,
              fontSize: 30,
              fontWeight: 700,
              padding: '14px 32px',
              borderRadius: 8,
            }}
          >
            <span>doycha.uz · @doychabot</span>
          </div>
        </div>
      )}
    </BrandFrame>
  );
};
