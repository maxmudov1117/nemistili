"use client";

import React from "react";

export type StageState = "idle" | "speaking" | "listening" | "thinking";
export type PersonaEmotion = "happy" | "excited" | "curious" | "caring" | "strict" | "proud" | "thinking";

interface AnimatedPersonaStageProps {
  personaId: string;
  personaName: string;
  roleLabel: string;
  voiceGender: "male" | "female";
  voiceMaleLabel: string;
  voiceFemaleLabel: string;
  stageState: StageState;
  emotion?: PersonaEmotion | string;
  themeColor: string;
  tintColor: string;
  elapsedSec: number;
  timerLabel: string;
  statusLabel: string;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Centerpiece animated capsule character for Daily Sprechen ("Gaplashish").
 * Smoothly animates blinking, lip-sync mouth, character accessories, and 4 equalizer dots.
 */
export function AnimatedPersonaStage({
  personaId,
  personaName,
  roleLabel,
  voiceGender,
  voiceMaleLabel,
  voiceFemaleLabel,
  stageState,
  emotion = "happy",
  themeColor,
  tintColor,
  elapsedSec,
  timerLabel,
  statusLabel,
}: AnimatedPersonaStageProps) {
  const isSpeaking = stageState === "speaking";
  const isListening = stageState === "listening";
  const isThinking = stageState === "thinking";

  const renderAccessory = () => {
    switch (personaId) {
      case "max-barista":
        return (
          <g>
            {/* Barista cap + coffee cup with rising steam */}
            <path d="M78 38 L166 38 L160 52 L84 52 Z" fill="#18181B" />
            <rect x="155" y="46" width="26" height="6" rx="3" fill={themeColor} />
            <g transform="translate(194, 96)">
              <path d="M5 -8 Q9 -15 5 -22" stroke={themeColor} strokeWidth="2.5" strokeLinecap="round" className="sw-anim-steam" />
              <path d="M14 -6 Q18 -14 14 -20" stroke={themeColor} strokeWidth="2.5" strokeLinecap="round" className="sw-anim-steam" />
              <rect x="0" y="0" width="20" height="16" rx="4" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.5" />
              <path d="M20 4 H24 A3 3 0 0 1 24 12 H20" stroke="#18181B" strokeWidth="2.2" fill="none" />
            </g>
          </g>
        );
      case "oma-helga":
        return (
          <g>
            {/* Silver bun + warm cheeks + reading glasses */}
            <circle cx="122" cy="30" r="16" fill="#E5E7EB" stroke="#18181B" strokeWidth="3" />
            <circle cx="80" cy="98" r="7" fill="#F472B6" opacity="0.35" />
            <circle cx="164" cy="98" r="7" fill="#F472B6" opacity="0.35" />
            <circle cx="96" cy="84" r="14" fill="none" stroke={themeColor} strokeWidth="3" />
            <circle cx="148" cy="84" r="14" fill="none" stroke={themeColor} strokeWidth="3" />
            <line x1="110" y1="84" x2="134" y2="84" stroke={themeColor} strokeWidth="3" />
          </g>
        );
      case "frau-weber":
        return (
          <g className={isSpeaking || emotion === "strict" ? "sw-anim-brow" : ""}>
            {/* Determined furrowed brows + small key */}
            <line x1="80" y1="68" x2="108" y2="75" stroke="#18181B" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="164" y1="68" x2="136" y2="75" stroke="#18181B" strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="204" cy="108" r="6" fill="none" stroke="#18181B" strokeWidth="2.5" />
            <line x1="204" y1="114" x2="204" y2="128" stroke="#18181B" strokeWidth="2.5" />
          </g>
        );
      case "dr-klein":
        return (
          <g>
            {/* Doctor headband mirror + stethoscope badge */}
            <circle cx="122" cy="40" r="12" fill="#FFFFFF" stroke={themeColor} strokeWidth="3" />
            <path d="M117 40 H127 M122 35 V45" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case "jana-studentin":
        return (
          <g>
            {/* Headphones arch + ear cups */}
            <path d="M40 88 C40 34 204 34 204 88" fill="none" stroke={themeColor} strokeWidth="6" />
            <rect x="30" y="74" width="16" height="32" rx="8" fill={themeColor} stroke="#18181B" strokeWidth="2" />
            <rect x="198" y="74" width="16" height="32" rx="8" fill={themeColor} stroke="#18181B" strokeWidth="2" />
          </g>
        );
      case "lukas-startup":
        return (
          <g>
            {/* Modern square frames + lightning spark */}
            <rect x="78" y="70" width="34" height="24" rx="6" fill="none" stroke="#18181B" strokeWidth="3.2" />
            <rect x="132" y="70" width="34" height="24" rx="6" fill="none" stroke="#18181B" strokeWidth="3.2" />
            <line x1="112" y1="81" x2="132" y2="81" stroke="#18181B" strokeWidth="3.2" />
          </g>
        );
      case "herr-schneider":
        return (
          <g>
            {/* Crisp collar & tie */}
            <polygon points="112,132 132,132 126,154 118,154" fill={themeColor} />
            <path d="M104 132 L122 140 L140 132" fill="none" stroke="#18181B" strokeWidth="2.8" />
          </g>
        );
      case "jonas-debate":
        return (
          <g>
            {/* Detective / analyst monocle magnifier */}
            <circle cx="148" cy="83" r="15" fill="rgba(109, 40, 217, 0.08)" stroke={themeColor} strokeWidth="3.2" />
            <line x1="159" y1="94" x2="173" y2="108" stroke={themeColor} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      default:
        return null;
    }
  };

  const renderEyes = () => {
    if (isThinking) {
      return (
        <g>
          <circle cx="95" cy="82" r="8" fill="#18181B" />
          <circle cx="97" cy="79" r="2.5" fill="#FFFFFF" />
          <circle cx="149" cy="82" r="8" fill="#18181B" />
          <circle cx="151" cy="79" r="2.5" fill="#FFFFFF" />
        </g>
      );
    }
    if (emotion === "caring" || personaId === "oma-helga") {
      return (
        <g className="sw-anim-blink">
          <path d="M84 85 Q95 73 106 85" fill="none" stroke="#18181B" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M138 85 Q149 73 160 85" fill="none" stroke="#18181B" strokeWidth="4.2" strokeLinecap="round" />
        </g>
      );
    }
    if (emotion === "excited" || personaId === "max-barista") {
      return (
        <g className="sw-anim-blink">
          <path d="M85 83 L105 83" stroke="#18181B" strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="149" cy="83" r="8.5" fill="#18181B" />
          <circle cx="152" cy="80" r="2.8" fill="#FFFFFF" />
        </g>
      );
    }
    return (
      <g className="sw-anim-blink">
        <circle cx="95" cy="83" r="8.5" fill="#18181B" />
        <circle cx="149" cy="83" r="8.5" fill="#18181B" />
        <circle cx="98" cy="80" r="2.8" fill="#FFFFFF" />
        <circle cx="152" cy="80" r="2.8" fill="#FFFFFF" />
      </g>
    );
  };

  const renderMouth = () => {
    if (isSpeaking) {
      return (
        <g className="sw-anim-mouth-speak">
          <rect x="107" y="99" width="30" height="17" rx="8.5" fill="#18181B" />
          <rect x="114" y="108" width="16" height="6" rx="3" fill="#FB7185" />
        </g>
      );
    }
    if (isListening) {
      return <circle cx="122" cy="107" r="6" fill="#18181B" />;
    }
    if (isThinking) {
      return <line x1="112" y1="108" x2="132" y2="105" stroke="#18181B" strokeWidth="3.8" strokeLinecap="round" />;
    }
    if (emotion === "strict" || personaId === "frau-weber") {
      return <line x1="108" y1="107" x2="136" y2="107" stroke="#18181B" strokeWidth="3.8" strokeLinecap="round" />;
    }
    return (
      <path
        d="M107 104 Q122 118 137 104"
        fill="none"
        stroke="#18181B"
        strokeWidth="4"
        strokeLinecap="round"
      />
    );
  };

  return (
    <div className="flex flex-col items-center text-center">
      {/* Animated Character Pill Container */}
      <div className="relative flex items-center justify-center">
        {(isSpeaking || isListening) && (
          <div
            className="pointer-events-none absolute inset-0 rounded-full sw-anim-pulse-ring"
            style={{
              backgroundColor: tintColor,
              border: `2px solid ${themeColor}`,
            }}
          />
        )}
        <svg
          width="244"
          height="164"
          viewBox="0 0 244 164"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={`${personaName} animated avatar`}
          className="relative z-10 sw-anim-float max-w-full h-auto"
        >
          {/* Soft ambient halo */}
          <rect x="34" y="34" width="176" height="106" rx="53" fill={tintColor} />
          {/* Main white pill head */}
          <rect
            x="40"
            y="40"
            width="164"
            height="94"
            rx="47"
            fill="#FFFDF9"
            stroke={themeColor}
            strokeWidth="7"
          />
          {renderEyes()}
          {renderMouth()}
          {renderAccessory()}
          {/* 4 live indicator dots inside chin */}
          <g>
            <circle
              cx="104"
              cy="125"
              r="3.2"
              fill={themeColor}
              className={isSpeaking || isListening || isThinking ? "sw-anim-dot-1" : ""}
              opacity={isSpeaking || isListening ? 1 : 0.45}
            />
            <circle
              cx="116"
              cy="125"
              r="3.2"
              fill={themeColor}
              className={isSpeaking || isListening || isThinking ? "sw-anim-dot-2" : ""}
              opacity={isSpeaking || isListening ? 1 : 0.45}
            />
            <circle
              cx="128"
              cy="125"
              r="3.2"
              fill={themeColor}
              className={isSpeaking || isListening || isThinking ? "sw-anim-dot-3" : ""}
              opacity={isSpeaking || isListening ? 1 : 0.45}
            />
            <circle
              cx="140"
              cy="125"
              r="3.2"
              fill={themeColor}
              className={isSpeaking || isListening || isThinking ? "sw-anim-dot-4" : ""}
              opacity={isSpeaking || isListening ? 1 : 0.45}
            />
          </g>
        </svg>
      </div>

      {/* Persona Name + Role + Voice Pill + Live Status + Timer */}
      <h2 className="mt-1 text-2xl font-bold tracking-tight" style={{ color: "var(--ink)" }}>
        <span style={{ color: themeColor }}>{personaName}</span>{" "}
        <span className="font-normal text-base" style={{ color: "var(--ink-muted)" }}>
          · {roleLabel}
        </span>
      </h2>

      <p className="mt-1 text-xs font-semibold uppercase tracking-widest" style={{ color: "var(--ink-muted)" }}>
        {voiceGender === "female" ? voiceFemaleLabel : voiceMaleLabel}
      </p>

      <p
        className="mt-1 text-sm font-medium"
        style={{ color: isSpeaking || isListening ? themeColor : "var(--ink-muted)" }}
      >
        {statusLabel}
      </p>

      <div
        className="mt-2 inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs font-mono font-medium"
        style={{
          backgroundColor: tintColor,
          borderColor: `${themeColor}33`,
          color: "var(--ink)",
        }}
      >
        <span
          className={`h-2 w-2 rounded-full ${isSpeaking || isListening ? "animate-pulse" : ""}`}
          style={{ backgroundColor: themeColor }}
        />
        <span>
          {timerLabel}: {formatTimer(elapsedSec)}
        </span>
      </div>
    </div>
  );
}
