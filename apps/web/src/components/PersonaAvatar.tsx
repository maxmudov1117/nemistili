"use client";

import React, { useId } from "react";

export interface PersonaAvatarProps {
  avatarKey?: string;
  personaId?: string;
  name?: string;
  label?: string;
  size?: number;
  accentColor?: string;
  tintColor?: string;
  animated?: boolean;
  inverted?: boolean;
  ringless?: boolean;
  className?: string;
}

interface PaletteConfig {
  accent: string;
  tint: string;
  bgEnd: string;
}

const DEFAULT_PALETTES: Record<string, PaletteConfig> = {
  "max-barista": { accent: "#E67E22", tint: "#FFF4E8", bgEnd: "#FDE2C4" },
  "oma-helga": { accent: "#DB2777", tint: "#FDF2F8", bgEnd: "#FBCFE8" },
  "frau-weber": { accent: "#DC2626", tint: "#FEF2F2", bgEnd: "#FECACA" },
  "dr-klein": { accent: "#0284C7", tint: "#F0F9FF", bgEnd: "#BAE6FD" },
  "jana-studentin": { accent: "#7C3AED", tint: "#F5F3FF", bgEnd: "#DDD6FE" },
  "lukas-startup": { accent: "#0D9488", tint: "#F0FDFA", bgEnd: "#99F6E4" },
  "herr-schneider": { accent: "#2563EB", tint: "#EFF6FF", bgEnd: "#BFDBFE" },
  "jonas-debate": { accent: "#6D28D9", tint: "#F5F3FF", bgEnd: "#C4B5FD" },
  "anna-baeckerei": { accent: "#E11D48", tint: "#FFF1F2", bgEnd: "#FECDD3" },
  "tim-nachbar": { accent: "#16A34A", tint: "#F0FDF4", bgEnd: "#BBF7D0" },
};

function renderPortraitBody(key: string, accent: string, animated: boolean) {
  const blinkClass = animated ? "sw-anim-blink" : undefined;

  switch (key) {
    /* 1. Max — Friendly Berlin Barista (angled cap, warm stubble, coffee apron) */
    case "max-barista":
      return (
        <g>
          {/* Decorative espresso arc accent */}
          <path d="M67 24 C67 19 72 19 72 14" stroke={accent} strokeWidth="2" strokeLinecap="round" opacity="0.45" />
          <path d="M74 26 C74 21 79 21 79 16" stroke={accent} strokeWidth="1.8" strokeLinecap="round" opacity="0.3" />

          {/* Shoulders & tee */}
          <path d="M16 96 C18 76 31 69 48 69 C65 69 78 76 80 96 Z" fill="#F8FAFC" />
          {/* Coffee apron */}
          <path d="M29 73 L33 96 H63 L67 73 L61 71 L58 80 H38 L35 71 Z" fill="#7C2D12" />
          <rect x="33" y="70" width="4" height="14" rx="2" fill="#9A3412" />
          <rect x="59" y="70" width="4" height="14" rx="2" fill="#9A3412" />
          <rect x="42" y="83" width="12" height="2.4" rx="1.2" fill={accent} opacity="0.9" />

          {/* Neck */}
          <rect x="41" y="58" width="14" height="15" rx="6" fill="#E6B28D" />
          <path d="M41 62 C44 65 52 65 55 62 L55 58 H41 Z" fill="#D49B74" opacity="0.6" />

          {/* Ears */}
          <circle cx="29" cy="45" r="5" fill="#E6B28D" />
          <circle cx="67" cy="45" r="5" fill="#E6B28D" />

          {/* Head */}
          <path d="M30 41 C30 28 38 22 48 22 C58 22 66 28 66 41 C66 55 58 64 48 64 C38 64 30 55 30 41 Z" fill="#F2C3A0" />

          {/* Hair peeking below cap */}
          <path d="M30 41 C29 33 32 28 36 27 L34 39 Z" fill="#3B2314" />
          <path d="M66 41 C67 33 64 28 60 27 L62 39 Z" fill="#3B2314" />

          {/* Angled Berlin Barista Cap */}
          <path d="M29 32 C29 19 37 14 48 14 C59 14 67 19 67 32 L29 32 Z" fill="#1E293B" />
          <path d="M28 30 C40 28 56 28 69 31 L77 35 C76 37 64 36 48 34 C38 33 30 33 28 30 Z" fill={accent} />
          <circle cx="48" cy="14" r="2.2" fill={accent} />

          {/* Warm short stubble beard */}
          <path
            d="M32 49 C33 58 40 64 48 64 C56 64 63 58 64 49 C61 52 57 54 52 54 H44 C39 54 35 52 32 49 Z"
            fill="#5C3A21"
            opacity="0.72"
          />

          {/* Brows */}
          <path d="M37 40 Q41 37.5 45 40" stroke="#3B2314" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M51 40 Q55 37.5 59 40" stroke="#3B2314" strokeWidth="2.1" strokeLinecap="round" />

          {/* Friendly eyes */}
          <g className={blinkClass}>
            <circle cx="41" cy="44.5" r="2.4" fill="#1E293B" />
            <circle cx="55" cy="44.5" r="2.4" fill="#1E293B" />
            <circle cx="41.8" cy="43.6" r="0.85" fill="#FFFFFF" />
            <circle cx="55.8" cy="43.6" r="0.85" fill="#FFFFFF" />
          </g>

          {/* Subtle nose & warm open smile */}
          <path d="M48 45 V50 Q47 51 46 50.5" stroke="#CC8F68" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M42.5 54.5 C44.5 58.2 51.5 58.2 53.5 54.5 Z" fill="#FFFFFF" />
          <path d="M42.5 54.5 C44.5 58.2 51.5 58.2 53.5 54.5" stroke="#7C2D12" strokeWidth="1.3" strokeLinecap="round" fill="none" />

          {/* Warm cheek glow */}
          <ellipse cx="36" cy="49" rx="3" ry="1.8" fill="#F97316" opacity="0.18" />
          <ellipse cx="60" cy="49" rx="3" ry="1.8" fill="#F97316" opacity="0.18" />
        </g>
      );

    /* 2. Oma Helga — Warm German Grandmother (silver bun, round glasses, knit collar, pearls) */
    case "oma-helga":
      return (
        <g>
          {/* Cozy knitted rose cardigan */}
          <path d="M16 96 C19 76 32 69 48 69 C64 69 77 76 80 96 Z" fill="#BE185D" />
          <path d="M36 69 C40 78 56 78 60 69 L57 96 H39 Z" fill="#FDF2F8" />
          <path d="M33 70 C36 79 44 82 48 82 C52 82 60 79 63 70" stroke="#F472B6" strokeWidth="2.4" fill="none" />

          {/* Pearl necklace */}
          <circle cx="40.5" cy="72" r="2" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.6" />
          <circle cx="44" cy="74.5" r="2" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.6" />
          <circle cx="48" cy="75.3" r="2.1" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.6" />
          <circle cx="52" cy="74.5" r="2" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.6" />
          <circle cx="55.5" cy="72" r="2" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="0.6" />

          {/* Neck */}
          <rect x="41.5" y="59" width="13" height="14" rx="5.5" fill="#F0C7B0" />

          {/* High silver hair bun */}
          <circle cx="48" cy="17" r="10.5" fill="#CBD5E1" />
          <circle cx="46" cy="15" r="5" fill="#E2E8F0" opacity="0.8" />
          <path d="M39 22 C43 20 53 20 57 22" stroke={accent} strokeWidth="2.4" strokeLinecap="round" fill="none" />

          {/* Back silver hair */}
          <path d="M27 42 C27 25 36 18 48 18 C60 18 69 25 69 42 C69 50 65 55 62 56 H34 C31 55 27 50 27 42 Z" fill="#94A3B8" />

          {/* Ears */}
          <circle cx="29.5" cy="45" r="4.6" fill="#F0C7B0" />
          <circle cx="66.5" cy="45" r="4.6" fill="#F0C7B0" />
          <circle cx="29.5" cy="48.8" r="1.8" fill="#FFFFFF" />
          <circle cx="66.5" cy="48.8" r="1.8" fill="#FFFFFF" />

          {/* Head */}
          <path d="M31 42 C31 29 38 23 48 23 C58 23 65 29 65 42 C65 55 58 63 48 63 C38 63 31 55 31 42 Z" fill="#F7D5C1" />

          {/* Silver swept bangs */}
          <path d="M30 41 C29 27 38 20 48 21 C58 20 67 27 66 41 C63 32 56 27 48 29 C40 27 33 32 30 41 Z" fill="#E2E8F0" />
          <path d="M35 28 C40 25 45 25 48 28" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />

          {/* Gentle brows */}
          <path d="M36.5 38 Q40.5 36 44 38" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M52 38 Q55.5 36 59.5 38" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" />

          {/* Round gold-rose glasses */}
          <circle cx="40.5" cy="44" r="6.6" fill="#FFFFFF" fillOpacity="0.32" stroke={accent} strokeWidth="2.1" />
          <circle cx="55.5" cy="44" r="6.6" fill="#FFFFFF" fillOpacity="0.32" stroke={accent} strokeWidth="2.1" />
          <path d="M47.1 44 H48.9" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />

          {/* Smiling kind eyes */}
          <path d="M37.5 44.5 Q40.5 41.3 43.5 44.5" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M52.5 44.5 Q55.5 41.3 58.5 44.5" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" fill="none" />

          {/* Nose & rosy cheeks */}
          <path d="M48 45 V49.5 Q47 50.5 46 50" stroke="#D5A087" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <ellipse cx="36" cy="50.5" rx="3.4" ry="2.1" fill="#F472B6" opacity="0.35" />
          <ellipse cx="60" cy="50.5" rx="3.4" ry="2.1" fill="#F472B6" opacity="0.35" />

          {/* Warm smile */}
          <path d="M43 54.5 Q48 59.5 53 54.5" stroke="#9D174D" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        </g>
      );

    /* 3. Frau Weber — Sharp Berlin Hausmeisterin (sleek dark bob, blazer, crimson scarf) */
    case "frau-weber":
      return (
        <g>
          {/* Tailored charcoal blazer & crisp blouse */}
          <path d="M16 96 C19 76 31 69 48 69 C65 69 77 76 80 96 Z" fill="#1E293B" />
          <polygon points="39,69 48,88 57,69" fill="#FFFFFF" />
          <path d="M34 69 L45 86 L37 96" stroke="#334155" strokeWidth="2.5" fill="none" />
          <path d="M62 69 L51 86 L59 96" stroke="#334155" strokeWidth="2.5" fill="none" />

          {/* Crimson scarf accent */}
          <path d="M39 70 C44 75 52 75 57 70 L59 75 C52 80 44 80 37 75 Z" fill={accent} />
          <path d="M51 76 L56 90 L50 92 L46 77 Z" fill="#B91C1C" />

          {/* Neck */}
          <rect x="42" y="58" width="12" height="14" rx="5" fill="#E9BFA4" />

          {/* Sleek dark bob back */}
          <path d="M26 42 C26 24 35 17 48 17 C61 17 70 24 70 42 C70 55 68 62 64 65 H32 C28 62 26 55 26 42 Z" fill="#0F172A" />

          {/* Head */}
          <path d="M31.5 41 C31.5 29 38.5 23 48 23 C57.5 23 64.5 29 64.5 41 C64.5 54 57 62.5 48 62.5 C39 62.5 31.5 54 31.5 41 Z" fill="#F4CBB0" />

          {/* Sharp side-parted bob front */}
          <path d="M29 43 C28 24 38 19 51 20 C62 21 68 29 67 45 C65 36 60 28 50 28 C41 28 34 32 29 43 Z" fill="#1E293B" />
          <path d="M39 24 C44 21.5 51 22 57 25" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />

          {/* Poised brows */}
          <g className={animated ? "sw-anim-brow" : undefined}>
            <path d="M36 39 L44.5 41" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M60 39 L51.5 41" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* Focused eyes */}
          <g className={blinkClass}>
            <circle cx="40.5" cy="44.5" r="2.3" fill="#0F172A" />
            <circle cx="55.5" cy="44.5" r="2.3" fill="#0F172A" />
            <circle cx="41.3" cy="43.6" r="0.8" fill="#FFFFFF" />
            <circle cx="56.3" cy="43.6" r="0.8" fill="#FFFFFF" />
          </g>

          {/* Minimalist red half-frame glasses */}
          <path d="M34.5 42.5 H46.5" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <path d="M49.5 42.5 H61.5" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <path d="M46.5 43.2 H49.5" stroke={accent} strokeWidth="1.6" />

          {/* Nose & composed confident smirk */}
          <path d="M48 45 V50 L46.5 50.5" stroke="#CE9679" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M43.5 55 Q49 56.5 54 53.5" stroke="#991B1B" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        </g>
      );

    /* 4. Dr. Klein — Calm German Physician (white coat, teal scrubs, silver stethoscope) */
    case "dr-klein":
      return (
        <g>
          {/* Medical coat over teal top */}
          <path d="M16 96 C19 76 31 69 48 69 C65 69 77 76 80 96 Z" fill="#FFFFFF" />
          <polygon points="38,69 48,91 58,69" fill="#0284C7" />
          <path d="M37 69 L30 96" stroke="#CBD5E1" strokeWidth="2" />
          <path d="M59 69 L66 96" stroke="#CBD5E1" strokeWidth="2" />
          <path d="M38 69 L45 86 L40 87 L33 71 Z" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1" />
          <path d="M58 69 L51 86 L56 87 L63 71 Z" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1" />

          {/* Stethoscope draped around neck */}
          <path d="M35 71 C33 82 37 88 43 89" stroke="#334155" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M61 71 C63 82 59 88 53 89" stroke="#334155" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <circle cx="43" cy="89" r="3.4" fill="#94A3B8" stroke="#1E293B" strokeWidth="1.2" />
          <rect x="51" y="86.5" width="4.5" height="6" rx="2" fill="#64748B" />

          {/* Subtle medical cross badge on coat */}
          <path d="M27 83 H33 M30 80 V86" stroke={accent} strokeWidth="2" strokeLinecap="round" />

          {/* Neck */}
          <rect x="41.5" y="58" width="13" height="14" rx="5" fill="#EAC1A5" />

          {/* Ears */}
          <circle cx="29.5" cy="44.5" r="4.8" fill="#EAC1A5" />
          <circle cx="66.5" cy="44.5" r="4.8" fill="#EAC1A5" />

          {/* Head */}
          <path d="M31 41 C31 28 38 22 48 22 C58 22 65 28 65 41 C65 55 57.5 63.5 48 63.5 C38.5 63.5 31 55 31 41 Z" fill="#F4CBAF" />

          {/* Neatly parted brown hair */}
          <path d="M29.5 40 C28.5 24 37 18 48 18 C59 18 67.5 24 66.5 40 C64 31 58 26 48 27 C42 27.5 38 29 35 32 L32 39 Z" fill="#4B3621" />
          <path d="M39 24 C45 20.5 54 21 60 26" stroke="#6B4F35" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />

          {/* Calm brows */}
          <path d="M37 39 Q40.5 37.2 44.5 39" stroke="#4B3621" strokeWidth="2" strokeLinecap="round" />
          <path d="M51.5 39 Q55.5 37.2 59 39" stroke="#4B3621" strokeWidth="2" strokeLinecap="round" />

          {/* Reassuring eyes */}
          <g className={blinkClass}>
            <circle cx="40.8" cy="44" r="2.3" fill="#0F172A" />
            <circle cx="55.2" cy="44" r="2.3" fill="#0F172A" />
            <circle cx="41.6" cy="43.1" r="0.85" fill="#FFFFFF" />
            <circle cx="56" cy="43.1" r="0.85" fill="#FFFFFF" />
          </g>

          {/* Nose & gentle reassuring smile */}
          <path d="M48 45 V50 Q47 51 46 50.3" stroke="#CC9675" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M42.5 54.5 Q48 58.8 53.5 54.5" stroke="#7C2D12" strokeWidth="2" strokeLinecap="round" fill="none" />
        </g>
      );

    /* 5. Jana — Energetic Student (wavy chestnut hair, violet over-ear headphones, casual jacket) */
    case "jana-studentin":
      return (
        <g>
          {/* Casual bomber jacket & white tee */}
          <path d="M16 96 C19 76 31 69 48 69 C65 69 77 76 80 96 Z" fill="#5B21B6" />
          <path d="M37 69 H59 L56 96 H40 Z" fill="#FFFFFF" />
          <path d="M34 69 L37 78" stroke="#A78BFA" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M62 69 L59 78" stroke="#A78BFA" strokeWidth="2.5" strokeLinecap="round" />

          {/* Back wavy chestnut hair */}
          <path d="M24 44 C23 24 34 16 48 16 C62 16 73 24 72 44 C72 60 70 72 64 76 H32 C26 72 24 60 24 44 Z" fill="#6D3B27" />

          {/* Neck */}
          <rect x="42" y="58" width="12" height="14" rx="5" fill="#EBBFA2" />

          {/* Head */}
          <path d="M31.5 41.5 C31.5 29 38.5 23 48 23 C57.5 23 64.5 29 64.5 41.5 C64.5 54.5 57.5 62.5 48 62.5 C38.5 62.5 31.5 54.5 31.5 41.5 Z" fill="#F5CFB5" />

          {/* Wavy bangs framing face */}
          <path d="M30 43 C29 26 39 20 50 21 C61 22 67 29 66 43 C63 34 57 29 48 28 C41 29 35 33 30 43 Z" fill="#7C452E" />
          <path d="M35 28 C40 24 46 24 51 26" stroke="#A16247" strokeWidth="1.6" strokeLinecap="round" opacity="0.6" />

          {/* Stylish over-ear headphones */}
          <path d="M25.5 42 C25.5 19 70.5 19 70.5 42" stroke={accent} strokeWidth="4.2" fill="none" strokeLinecap="round" />
          <rect x="21.5" y="37" width="9.5" height="16.5" rx="4.75" fill={accent} stroke="#4C1D95" strokeWidth="1.4" />
          <rect x="65" y="37" width="9.5" height="16.5" rx="4.75" fill={accent} stroke="#4C1D95" strokeWidth="1.4" />
          <rect x="24" y="41" width="3" height="8" rx="1.5" fill="#DDD6FE" opacity="0.7" />
          <rect x="69" y="41" width="3" height="8" rx="1.5" fill="#DDD6FE" opacity="0.7" />

          {/* Bright brows & eyes */}
          <path d="M37 39 Q40.5 36.8 44.5 39" stroke="#5A2D1C" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M51.5 39 Q55.5 36.8 59 39" stroke="#5A2D1C" strokeWidth="1.9" strokeLinecap="round" />
          <g className={blinkClass}>
            <circle cx="40.8" cy="44.2" r="2.5" fill="#1E1B4B" />
            <circle cx="55.2" cy="44.2" r="2.5" fill="#1E1B4B" />
            <circle cx="41.6" cy="43.2" r="0.95" fill="#FFFFFF" />
            <circle cx="56" cy="43.2" r="0.95" fill="#FFFFFF" />
          </g>

          {/* Subtle blush & happy bright smile */}
          <ellipse cx="36" cy="50" rx="3.2" ry="1.9" fill="#EC4899" opacity="0.22" />
          <ellipse cx="60" cy="50" rx="3.2" ry="1.9" fill="#EC4899" opacity="0.22" />
          <path d="M42.5 53.5 C44.5 58.2 51.5 58.2 53.5 53.5 Z" fill="#FFFFFF" />
          <path d="M42.5 53.5 C44.5 58.2 51.5 58.2 53.5 53.5" stroke="#7C2D12" strokeWidth="1.3" strokeLinecap="round" fill="none" />
        </g>
      );

    /* 6. Lukas — Berlin Startup Colleague (tousled hair, square glasses, teal hoodie) */
    case "lukas-startup":
      return (
        <g>
          {/* Minimalist teal hoodie + drawstrings */}
          <path d="M16 96 C19 75 31 68 48 68 C65 68 77 75 80 96 Z" fill={accent} />
          <path d="M35 69 C39 77 57 77 61 69" fill="#0F766E" />
          <line x1="43" y1="74" x2="42" y2="88" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" opacity="0.9" />
          <line x1="53" y1="74" x2="54" y2="88" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" opacity="0.9" />

          {/* Neck */}
          <rect x="41.5" y="58" width="13" height="14" rx="5" fill="#E8BA97" />

          {/* Ears */}
          <circle cx="29.5" cy="44.5" r="4.8" fill="#E8BA97" />
          <circle cx="66.5" cy="44.5" r="4.8" fill="#E8BA97" />

          {/* Head */}
          <path d="M31 41 C31 28 38 22.5 48 22.5 C58 22.5 65 28 65 41 C65 55 57.5 63.5 48 63.5 C38.5 63.5 31 55 31 41 Z" fill="#F3C7A6" />

          {/* Tousled modern hair */}
          <path
            d="M29 40 C27 25 36 16 49 17 C60 16 68 23 67 39 C64 31 59 27 53 27 C49 23 43 24 38 28 C34 29 31 34 29 40 Z"
            fill="#1F2937"
          />
          <path d="M40 20 Q46 14 53 19" stroke="#1F2937" strokeWidth="4" strokeLinecap="round" fill="none" />

          {/* Modern rectangular glasses */}
          <rect x="33.5" y="38.5" width="12.5" height="9.5" rx="2.6" fill="#FFFFFF" fillOpacity="0.28" stroke="#0F172A" strokeWidth="2.1" />
          <rect x="50" y="38.5" width="12.5" height="9.5" rx="2.6" fill="#FFFFFF" fillOpacity="0.28" stroke="#0F172A" strokeWidth="2.1" />
          <line x1="46" y1="43" x2="50" y2="43" stroke="#0F172A" strokeWidth="2.1" />

          {/* Eyes */}
          <g className={blinkClass}>
            <circle cx="39.8" cy="43.5" r="2.2" fill="#0F172A" />
            <circle cx="56.2" cy="43.5" r="2.2" fill="#0F172A" />
            <circle cx="40.6" cy="42.6" r="0.8" fill="#FFFFFF" />
            <circle cx="57" cy="42.6" r="0.8" fill="#FFFFFF" />
          </g>

          {/* Relaxed brows, nose & grin */}
          <path d="M36 35.5 Q40 33.8 44 35.5" stroke="#1F2937" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M52 35.5 Q56 33.8 60 35.5" stroke="#1F2937" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M48 45 V50 Q47 51 46 50.4" stroke="#CC926E" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M42.5 54 Q48 58.6 54 54" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        </g>
      );

    /* 7. Herr Schneider — Executive HR Director (salt-and-pepper hair, crisp suit, cobalt tie) */
    case "herr-schneider":
      return (
        <g>
          {/* Charcoal executive suit & white shirt */}
          <path d="M15 96 C18 75 31 68 48 68 C65 68 78 75 81 96 Z" fill="#1E293B" />
          <polygon points="37,68 48,96 59,68" fill="#FFFFFF" />
          {/* Cobalt tie */}
          <polygon points="45.5,73 50.5,73 52,92 48,96 44,92" fill={accent} />
          <polygon points="44.5,69 51.5,69 50,74 46,74" fill="#1D4ED8" />
          {/* Suit lapels */}
          <path d="M37 68 L44 87 L35 90 L29 73 Z" fill="#0F172A" />
          <path d="M59 68 L52 87 L61 90 L67 73 Z" fill="#0F172A" />

          {/* Neck */}
          <rect x="41.5" y="57.5" width="13" height="14" rx="5" fill="#E6B89C" />

          {/* Ears */}
          <circle cx="29.5" cy="44" r="4.8" fill="#E6B89C" />
          <circle cx="66.5" cy="44" r="4.8" fill="#E6B89C" />

          {/* Head */}
          <path d="M31 40.5 C31 28 38 22 48 22 C58 22 65 28 65 40.5 C65 54.5 57.5 63.5 48 63.5 C38.5 63.5 31 54.5 31 40.5 Z" fill="#F0C7AC" />

          {/* Groomed salt-and-pepper hair */}
          <path d="M29.5 39 C29 23 38 17 48.5 17.5 C59 18 67 24 66.5 39 C64 30 57 25 48 25.5 C39 25.5 32 30 29.5 39 Z" fill="#334155" />
          {/* Silver temples */}
          <path d="M30 34 L33 41 L31 42 L29 36 Z" fill="#CBD5E1" />
          <path d="M66 34 L63 41 L65 42 L67 36 Z" fill="#CBD5E1" />
          <path d="M38 23 C45 20 53 20.5 59 24" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />

          {/* Sharp brows */}
          <path d="M36.5 38.5 L44.5 39.2" stroke="#334155" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M59.5 38.5 L51.5 39.2" stroke="#334155" strokeWidth="2.1" strokeLinecap="round" />

          {/* Eyes */}
          <g className={blinkClass}>
            <circle cx="40.8" cy="43.8" r="2.25" fill="#0F172A" />
            <circle cx="55.2" cy="43.8" r="2.25" fill="#0F172A" />
            <circle cx="41.6" cy="42.9" r="0.8" fill="#FFFFFF" />
            <circle cx="56" cy="42.9" r="0.8" fill="#FFFFFF" />
          </g>

          {/* Nose & composed confident smile */}
          <path d="M48 45 V50 Q47 51 46 50.4" stroke="#CA9376" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M43 54.8 Q48 57.6 53 54.2" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" fill="none" />
        </g>
      );

    /* 9. Anna — Warm A1 Bakery Assistant (apron, bun, friendly smile) */
    case "anna-baeckerei":
      return (
        <g>
          {/* Bun hair behind head */}
          <circle cx="48" cy="18" r="10" fill="#8B5A2B" />
          {/* Shoulders & blouse */}
          <path d="M16 96 C19 76 31 69 48 69 C65 69 77 76 80 96 Z" fill="#FFF7ED" />
          {/* Bakery apron */}
          <path d="M30 73 L34 96 H62 L66 73 L60 72 L58 80 H38 L36 72 Z" fill={accent} />
          <rect x="41" y="83" width="14" height="3" rx="1.5" fill="#FFFFFF" opacity="0.85" />
          {/* Neck */}
          <rect x="41" y="58" width="14" height="14" rx="6" fill="#EFC3A4" />
          {/* Ears */}
          <circle cx="29" cy="45" r="4.8" fill="#EFC3A4" />
          <circle cx="67" cy="45" r="4.8" fill="#EFC3A4" />
          {/* Head */}
          <path d="M30 41 C30 28 38 22 48 22 C58 22 66 28 66 41 C66 55 58 63 48 63 C38 63 30 55 30 41 Z" fill="#F8D2B5" />
          {/* Soft fringe */}
          <path d="M30 40 C30 26 39 20 48 20 C57 20 66 26 66 40 C62 32 54 30 48 31 C42 30 34 32 30 40 Z" fill="#8B5A2B" />
          {/* Eyes */}
          <g className={blinkClass} style={{ transformOrigin: "48px 43px" }}>
            <circle cx="40.5" cy="43" r="2.6" fill="#1E293B" />
            <circle cx="55.5" cy="43" r="2.6" fill="#1E293B" />
            <circle cx="41.4" cy="42.1" r="0.9" fill="#FFFFFF" />
            <circle cx="56.4" cy="42.1" r="0.9" fill="#FFFFFF" />
          </g>
          {/* Rosy cheeks */}
          <circle cx="35.5" cy="50" r="3.2" fill="#FB7185" opacity="0.28" />
          <circle cx="60.5" cy="50" r="3.2" fill="#FB7185" opacity="0.28" />
          {/* Warm smile */}
          <path d="M42.5 53.5 Q48 59 53.5 53.5" stroke="#9F1239" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        </g>
      );

    /* 10. Tim — Friendly A1 Young Neighbor (hoodie, bright eyes, neat hair) */
    case "tim-nachbar":
      return (
        <g>
          {/* Hoodie shoulders */}
          <path d="M16 96 C19 76 31 69 48 69 C65 69 77 76 80 96 Z" fill={accent} />
          <path d="M36 69 L48 82 L60 69 Z" fill="#F0FDF4" opacity="0.9" />
          <line x1="43" y1="74" x2="43" y2="85" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
          <line x1="53" y1="74" x2="53" y2="85" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
          {/* Neck */}
          <rect x="41" y="58" width="14" height="14" rx="6" fill="#E3B18E" />
          {/* Ears */}
          <circle cx="29" cy="45" r="4.8" fill="#E3B18E" />
          <circle cx="67" cy="45" r="4.8" fill="#E3B18E" />
          {/* Head */}
          <path d="M30 41 C30 28 38 22 48 22 C58 22 66 28 66 41 C66 55 58 63 48 63 C38 63 30 55 30 41 Z" fill="#F2C6A5" />
          {/* Short tousled hair */}
          <path d="M29 40 C28 26 37 18 49 18 C61 18 68 27 67 40 C63 31 55 29 48 29 C40 29 33 32 29 40 Z" fill="#374151" />
          {/* Eyes */}
          <g className={blinkClass} style={{ transformOrigin: "48px 43px" }}>
            <circle cx="40.5" cy="43" r="2.7" fill="#111827" />
            <circle cx="55.5" cy="43" r="2.7" fill="#111827" />
            <circle cx="41.4" cy="42.1" r="0.95" fill="#FFFFFF" />
            <circle cx="56.4" cy="42.1" r="0.95" fill="#FFFFFF" />
          </g>
          {/* Eyebrows */}
          <path d="M36 37 Q40.5 35 45 37" stroke="#374151" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M51 37 Q55.5 35 60 37" stroke="#374151" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          {/* Friendly grin */}
          <path d="M41.5 53 Q48 59.5 54.5 53" stroke="#14532D" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        </g>
      );

    /* 8. Jonas — Charismatic Debate Club Speaker (curly hair, round glasses, turtleneck) */
    case "jonas-debate":
    default:
      return (
        <g>
          {/* Dark plum turtleneck */}
          <path d="M16 96 C19 76 31 69 48 69 C65 69 77 76 80 96 Z" fill="#312E81" />
          <path d="M38 64 H58 V75 C54 78 42 78 38 75 Z" fill="#4C1D95" />
          <path d="M38 69 C43 72 53 72 58 69" stroke="#6D28D9" strokeWidth="1.6" fill="none" />

          {/* Curly textured hair crown */}
          <circle cx="34" cy="27" r="8" fill="#2E1A12" />
          <circle cx="43" cy="20" r="8.5" fill="#2E1A12" />
          <circle cx="53" cy="20" r="8.5" fill="#2E1A12" />
          <circle cx="62" cy="27" r="8" fill="#2E1A12" />
          <circle cx="30" cy="36" r="6" fill="#2E1A12" />
          <circle cx="66" cy="36" r="6" fill="#2E1A12" />

          {/* Neck */}
          <rect x="42" y="57.5" width="12" height="10" rx="4" fill="#D9A382" />

          {/* Ears */}
          <circle cx="29.5" cy="45" r="4.5" fill="#D9A382" />
          <circle cx="66.5" cy="45" r="4.5" fill="#D9A382" />

          {/* Head */}
          <path d="M31 41.5 C31 29.5 38 24 48 24 C58 24 65 29.5 65 41.5 C65 54.5 57.5 63 48 63 C38.5 63 31 54.5 31 41.5 Z" fill="#E8B696" />

          {/* Curled fringe highlight */}
          <path d="M34 30 C39 26 44 26 48 28 C52 26 57 26 62 30" stroke="#4A2E20" strokeWidth="2.5" strokeLinecap="round" fill="none" />

          {/* Expressive brows */}
          <path d="M36.5 37.5 Q40.5 34.8 44.5 37.5" stroke="#2E1A12" strokeWidth="2" strokeLinecap="round" />
          <path d="M51.5 37.5 Q55.5 36.2 59.5 38" stroke="#2E1A12" strokeWidth="2" strokeLinecap="round" />

          {/* Round intellectual glasses */}
          <circle cx="40.5" cy="44" r="6.4" fill="#FFFFFF" fillOpacity="0.22" stroke={accent} strokeWidth="2.1" />
          <circle cx="55.5" cy="44" r="6.4" fill="#FFFFFF" fillOpacity="0.22" stroke={accent} strokeWidth="2.1" />
          <line x1="46.9" y1="44" x2="49.1" y2="44" stroke={accent} strokeWidth="2.1" />

          {/* Bright curious eyes */}
          <g className={blinkClass}>
            <circle cx="40.5" cy="44" r="2.2" fill="#0F172A" />
            <circle cx="55.5" cy="44" r="2.2" fill="#0F172A" />
            <circle cx="41.3" cy="43.1" r="0.85" fill="#FFFFFF" />
            <circle cx="56.3" cy="43.1" r="0.85" fill="#FFFFFF" />
          </g>

          {/* Nose & curious debate grin */}
          <path d="M48 45.5 V50 Q47 51 46 50.3" stroke="#BD8361" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M42.5 54 Q48.5 59 54.5 53.5" stroke="#2E1A12" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        </g>
      );
  }
}

/**
 * Modern Sprachwerk AI Audio-Orb + Editorial Vector Portrait for the 8 German personas.
 * Completely distinct from horizontal capsule-pill mascots; scales crisply from 34px to 144px.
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
  ringless = false,
  className = "",
}: PersonaAvatarProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `sw-portrait-clip-${safeId}`;
  const gradId = `sw-portrait-bg-${safeId}`;

  const key = avatarKey || personaId || "max-barista";
  const displayName = name || label;
  const palette = DEFAULT_PALETTES[key] ?? {
    accent: "#4F46E5",
    tint: "#EEF2FF",
    bgEnd: "#C7D2FE",
  };
  const stroke = accentColor || palette.accent;
  const bgStart = inverted ? "#F8FAFC" : tintColor || palette.tint;
  const bgEnd = inverted ? palette.bgEnd : palette.bgEnd;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={displayName ? `${displayName} portrait` : `${key} portrait`}
      className={`shrink-0 ${animated && !ringless ? "sw-anim-float" : ""} ${className}`}
      style={{ display: "block" }}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="48" cy="48" r={ringless ? "48" : "39.5"} />
        </clipPath>
        <radialGradient id={gradId} cx="35%" cy="25%" r="80%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor={bgStart} />
          <stop offset="100%" stopColor={bgEnd} />
        </radialGradient>
      </defs>

      {/* Outer concentric AI Audio-Orb ring (omitted inside AnimatedPersonaStage's orb core) */}
      {!ringless && (
        <g>
          <circle
            cx="48"
            cy="48"
            r="45.5"
            stroke={inverted ? "rgba(255,255,255,0.45)" : stroke}
            strokeWidth="1.6"
            strokeOpacity={inverted ? "0.9" : "0.35"}
            strokeDasharray="18 7 8 7"
          />
          <circle
            cx="48"
            cy="48"
            r="41.5"
            stroke={inverted ? "rgba(255,255,255,0.88)" : stroke}
            strokeWidth="2.4"
          />
          {/* Subtle orbital voice-node dots */}
          <circle cx="80.5" cy="16.5" r="2.7" fill={inverted ? "#FFFFFF" : stroke} />
          <circle cx="13" cy="76" r="2.1" fill={inverted ? "#E0E7FF" : stroke} opacity="0.65" />
        </g>
      )}

      {/* Portrait background + subtle editorial arc + character */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="96" height="96" fill={`url(#${gradId})`} />
        <circle cx="48" cy="46" r="28" fill={stroke} opacity="0.09" />
        {renderPortraitBody(key, stroke, animated)}
      </g>
    </svg>
  );
}
