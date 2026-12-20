'use client';

import React, { useEffect, useRef } from 'react';

interface AcousticWaveformProps {
  active?: boolean;
  samples?: Float32Array | null;
  height?: number;
  label?: string;
}

export function AcousticWaveform({
  active = false,
  samples = null,
  height = 72,
  label = 'Acoustic waveform',
}: AcousticWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const getTokens = () => {
      const styles = window.getComputedStyle(document.documentElement);
      return {
        surface: styles.getPropertyValue('--surface').trim() || '#FFFFFF',
        rule: styles.getPropertyValue('--rule').trim() || '#DFDFD8',
        ink: styles.getPropertyValue('--ink').trim() || '#111111',
        accent: styles.getPropertyValue('--accent').trim() || '#D9381E',
      };
    };

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(200, Math.floor(rect.width));
      const h = height;

      if (canvas.width !== width * dpr || canvas.height !== h * dpr) {
        canvas.width = width * dpr;
        canvas.height = h * dpr;
      }

      const tokens = getTokens();

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, h);

      // Background & center hairline axis (Dieter Rams instrument aesthetic)
      ctx.fillStyle = tokens.surface;
      ctx.fillRect(0, 0, width, h);

      const midY = Math.floor(h / 2);
      ctx.strokeStyle = tokens.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY + 0.5);
      ctx.lineTo(width, midY + 0.5);
      ctx.stroke();

      const barCount = 48;
      const step = width / barCount;
      const barWidth = Math.max(2, Math.floor(step * 0.45));

      const shouldAnimate = active && !prefersReducedMotion;
      phaseRef.current += shouldAnimate ? 0.08 : 0.015;

      for (let i = 0; i < barCount; i++) {
        let amp = 0.08;
        if (samples && samples.length > 0) {
          const idx = Math.floor((i / barCount) * samples.length);
          amp = Math.max(0.06, Math.min(0.95, samples[idx] ?? 0.06));
        } else if (shouldAnimate) {
          const wave1 = Math.sin(phaseRef.current + i * 0.34);
          const wave2 = Math.cos(phaseRef.current * 0.7 - i * 0.19);
          const envelope = Math.sin((i / (barCount - 1)) * Math.PI);
          amp = Math.max(0.08, Math.abs(wave1 * 0.55 + wave2 * 0.35) * envelope);
        } else {
          const staticWave = Math.abs(Math.sin(i * 0.42)) * 0.28 + 0.08;
          amp = staticWave;
        }

        const barH = Math.max(4, Math.floor(amp * (h - 14)));
        const x = Math.floor(i * step + (step - barWidth) / 2);
        const y = Math.floor(midY - barH / 2);

        // Vermilion accent strictly for high-amplitude peaks
        ctx.fillStyle = amp > 0.62 && active ? tokens.accent : tokens.ink;
        ctx.fillRect(x, y, barWidth, barH);
      }

      if (shouldAnimate && !samples) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    const observer = new MutationObserver(() => {
      if (!active || prefersReducedMotion) {
        draw();
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [active, samples, height]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      style={{
        display: 'block',
        width: '100%',
        height: `${height}px`,
        border: '1px solid var(--rule)',
        backgroundColor: 'var(--surface)',
      }}
    />
  );
}
