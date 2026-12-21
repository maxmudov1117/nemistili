'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTelegram } from '@/lib/telegram/context';
import { useAuth } from '@/lib/auth/context';
import { useI18n } from '@/lib/i18n/context';
import type { Locale } from '@/lib/i18n/types';
import { updateMyProfile } from '@/lib/api';
import { DoychoLogoMark } from './DoychoLogoMark';

const ONBOARDING_KEY = 'doycha_tma_onboarded_v1';

const COPY: Record<
  Locale,
  {
    skip: string;
    heroSub: string;
    goalTitle: string;
    goals: Array<{ id: string; title: string; sub: string }>;
    continueBtn: string;
    levelTitle: string;
    levelSub: string;
    targetKicker: string;
    dailyKicker: string;
    minUnit: string;
    levelLabels: Record<'A2' | 'B1' | 'B2', string>;
    paceLabels: Record<5 | 10 | 15, string>;
    doneBtn: string;
    readyTitle: string;
    readySub: (lvl: string, min: number) => string;
    saving: string;
    startSpeaking: string;
    startPlacement: string;
  }
> = {
  'uz-Latn': {
    skip: 'O‘tkazish',
    heroSub: 'AI bilan nemis tili — har kuni jonli muloqot',
    goalTitle: 'Maqsadingiz nima?',
    goals: [
      { id: 'b1', title: 'Goethe / telc / CEFR B1', sub: 'Ish, o‘qish va viza uchun asosiy sertifikat' },
      { id: 'b2', title: 'Goethe / telc / CEFR B2', sub: 'Universitet va yuqori malakali ish uchun' },
      { id: 'ausbildung', title: 'Ausbildung / Ish', sub: 'Germaniyada kundalik va kasbiy muloqot' },
      { id: 'speak', title: 'Erkin gaplashish', sub: 'Qo‘rquvsiz har kuni nemischa mashq' },
    ],
    continueBtn: 'Davom etish',
    levelTitle: 'Daraja va kunlik reja',
    levelSub: 'Shaxsiy kalendar va AI personalar darajangizga moslashadi.',
    targetKicker: 'MAQSAD DARAJASI',
    dailyKicker: 'KUNLIK MASHQ VAQTI',
    minUnit: 'daq',
    levelLabels: { A2: 'Boshlang‘ich', B1: 'O‘rta', B2: 'Yuqori' },
    paceLabels: { 5: 'Yengil', 10: 'Optimal', 15: 'Tezkor' },
    doneBtn: 'Tayyor',
    readyTitle: 'Hammasi tayyor!',
    readySub: (lvl, min) => `Maqsad: ${lvl} · Kuniga ${min} daqiqa mashq`,
    saving: 'Saqlanmoqda...',
    startSpeaking: 'Gaplashishni boshlash',
    startPlacement: 'Avval daraja testini topshirish',
  },
  ru: {
    skip: 'Пропустить',
    heroSub: 'Немецкий язык с ИИ — живая практика каждый день',
    goalTitle: 'Какая у вас цель?',
    goals: [
      { id: 'b1', title: 'Goethe / telc / CEFR B1', sub: 'Основной сертификат для работы и визы' },
      { id: 'b2', title: 'Goethe / telc / CEFR B2', sub: 'Для университета и карьеры в Германии' },
      { id: 'ausbildung', title: 'Ausbildung / Работа', sub: 'Живое и профессиональное общение' },
      { id: 'speak', title: 'Свободная речь', sub: 'Разговорная практика без страха каждый день' },
    ],
    continueBtn: 'Продолжить',
    levelTitle: 'Уровень и дневная цель',
    levelSub: 'Календарь и ИИ-собеседники подстроятся под ваш уровень.',
    targetKicker: 'ЦЕЛЕВОЙ УРОВЕНЬ',
    dailyKicker: 'ВРЕМЯ В ДЕНЬ',
    minUnit: 'мин',
    levelLabels: { A2: 'Базовый', B1: 'Средний', B2: 'Выше среднего' },
    paceLabels: { 5: 'Лёгкий', 10: 'Оптимально', 15: 'Интенсив' },
    doneBtn: 'Готово',
    readyTitle: 'Всё готово!',
    readySub: (lvl, min) => `Цель: ${lvl} · ${min} мин в день`,
    saving: 'Сохранение...',
    startSpeaking: 'Начать говорить',
    startPlacement: 'Сначала пройти тест уровня',
  },
  de: {
    skip: 'Überspringen',
    heroSub: 'Deutsch lernen mit KI — jeden Tag sprechen',
    goalTitle: 'Was ist dein Ziel?',
    goals: [
      { id: 'b1', title: 'Goethe / telc / CEFR B1', sub: 'Wichtiges Zertifikat für Beruf und Visum' },
      { id: 'b2', title: 'Goethe / telc / CEFR B2', sub: 'Für Studium und qualifizierte Arbeit' },
      { id: 'ausbildung', title: 'Ausbildung / Beruf', sub: 'Alltags- und Berufskommunikation' },
      { id: 'speak', title: 'Frei sprechen', sub: 'Tägliches Training ohne Hemmungen' },
    ],
    continueBtn: 'Weiter',
    levelTitle: 'Niveau & Tagesziel',
    levelSub: 'Dein Lernplan und die KI-Partner passen sich an.',
    targetKicker: 'ZIELNIVEAU',
    dailyKicker: 'TÄGLICHE ÜBUNGSZEIT',
    minUnit: 'Min.',
    levelLabels: { A2: 'Basis', B1: 'Mittelstufe', B2: 'Fortgeschritten' },
    paceLabels: { 5: 'Locker', 10: 'Optimal', 15: 'Intensiv' },
    doneBtn: 'Fertig',
    readyTitle: 'Alles bereit!',
    readySub: (lvl, min) => `Ziel: ${lvl} · ${min} Min. täglich`,
    saving: 'Wird gespeichert...',
    startSpeaking: 'Sprechen starten',
    startPlacement: 'Zuerst Einstufungstest',
  },
};

export function TmaOnboarding() {
  const { isMiniApp, haptic } = useTelegram();
  const { user, loading, refreshUser } = useAuth();
  const { locale } = useI18n();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [goal, setGoal] = useState('b1');
  const [level, setLevel] = useState<'A2' | 'B1' | 'B2'>('B1');
  const [dailyMin, setDailyMin] = useState<5 | 10 | 15>(10);
  const [saving, setSaving] = useState(false);

  const c = COPY[locale];

  useEffect(() => {
    if (!isMiniApp || loading || !user) return;
    try {
      if (window.localStorage.getItem(ONBOARDING_KEY) !== '1') {
        setOpen(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [isMiniApp, loading, user]);

  if (!isMiniApp || !open) return null;

  const finish = async (redirectTo?: string) => {
    setSaving(true);
    try {
      await updateMyProfile({ target_cefr_level: level }).catch(() => undefined);
      await refreshUser().catch(() => undefined);
    } finally {
      try {
        window.localStorage.setItem(ONBOARDING_KEY, '1');
      } catch {
        // ignore
      }
      setSaving(false);
      setOpen(false);
      haptic.notify('success');
      if (redirectTo) {
        router.push(redirectTo);
      }
    }
  };

  return (
    <div className="tma-onboarding-overlay" role="dialog" aria-modal="true" aria-label="doycha onboarding">
      <div className="tma-onboarding-card">
        <div className="tma-onboarding-top">
          <div className="tma-onboarding-dots" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className={step === i ? 'is-active' : ''} />
            ))}
          </div>
          <button
            type="button"
            className="tma-ios-text-btn"
            onClick={() => void finish()}
          >
            {c.skip}
          </button>
        </div>

        {step === 0 && (
          <div className="tma-onboarding-body">
            <div className="tma-onboarding-hero">
              <DoychoLogoMark size={52} inverted />
              <strong>doycha</strong>
              <span>{c.heroSub}</span>
            </div>

            <h2 className="tma-onboarding-title">{c.goalTitle}</h2>
            <div className="tma-ios-group">
              {c.goals.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`tma-onboarding-option${goal === g.id ? ' is-selected' : ''}`}
                  onClick={() => {
                    haptic.select();
                    setGoal(g.id);
                    if (g.id === 'b2') setLevel('B2');
                    else if (g.id === 'b1') setLevel('B1');
                  }}
                >
                  <div>
                    <strong>{g.title}</strong>
                    <span>{g.sub}</span>
                  </div>
                  <span className="tma-onboarding-radio" aria-hidden="true" />
                </button>
              ))}
            </div>

            <button
              type="button"
              className="tma-onboarding-primary-btn"
              onClick={() => {
                haptic.impact('light');
                setStep(1);
              }}
            >
              {c.continueBtn}
            </button>
          </div>
        )}

        {step === 1 && (
          <div className="tma-onboarding-body">
            <h2 className="tma-onboarding-title">{c.levelTitle}</h2>
            <p className="tma-ios-subtitle">{c.levelSub}</p>

            <div className="tma-ios-section">
              <span className="tma-ios-kicker">{c.targetKicker}</span>
              <div className="tma-onboarding-pills">
                {(['A2', 'B1', 'B2'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={level === lvl ? 'is-selected' : ''}
                    onClick={() => {
                      haptic.select();
                      setLevel(lvl);
                    }}
                  >
                    <strong>{lvl}</strong>
                    <span>{c.levelLabels[lvl]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="tma-ios-section">
              <span className="tma-ios-kicker">{c.dailyKicker}</span>
              <div className="tma-onboarding-pills">
                {([5, 10, 15] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={dailyMin === m ? 'is-selected' : ''}
                    onClick={() => {
                      haptic.select();
                      setDailyMin(m);
                    }}
                  >
                    <strong>{m} {c.minUnit}</strong>
                    <span>{c.paceLabels[m]}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="tma-onboarding-primary-btn"
              onClick={() => {
                haptic.impact('light');
                setStep(2);
              }}
            >
              {c.doneBtn}
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="tma-onboarding-body">
            <div className="tma-onboarding-hero">
              <DoychoLogoMark size={56} inverted />
              <strong>{c.readyTitle}</strong>
              <span>{c.readySub(level, dailyMin)}</span>
            </div>

            <button
              type="button"
              className="tma-onboarding-primary-btn"
              disabled={saving}
              onClick={() => void finish('/sprechen')}
            >
              {saving ? c.saving : c.startSpeaking}
            </button>
            <button
              type="button"
              className="tma-onboarding-secondary-btn"
              disabled={saving}
              onClick={() => void finish('/placement')}
            >
              {c.startPlacement}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
