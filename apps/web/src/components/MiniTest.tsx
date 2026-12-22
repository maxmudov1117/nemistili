'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { MINI_TEST_COPY } from '@/lib/i18n/miniTestCopy';
import { MINI_TEST_QUESTIONS, gradeMiniTest } from '@/lib/miniTest';
import { trackEvent } from '@/lib/analytics';

const TOTAL = MINI_TEST_QUESTIONS.length;

export function MiniTest() {
  const { locale } = useI18n();
  const copy = MINI_TEST_COPY[locale];
  // -1 = intro, 0..TOTAL-1 = question, TOTAL = result
  const [step, setStep] = useState(-1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const panelRef = useRef<HTMLDivElement | null>(null);
  const focusRef = useRef<HTMLHeadingElement | null>(null);

  // Move focus with the content so keyboard and screen-reader users follow each step.
  useEffect(() => {
    if (step < 0) return;
    focusRef.current?.focus({ preventScroll: true });
    panelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [step]);

  const start = () => {
    setAnswers({});
    setStep(0);
    trackEvent('mini_test_start');
  };

  const answer = (value: string) => {
    const next = { ...answers, [MINI_TEST_QUESTIONS[step].id]: value };
    setAnswers(next);
    setStep(step + 1);
    if (step + 1 === TOTAL) {
      trackEvent('mini_test_complete', { level: gradeMiniTest(next) ?? 'below_a1' });
    }
  };

  const question = step >= 0 && step < TOTAL ? MINI_TEST_QUESTIONS[step] : null;
  const wrong = MINI_TEST_QUESTIONS.filter((q) => answers[q.id] !== q.answer);

  return (
    <section
      id="mini-test"
      aria-labelledby="mini-test-heading"
      className="container rule-b anchor-target"
      style={{ paddingBlock: '3rem' }}
    >
      <div className="mini-test stack-md">
        <div className="stack-xs">
          <span className="kicker kicker-accent">{copy.kicker}</span>
          <h2 id="mini-test-heading" className="display-title">
            {copy.heading}
          </h2>
          <p className="small muted">{copy.lead}</p>
        </div>

        <div ref={panelRef} className="panel stack-md anchor-target">
          {step === -1 && (
            <button type="button" className="btn btn-primary" onClick={start}>
              {copy.start}
            </button>
          )}

          {question && (
            <>
              <div className="stack-xs">
                <span className="font-mono xs muted">{copy.question(step + 1, TOTAL)}</span>
                <div className="mini-test-progress" aria-hidden="true">
                  <span style={{ width: `${(step / TOTAL) * 100}%` }} />
                </div>
              </div>
              <div className="stack-xs">
                <h3 ref={focusRef} tabIndex={-1} lang="de" className="section-heading" style={{ outline: 'none' }}>
                  {question.sentence.replace('___', '_____')}
                </h3>
                <p className="xs muted">{copy.choose}</p>
              </div>
              <div className="stack-xs">
                {question.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    lang="de"
                    className="mini-test-option"
                    onClick={() => answer(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => answer('')}>
                {copy.skip}
              </button>
            </>
          )}

          {step === TOTAL && (
            <>
              <div className="stack-xs">
                <span className="kicker">{copy.resultLabel}</span>
                <h3 ref={focusRef} tabIndex={-1} className="display-title" style={{ outline: 'none' }}>
                  {gradeMiniTest(answers) ?? copy.belowA1}
                </h3>
                <p className="small">{copy.result(TOTAL - wrong.length, TOTAL)}</p>
                <p className="xs muted" role="note">
                  {copy.note}
                </p>
              </div>
              <div className="row-wrap">
                <Link
                  href="/auth?next=/placement"
                  className="btn btn-primary"
                  onClick={() => trackEvent('cta_click', { location: 'mini_test_result' })}
                >
                  {copy.cta}
                </Link>
                <button type="button" className="btn btn-outline" onClick={start}>
                  {copy.again}
                </button>
              </div>
              {wrong.length > 0 && (
                <div className="stack-xs rule-t" style={{ paddingTop: '1rem' }}>
                  <span className="kicker">{copy.mistakes}</span>
                  <ul className="stack-xs" lang="de" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {wrong.map((q) => {
                      const [before, after] = q.sentence.split('___');
                      return (
                        <li key={q.id} className="small">
                          {before}
                          <strong>{q.answer}</strong>
                          {after}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
