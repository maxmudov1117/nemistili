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
import timing from '../data/d02-09-timing.json';
import { COLORS } from '../theme';
import { BrandFrame } from '../components/BrandFrame';
import { DoychaLogoMark } from '../components/DoychaLogoMark';

const display = loadOutfit('normal', { weights: ['800', '900'] }).fontFamily;
const body = loadInter('normal', { weights: ['600', '700', '800'] }).fontFamily;
const mono = loadMono('normal', { weights: ['600', '700'] }).fontFamily;

const clip = (id: string) => {
  const found = timing.clips.find((c) => c.id === id);
  if (!found) throw new Error(`Missing clip ${id} in d02-09 timing`);
  return found;
};
const sceneStart = (n: number) =>
  timing.scenes[String(n) as keyof typeof timing.scenes].startFrame;

const ANSWERS = [
  { scene: 3, id: 's3', text: 'Super!', level: 1, fill: COLORS.correct },
  { scene: 4, id: 's4', text: 'Es geht.', level: 0.5, fill: COLORS.yellow },
  { scene: 5, id: 's5', text: 'Nicht so gut.', level: 0.16, fill: COLORS.coral },
];

const usePop = (at: number, stiffness = 190) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - at, fps, config: { damping: 14, stiffness } });
};

/** One drawn face; mood runs from 0 (sad) to 1 (happy). */
const Face: React.FC<{ mood: number; size: number; blink?: boolean; talking?: number }> = ({
  mood,
  size,
  blink = false,
  talking = 0,
}) => {
  const bend = interpolate(mood, [0, 0.5, 1], [-34, 0, 46]);
  const y = interpolate(mood, [0, 0.5, 1], [146, 134, 122]);
  const brow = interpolate(mood, [0, 0.5, 1], [-9, 0, -4]);
  const browY = interpolate(mood, [0, 0.5, 1], [57, 57, 50]);
  const mouth = `M62 ${y} Q100 ${y + bend} 138 ${y}`;
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" fill="none">
      <circle cx="100" cy="100" r="92" fill={COLORS.yellow} stroke={COLORS.navy} strokeWidth="7" />
      <ellipse cx="70" cy="84" rx="9" ry={blink ? 1.5 : 13} fill={COLORS.navy} />
      <ellipse cx="130" cy="84" rx="9" ry={blink ? 1.5 : 13} fill={COLORS.navy} />
      <path d={`M54 ${browY - brow} L84 ${browY + brow}`} stroke={COLORS.navy} strokeWidth="7" strokeLinecap="round" />
      <path d={`M146 ${browY - brow} L116 ${browY + brow}`} stroke={COLORS.navy} strokeWidth="7" strokeLinecap="round" />
      <path
        d={mood > 0.8 ? `${mouth} Z` : mouth}
        fill={mood > 0.8 ? COLORS.navy : 'none'}
        stroke={COLORS.navy}
        strokeWidth={8 + talking * 5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const Bubble: React.FC<{
  children: React.ReactNode;
  side: 'left' | 'right';
  pop: number;
  bg: string;
  color: string;
  size?: number;
}> = ({ children, side, pop, bg, color, size = 92 }) => (
  <div
    style={{
      alignSelf: side === 'left' ? 'flex-start' : 'flex-end',
      transform: `scale(${pop})`,
      transformOrigin: side === 'left' ? 'left bottom' : 'right bottom',
      backgroundColor: bg,
      color,
      border: `5px solid ${COLORS.navy}`,
      borderRadius: 28,
      [side === 'left' ? 'borderBottomLeftRadius' : 'borderBottomRightRadius']: 0,
      padding: '26px 42px 32px',
      fontFamily: display,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 1.08,
      letterSpacing: '-0.02em',
      wordSpacing: '0.1em',
    }}
  >
    {children}
  </div>
);

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  // Starts part-way through the pop so frame 0 is already readable and moving.
  const question = usePop(-5);
  const first = clip('s1_de').endFrame;
  const g1 = usePop(first);
  const g2 = usePop(first + 17);
  const g3 = usePop(first + 34);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 34 }}>
      <Bubble side="left" pop={question * (1 + Math.sin(frame * 0.2) * 0.012)} bg={COLORS.navy} color="#FFFFFF" size={122}>
        Wie geht’s?
      </Bubble>
      {[g1, g2, g3].map((pop, i) => (
        <Bubble key={i} side="right" pop={pop} bg={COLORS.surface} color={COLORS.navy} size={104}>
          gut
        </Bubble>
      ))}
    </div>
  );
};

const Promise3: React.FC = () => {
  const s = sceneStart(2);
  const plus = usePop(s + 3);
  const pops = [usePop(s + 6), usePop(s + 13), usePop(s + 20)];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>
      <div style={{ alignSelf: 'flex-start', fontFamily: display, fontWeight: 900, fontSize: 170, lineHeight: 1, color: COLORS.inkMuted }}>
        gut
        <span style={{ display: 'inline-block', marginLeft: 36, color: COLORS.coral, transform: `scale(${plus})`, transformOrigin: 'left center' }}>+ 3</span>
      </div>
      {pops.map((pop, i) => (
        <div
          key={i}
          style={{
            transform: `translateX(${(1 - pop) * 900}px)`,
            display: 'flex',
            alignItems: 'center',
            gap: 34,
            border: `5px solid ${COLORS.navy}`,
            borderRadius: 8,
            backgroundColor: COLORS.surface,
            padding: '26px 34px',
          }}
        >
          <span style={{ fontFamily: display, fontWeight: 900, fontSize: 84, lineHeight: 1, color: COLORS.navy, width: 60 }}>{i + 1}</span>
          <div style={{ flex: 1, height: 34, borderRadius: 4, backgroundColor: COLORS.rule }}>
            <div style={{ width: `${ANSWERS[i].level * pop * 100}%`, height: '100%', borderRadius: 4, backgroundColor: ANSWERS[i].fill }} />
          </div>
        </div>
      ))}
    </div>
  );
};

const Answers: React.FC<{ index: number }> = ({ index }) => {
  const frame = useCurrentFrame();
  const a = ANSWERS[index];
  const start = sceneStart(a.scene);
  const pop = usePop(start);
  const from = index === 0 ? 0.5 : ANSWERS[index - 1].level;
  const mood = interpolate(pop, [0, 1], [from, a.level]);
  const de = clip(`${a.id}_de`);
  const rep = clip(`${a.id}_rep`);
  const speaking = [de, rep].some((c) => frame >= c.startFrame && frame <= c.endFrame);
  const repPop = usePop(rep.startFrame, 240);
  const pulse = frame >= rep.startFrame ? 1 + 0.07 * Math.sin(Math.min(1, repPop) * Math.PI) : 1;
  const bob = Math.sin(frame * 0.16) * 9;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 46 }}>
      <div style={{ transform: `translateY(${bob}px) rotate(${Math.sin(frame * 0.11) * 3}deg)` }}>
        <Face mood={mood} size={430} blink={(frame - start) % 47 > 43} talking={speaking ? Math.abs(Math.sin(frame * 0.6)) : 0} />
      </div>
      <div style={{ width: '100%', height: 44, borderRadius: 6, backgroundColor: COLORS.rule, border: `5px solid ${COLORS.navy}`, overflow: 'hidden' }}>
        <div style={{ width: `${mood * 100}%`, height: '100%', backgroundColor: a.fill }} />
      </div>
      <div
        style={{
          transform: `scale(${interpolate(pop, [0, 1], [0.8, 1]) * pulse})`,
          width: '100%',
          boxSizing: 'border-box',
          textAlign: 'center',
          backgroundColor: frame >= rep.startFrame ? COLORS.yellow : COLORS.surface,
          border: `5px solid ${COLORS.navy}`,
          borderRadius: 8,
          padding: '34px 20px 42px',
          fontFamily: display,
          fontWeight: 900,
          fontSize: 128,
          lineHeight: 1,
          letterSpacing: '-0.02em',
          wordSpacing: '0.1em',
          color: COLORS.navy,
        }}
      >
        {a.text}
      </div>
    </div>
  );
};

const Dialog: React.FC = () => {
  const frame = useCurrentFrame();
  const a = usePop(sceneStart(6));
  const b = usePop(clip('s6_de_b').startFrame - 2);
  const tip = usePop(clip('s6_uz').startFrame);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 54 }}>
      <Bubble side="left" pop={a} bg={COLORS.navy} color="#FFFFFF" size={96}>
        Hallo!
        <br />
        Wie geht’s?
      </Bubble>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 26, justifyContent: 'flex-end' }}>
        <div style={{ transform: `scale(${b}) translateY(${Math.sin(frame * 0.18) * 7}px)` }}>
          <Face mood={0.5} size={190} blink={frame % 47 > 43} />
        </div>
        <Bubble side="right" pop={b} bg={COLORS.surface} color={COLORS.navy} size={96}>
          Es geht.
          <br />
          <span
            style={{
              display: 'inline-block',
              transform: `scale(${1 + 0.05 * tip * Math.sin(frame * 0.3)})`,
              backgroundColor: tip > 0.05 ? COLORS.yellow : 'transparent',
              padding: '0 14px 8px',
              margin: '8px -14px 0',
              borderRadius: 6,
            }}
          >
            Und dir?
          </span>
        </Bubble>
      </div>
    </div>
  );
};

const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const s = sceneStart(7);
  const pop = usePop(s);
  const link = usePop(s + 12);
  const typed = 'Es geht. Und dir?'.slice(0, Math.max(0, Math.floor((frame - s - 3) / 1.6)));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 50 }}>
      <div style={{ transform: `translateY(${(1 - pop) * 60}px)`, fontFamily: display, fontWeight: 900, fontSize: 132, lineHeight: 1, letterSpacing: '-0.03em', color: '#FFFFFF' }}>
        Bugun
        <br />
        qandaysiz?
      </div>
      <div style={{ backgroundColor: COLORS.yellow, color: COLORS.navy, borderRadius: 8, padding: '34px 36px', fontFamily: display, fontWeight: 800, fontSize: 76, lineHeight: 1, minHeight: 76 }}>
        {typed}
        <span style={{ opacity: Math.floor(frame / 7) % 2 ? 0.15 : 1, color: COLORS.coral }}>|</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 28, transform: `scale(${link})`, transformOrigin: 'left center' }}>
        <DoychaLogoMark size={130} inverted />
        <div style={{ fontFamily: mono, fontWeight: 700, fontSize: 50, lineHeight: 1.3, color: '#FFFFFF' }}>
          doycha.uz
          <br />
          <span style={{ color: COLORS.yellow }}>@doychabot</span>
        </div>
      </div>
    </div>
  );
};

const TAGS = ['', 'FOYDA · 02', '3 TA JAVOB', '1 / 3', '2 / 3', '3 / 3', 'SUHBATDA', 'IZOHDA'];

export const LessonD0209: React.FC = () => {
  const frame = useCurrentFrame();
  const scene = [7, 6, 5, 4, 3, 2].find((n) => frame >= sceneStart(n)) ?? 1;
  // Hold each subtitle until the next clip begins, so it never flickers in the gaps.
  const current = [...timing.clips].reverse().find((c) => frame >= c.startFrame);
  return (
    <BrandFrame
      subtitle={current?.subtitle || undefined}
      subtitleFontSize={38}
      tag={TAGS[scene]}
      darkBg={scene === 7}
      fontDisplay={display}
      fontBody={body}
      fontMono={mono}
    >
      {timing.clips.map((c) => (
        <Sequence key={c.id} from={c.startFrame} durationInFrames={c.durationFrames + 3}>
          <Audio src={staticFile(`audio/${c.file}`)} />
        </Sequence>
      ))}
      {scene === 1 ? <Hook /> : null}
      {scene === 2 ? <Promise3 /> : null}
      {scene >= 3 && scene <= 5 ? <Answers index={scene - 3} /> : null}
      {scene === 6 ? <Dialog /> : null}
      {scene === 7 ? <Outro /> : null}
    </BrandFrame>
  );
};

/** Cover: key content stays inside the central square used by the profile grid. */
export const CoverD0209: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: COLORS.bgLight, fontFamily: display }}>
    <div style={{ position: 'absolute', top: 440, left: 72, right: 72, height: 1040, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontWeight: 900, fontSize: 56, color: COLORS.navy }}>
        <DoychaLogoMark size={76} />
        doycha
      </div>
      <div style={{ fontWeight: 900, fontSize: 160, lineHeight: 1, letterSpacing: '-0.015em', wordSpacing: '0.1em', color: COLORS.navy }}>
        Wie geht’s?
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        {[1, 0.5, 0].map((mood) => (
          <Face key={mood} mood={mood} size={290} />
        ))}
      </div>
      <div style={{ alignSelf: 'flex-start', backgroundColor: COLORS.navy, color: '#FFFFFF', borderRadius: 8, padding: '26px 38px 32px', fontWeight: 900, fontSize: 82, lineHeight: 1 }}>
        Faqat «gut» demang
      </div>
    </div>
  </AbsoluteFill>
);
