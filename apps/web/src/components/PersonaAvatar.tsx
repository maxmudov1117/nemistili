"use client";

import React from "react";

interface PersonaAvatarProps {
  avatarKey?: string;
  personaId?: string;
  name?: string;
  label?: string;
  size?: number;
  accentColor?: string;
  tintColor?: string;
  animated?: boolean;
  inverted?: boolean;
  className?: string;
}

const DEFAULT_ACCENTS: Record<string, { border: string; tint: string }> = {
  "max-barista": { border: "#E67E22", tint: "#FFF6EC" },
  "oma-helga": { border: "#DB2777", tint: "#FDF2F8" },
  "frau-weber": { border: "#DC2626", tint: "#FEF2F2" },
  "dr-klein": { border: "#0284C7", tint: "#F0F9FF" },
  "jana-studentin": { border: "#7C3AED", tint: "#F5F3FF" },
  "lukas-startup": { border: "#0D9488", tint: "#F0FDFA" },
  "herr-schneider": { border: "#2563EB", tint: "#EFF6FF" },
  "jonas-debate": { border: "#6D28D9", tint: "#F5F3FF" },
};

/**
 * Playful capsule-character mini-avatar for the 8 German personas.
 * Matches the full AnimatedPersonaStage visual family while staying crisp at 40–64px.
 */
export function PersonaAvatar({
  avatarKey,
  personaId,
  name,
  label,
  size = 56,
  accentColor,
  tintColor,
  animated = false,
  inverted = false,
  className = "",
}: PersonaAvatarProps) {
  const key = avatarKey || personaId || "max-barista";
  const displayName = name || label;
  const palette = DEFAULT_ACCENTS[key] ?? { border: "#D9381E", tint: "#FFF5F2" };
  const stroke = accentColor || palette.border;
  const tint = inverted ? "rgba(255,255,255,0.14)" : tintColor || palette.tint;

  const renderAccessory = () => {
    switch (key) {
      case "max-barista":
        return (
          <g>
            <path d="M16 14 L48 14 L46 21 L18 21 Z" fill="#18181B" />
            <rect x="44" y="18" width="11" height="3" rx="1.5" fill={stroke} />
          </g>
        );
      case "oma-helga":
        return (
          <g>
            <circle cx="32" cy="11" r="7" fill="#E5E7EB" stroke="#18181B" strokeWidth="2" />
            <circle cx="24" cy="33" r="5" fill="none" stroke={stroke} strokeWidth="2" />
            <circle cx="40" cy="33" r="5" fill="none" stroke={stroke} strokeWidth="2" />
            <line x1="29" y1="33" x2="35" y2="33" stroke={stroke} strokeWidth="2" />
          </g>
        );
      case "frau-weber":
        return (
          <g className={animated ? "sw-anim-brow" : ""}>
            <line x1="19" y1="27" x2="29" y2="30" stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="45" y1="27" x2="35" y2="30" stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        );
      case "dr-klein":
        return (
          <g>
            <circle cx="32" cy="14" r="5" fill="#FFFFFF" stroke={stroke} strokeWidth="2" />
            <path d="M30 14 H34 M32 12 V16" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case "jana-studentin":
        return (
          <g>
            <path d="M10 34 C10 18 54 18 54 34" fill="none" stroke={stroke} strokeWidth="3" />
            <rect x="7" y="29" width="6" height="11" rx="3" fill={stroke} />
            <rect x="51" y="29" width="6" height="11" rx="3" fill={stroke} />
          </g>
        );
      case "lukas-startup":
        return (
          <g>
            <rect x="17" y="28" width="12" height="9" rx="2.5" fill="none" stroke="#18181B" strokeWidth="2" />
            <rect x="35" y="28" width="12" height="9" rx="2.5" fill="none" stroke="#18181B" strokeWidth="2" />
            <line x1="29" y1="32" x2="35" y2="32" stroke="#18181B" strokeWidth="2" />
          </g>
        );
      case "herr-schneider":
        return (
          <g>
            <polygon points="29,48 35,48 33,57 31,57" fill={stroke} />
          </g>
        );
      case "jonas-debate":
        return (
          <g>
            <circle cx="39" cy="33" r="6" fill="none" stroke={stroke} strokeWidth="2.2" />
            <line x1="44" y1="38" x2="49" y2="43" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );
      default:
        return null;
    }
  };

  const renderEyes = () => {
    if (key === "oma-helga") {
      return (
        <g>
          <path d="M21 33 Q24 29 27 33" fill="none" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M37 33 Q40 29 43 33" fill="none" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    }
    if (key === "max-barista") {
      return (
        <g>
          <path d="M21 32 L27 32" stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="40" cy="32" r="3" fill="#18181B" />
        </g>
      );
    }
    return (
      <g className={animated ? "sw-anim-blink" : ""}>
        <circle cx="24" cy="32" r="3" fill="#18181B" />
        <circle cx="40" cy="32" r="3" fill="#18181B" />
        <circle cx="25" cy="31" r="1" fill="#FFFFFF" />
        <circle cx="41" cy="31" r="1" fill="#FFFFFF" />
      </g>
    );
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={displayName ? `${displayName} avatar` : `${key} avatar`}
      className={`shrink-0 ${animated ? "sw-anim-float" : ""} ${className}`}
    >
      <rect x="2" y="2" width="60" height="60" rx="16" fill={tint} stroke={stroke} strokeWidth="2" />
      {/* Capsule face pill */}
      <rect x="11" y="18" width="42" height="30" rx="15" fill="#FFFDF9" stroke={stroke} strokeWidth="3.5" />
      {renderEyes()}
      {/* Cute expressive mouth */}
      {key === "frau-weber" ? (
        <line x1="27" y1="41" x2="37" y2="41" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
      ) : (
        <path d="M27 39 Q32 44 37 39" fill="none" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
      )}
      {renderAccessory()}
      {/* Tiny bottom name/accent pill */}
      <rect x="14" y="51" width="36" height="9" rx="4.5" fill={stroke} />
      <circle cx="25" cy="55.5" r="1.2" fill="#FFFFFF" opacity="0.85" />
      <circle cx="30" cy="55.5" r="1.2" fill="#FFFFFF" opacity="0.85" />
      <circle cx="35" cy="55.5" r="1.2" fill="#FFFFFF" opacity="0.85" />
      <circle cx="40" cy="55.5" r="1.2" fill="#FFFFFF" opacity="0.85" />
    </svg>
  );
}
