import React from 'react';
import {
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
import timing from '../data/d01-14-timing.json';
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
    throw new Error(`Missing clip ${id} in d01-14 timing manifest`);
  }
  return found;
}

const ORBIT_PILLS: Array<{ label: string; bg: string; color: string; radius: number; offsetDeg: number }> = [
  { label: 'der', bg: COLORS.yellow, color: COLORS.navy, radius: 255, offsetDeg: 0 },
  { label: 'die', bg: COLORS.coral, color: '#FFFFFF', radius: 255, offsetDeg: 120 },
  { label: 'das', bg: COLORS.surface, color: COLORS.navy, radius: 255, offsetDeg: 240 },
  { label: 'Dativ', bg: COLORS.correctTint, color: COLORS.correct, radius: 165, offsetDeg: 60 },
  { label: 'Akkusativ', bg: COLORS.wrongTint, color: COLORS.wrong, radius: 165, offsetDeg: 180 },
  { label: 'Perfekt', bg: COLORS.amberTint, color: COLORS.amber, radius: 165, offsetDeg: 300 },
];

const AudioBars: React.FC<{ active: boolean; color: string; count?: number }> = ({
  active,
  color,
  count = 14,
}) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, height: 42 }}>
      {Array.from({ length: count }).map((_, idx) => {
        const wave = active
          ? 0.28 + 0.72 * Math.abs(Math.sin(frame * 0.34 + idx * 0.6))
          : 0.2 + 0.1 * Math.abs(Math.sin(frame * 0.12 + idx));
        return (
          <div
            key={idx}
            style={{
              width: 9,
              height: Math.max(8, Math.round(42 * wave)),
              borderRadius: 4,
              backgroundColor: color,
            }}
          />
        );
      })}
    </div>
  );
};

export const SkitD0114: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const activeClip = CLIPS.find((c) => frame >= c.startFrame - 3 && frame <= c.endFrame + 3);
  const currentScene = (() => {
    if (frame < SCENES['2'].startFrame) return 1;
    if (frame < SCENES['3'].startFrame) return 2;
    if (frame < SCENES['4'].startFrame) return 3;
    if (frame < SCENES['5'].startFrame) return 4;
    if (frame < SCENES['6'].startFrame) return 5;
    return 6;
  })();

  const s2 = SCENES['2'];
  const s3 = SCENES['3'];
  const s4 = SCENES['4'];
  const s5 = SCENES['5'];
  const s6 = SCENES['6'];

  const s2UzClip = getClip('s2_uz');
  const s4UzClip = getClip('s4_uz');
  const s4TschussClip = getClip('s4_de_tschuss');
  const s5DeTipClip = getClip('s5_de_tip');

  // Continuous gentle pulse so zero frames are static > 2s
  const microFloat = Math.sin(frame * 0.14) * 5;

  // Scene 1: instant motion at frame 0, first visual change at frame 30 (1.0s <= 1.5s)
  const hookPop = spring({ frame, fps, config: { damping: 13, stiffness: 200 } });
  const halloIn = frame >= 28;
  const halloPop = spring({
    frame: Math.max(0, frame - 28),
    fps,
    config: { damping: 12, stiffness: 210 },
  });

  // Scene 2: freeze
  const s2Local = frame - s2.startFrame;
  const s2CardPop = spring({ frame: s2Local, fps, config: { damping: 14, stiffness: 185 } });
  const s2FreezeVisible = frame >= s2UzClip.startFrame - 6;
  const s2FreezePop = spring({
    frame: Math.max(0, frame - (s2UzClip.startFrame - 6)),
    fps,
    config: { damping: 14, stiffness: 185 },
  });
  const blinkOn = Math.floor(frame / 8) % 2 === 0;

  // Scene 3: spinning grammar orbit
  const s3Local = frame - s3.startFrame;
  const s3Pop = spring({ frame: s3Local, fps, config: { damping: 14, stiffness: 180 } });
  const orbitAngleDeg = s3Local * 4.2;

  // Scene 4: whispered Tschüss + exit badge
  const s4Local = frame - s4.startFrame;
  const s4Pop = spring({ frame: s4Local, fps, config: { damping: 14, stiffness: 180 } });
  const whisperScale = interpolate(
    frame,
    [s4TschussClip.startFrame, s4TschussClip.endFrame],
    [0.94, 1.07],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const exitVisible = frame >= s4UzClip.startFrame - 4;
  const exitPop = spring({
    frame: Math.max(0, frame - (s4UzClip.startFrame - 4)),
    fps,
    config: { damping: 14, stiffness: 180 },
  });

  // Scene 5: concrete German takeaway ("Hallo! Mit Karte, bitte.")
  const s5Local = frame - s5.startFrame;
  const s5Pop = spring({ frame: s5Local, fps, config: { damping: 14, stiffness: 185 } });
  const isTipSpeaking = frame >= s5DeTipClip.startFrame && frame <= s5DeTipClip.endFrame;
  const tipLocal = frame - s5DeTipClip.startFrame;
  const tipWords = ['Hallo!', 'Mit', 'Karte,', 'bitte.'];
  const activeTipWord = isTipSpeaking
    ? Math.min(tipWords.length - 1, Math.floor((tipLocal / Math.max(1, s5DeTipClip.durationFrames)) * tipWords.length))
    : -1;

  // Scene 6: compact outro (<= 2.5s)
  const s6Local = frame - s6.startFrame;
  const s6Pop = spring({ frame: s6Local, fps, config: { damping: 13, stiffness: 200 } });

  const sceneTag =
    currentScene === 1
      ? 'KULGI · 01'
      : currentScene === 2
        ? 'KASSADA'
        : currentScene === 3
          ? 'BOSHDA...'
          : currentScene === 4
            ? 'PICHIRLAB'
            : currentScene === 5
              ? 'FOYDA · A1'
              : 'YUBORING';

  return (
    <BrandFrame
      subtitle={currentScene === 6 ? undefined : activeClip?.subtitle || undefined}
      tag={sceneTag}
      darkBg={currentScene === 3 || currentScene === 6}
      fontDisplay={outfit.fontFamily}
      fontBody={inter.fontFamily}
      fontMono={mono.fontFamily}
    >
      {/* Audio Tracks — uniform loudness via ffmpeg loudnorm, starts at frame 0 */}
      {CLIPS.map((clip) => (
        <Sequence
          key={clip.id}
          from={clip.startFrame}
          durationInFrames={clip.durationFrames + 3}
          name={`audio-${clip.id}`}
        >
          <Audio src={staticFile(`audio/${clip.file}`)} volume={1} />
        </Sequence>
      ))}
      {timing.hasBgm ? (
        <Audio src={staticFile('audio/bgm.mp3')} volume={0.14} loop />
      ) : null}

      {/* SCENE 1: HOOK (movement + audio at 0s, visual beat at 0.9s) */}
      {currentScene === 1 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 28,
            transform: `scale(${0.92 + 0.08 * hookPop}) translateY(${microFloat * 0.6}px)`,
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignSelf: 'flex-start',
              backgroundColor: COLORS.yellow,
              color: COLORS.navy,
              padding: '11px 20px',
              borderRadius: 6,
              border: `3px solid ${COLORS.navy}`,
              fontFamily: mono.fontFamily,
              fontSize: 23,
              fontWeight: 700,
              transform: `rotate(${Math.sin(frame * 0.16) * 1.8}deg)`,
            }}
          >
            TANISH HOLAT · SUPERMARKET
          </div>

          <h1
            style={{
              margin: 0,
              fontFamily: outfit.fontFamily,
              fontWeight: 900,
              fontSize: 78,
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
              color: COLORS.navy,
            }}
          >
            3 yil nemis tili…
          </h1>

          {halloIn && (
            <div
              style={{
                backgroundColor: COLORS.navy,
                color: '#FFFFFF',
                border: `4px solid ${COLORS.navy}`,
                borderRadius: 8,
                padding: '28px 32px',
                boxShadow: `10px 10px 0px ${COLORS.coral}`,
                transform: `scale(${0.86 + 0.14 * halloPop})`,
              }}
            >
              <div
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 22,
                  fontWeight: 700,
                  color: COLORS.yellow,
                  marginBottom: 8,
                }}
              >
                KASSIR:
              </div>
              <div
                style={{
                  fontFamily: outfit.fontFamily,
                  fontSize: 82,
                  fontWeight: 900,
                  lineHeight: 1,
                }}
              >
                «Hallo!»
              </div>
            </div>
          )}
        </div>
      )}

      {/* SCENE 2: FREEZING */}
      {currentScene === 2 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 26,
            transform: `translateY(${(1 - s2CardPop) * 28 + microFloat * 0.5}px)`,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.surface,
              border: `4px solid ${COLORS.navy}`,
              borderRadius: 8,
              padding: '26px 32px',
              boxShadow: `8px 8px 0px ${COLORS.navy}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 20,
                  fontWeight: 700,
                  color: COLORS.correct,
                  marginBottom: 6,
                }}
              >
                KASSIR
              </div>
              <div
                style={{
                  fontFamily: outfit.fontFamily,
                  fontSize: 70,
                  fontWeight: 900,
                  color: COLORS.navy,
                  lineHeight: 1,
                }}
              >
                «Hallo!»
              </div>
            </div>
            <AudioBars
              active={!s2FreezeVisible}
              color={COLORS.correct}
              count={6}
            />
          </div>

          {s2FreezeVisible && (
            <div
              style={{
                backgroundColor: COLORS.wrongTint,
                border: `4px solid ${COLORS.wrong}`,
                borderRadius: 8,
                padding: '30px 32px',
                boxShadow: `10px 10px 0px ${COLORS.wrong}`,
                transform: `scale(${0.9 + 0.1 * s2FreezePop})`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 14,
                }}
              >
                <span
                  style={{
                    fontFamily: mono.fontFamily,
                    fontSize: 21,
                    fontWeight: 700,
                    color: '#FFFFFF',
                    backgroundColor: COLORS.wrong,
                    padding: '6px 14px',
                    borderRadius: 6,
                  }}
                >
                  SIZ:
                </span>
                <span
                  style={{
                    fontFamily: mono.fontFamily,
                    fontSize: 21,
                    fontWeight: 700,
                    color: COLORS.wrong,
                  }}
                >
                  {blinkOn ? 'QOTIB QOLDINGIZ' : 'MIYA: 0%'}
                </span>
              </div>

              <div
                style={{
                  fontFamily: outfit.fontFamily,
                  fontSize: 64,
                  fontWeight: 900,
                  color: COLORS.ink,
                  marginBottom: 18,
                }}
              >
                «…»
              </div>

              <div
                style={{
                  width: '100%',
                  height: 22,
                  backgroundColor: '#FFFFFF',
                  border: `3px solid ${COLORS.navy}`,
                  borderRadius: 6,
                  overflow: 'hidden',
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    width: `${blinkOn ? 9 : 4}%`,
                    height: '100%',
                    backgroundColor: COLORS.coral,
                  }}
                />
              </div>
              <div
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 19,
                  fontWeight: 600,
                  color: COLORS.inkMuted,
                }}
              >
                MIYA YUKLANMOQDA · 0%
              </div>
            </div>
          )}
        </div>
      )}

      {/* SCENE 3: ORBIT */}
      {currentScene === 3 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 20,
            transform: `scale(${0.92 + 0.08 * s3Pop})`,
          }}
        >
          <div
            style={{
              position: 'relative',
              width: 640,
              height: 640,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                position: 'absolute',
                width: 510,
                height: 510,
                borderRadius: '50%',
                border: '2px dashed rgba(250,204,46,0.42)',
                transform: `rotate(${s3Local * 0.8}deg)`,
              }}
            />
            <div
              style={{
                position: 'absolute',
                width: 330,
                height: 330,
                borderRadius: '50%',
                border: '2px dashed rgba(255,255,255,0.24)',
                transform: `rotate(${-s3Local * 1.1}deg)`,
              }}
            />

            <div
              style={{
                width: 136,
                height: 136,
                borderRadius: 12,
                backgroundColor: COLORS.coral,
                border: '4px solid #FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: outfit.fontFamily,
                fontSize: 58,
                fontWeight: 900,
                color: '#FFFFFF',
                transform: `scale(${1 + Math.sin(frame * 0.25) * 0.05})`,
                zIndex: 2,
              }}
            >
              ???
            </div>

            {ORBIT_PILLS.map((pill, i) => {
              const dir = i < 3 ? 1 : -1.25;
              const rad = ((orbitAngleDeg * dir + pill.offsetDeg) * Math.PI) / 180;
              const x = Math.cos(rad) * pill.radius;
              const y = Math.sin(rad) * pill.radius;
              return (
                <div
                  key={pill.label}
                  style={{
                    position: 'absolute',
                    transform: `translate(${x}px, ${y}px)`,
                    backgroundColor: pill.bg,
                    color: pill.color,
                    border: `3px solid ${COLORS.navy}`,
                    borderRadius: 8,
                    padding: i < 3 ? '14px 26px' : '10px 18px',
                    fontFamily: outfit.fontFamily,
                    fontSize: i < 3 ? 40 : 25,
                    fontWeight: 900,
                    zIndex: 3,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {pill.label}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SCENE 4: WHISPERED Tschüss */}
      {currentScene === 4 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 28,
            transform: `translateY(${(1 - s4Pop) * 26 + microFloat * 0.5}px)`,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.surface,
              border: `4px solid ${COLORS.navy}`,
              borderRadius: 12,
              padding: '34px 54px',
              boxShadow: `10px 10px 0px ${COLORS.yellow}`,
              transform: `scale(${whisperScale})`,
            }}
          >
            <div
              style={{
                fontFamily: outfit.fontFamily,
                fontSize: 72,
                fontWeight: 900,
                color: COLORS.navy,
                letterSpacing: '-0.03em',
              }}
            >
              «Tschüss…»
            </div>
          </div>

          {exitVisible && (
            <div
              style={{
                backgroundColor: COLORS.navy,
                color: COLORS.yellow,
                borderRadius: 8,
                padding: '16px 32px',
                fontFamily: mono.fontFamily,
                fontSize: 28,
                fontWeight: 700,
                transform: `scale(${0.9 + 0.1 * exitPop})`,
              }}
            >
              → TEZDA CHIQDINGIZ
            </div>
          )}
        </div>
      )}

      {/* SCENE 5: CONCRETE GERMAN TAKEAWAY ("Hallo! Mit Karte, bitte.") */}
      {currentScene === 5 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
            transform: `translateY(${(1 - s5Pop) * 26 + microFloat * 0.4}px)`,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.correctTint,
              border: `4px solid ${COLORS.correct}`,
              borderRadius: 8,
              padding: '36px 32px',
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
                  fontSize: 22,
                  fontWeight: 700,
                  color: '#FFFFFF',
                  backgroundColor: COLORS.correct,
                  padding: '8px 16px',
                  borderRadius: 6,
                }}
              >
                TO‘G‘RI JAVOB
              </span>
              <span
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 8,
                  backgroundColor: COLORS.correct,
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: outfit.fontFamily,
                  fontSize: 34,
                  fontWeight: 900,
                }}
              >
                ✓
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 12,
                alignItems: 'center',
                marginBottom: 24,
              }}
            >
              {tipWords.map((word, idx) => {
                const isActive = activeTipWord === idx;
                return (
                  <span
                    key={word}
                    style={{
                      fontFamily: outfit.fontFamily,
                      fontSize: 66,
                      fontWeight: 900,
                      letterSpacing: '-0.025em',
                      lineHeight: 1.05,
                      padding: '6px 14px',
                      borderRadius: 8,
                      backgroundColor: isActive ? COLORS.yellow : 'transparent',
                      color: isActive ? COLORS.navy : COLORS.correct,
                      border: isActive
                        ? `3px solid ${COLORS.navy}`
                        : '3px solid transparent',
                      transform: isActive ? 'scale(1.06)' : 'scale(1)',
                    }}
                  >
                    {word}
                  </span>
                );
              })}
            </div>

            <div
              style={{
                borderTop: '2px solid rgba(15,81,50,0.2)',
                paddingTop: 18,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <AudioBars active={isTipSpeaking} color={COLORS.correct} count={11} />
              <span
                style={{
                  fontFamily: mono.fontFamily,
                  fontSize: 21,
                  fontWeight: 700,
                  color: COLORS.navy,
                  backgroundColor: COLORS.yellow,
                  padding: '8px 16px',
                  borderRadius: 6,
                }}
              >
                A1 · KASSADA
              </span>
            </div>
          </div>
        </div>
      )}

      {/* SCENE 6: COMPACT OUTRO (<= 2.5s) */}
      {currentScene === 6 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 28,
            transform: `scale(${0.92 + 0.08 * s6Pop})`,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.yellow,
              color: COLORS.navy,
              fontFamily: outfit.fontFamily,
              fontWeight: 900,
              fontSize: 44,
              padding: '16px 34px',
              borderRadius: 8,
            }}
          >
            O‘sha do‘stga yuboring →
          </div>

          <DoychaLogoMark size={142} inverted />

          <h2
            style={{
              margin: 0,
              fontFamily: outfit.fontFamily,
              fontWeight: 900,
              fontSize: 56,
              lineHeight: 1.12,
              letterSpacing: '-0.025em',
              color: '#FFFFFF',
            }}
          >
            Gapirishni{' '}
            <span style={{ color: COLORS.yellow }}>doycha.uz</span> bilan mashq
            qiling
          </h2>

          <div
            style={{
              backgroundColor: COLORS.coral,
              color: '#FFFFFF',
              fontFamily: mono.fontFamily,
              fontSize: 28,
              fontWeight: 700,
              padding: '12px 28px',
              borderRadius: 8,
            }}
          >
            doycha.uz · @doychabot
          </div>
        </div>
      )}
    </BrandFrame>
  );
};
