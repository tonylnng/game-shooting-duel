import { GearSlot } from '../core/types';

export const SLOT_META: Record<
  GearSlot,
  { icon: string; shortLabel: string; sectionTitle: string }
> = {
  WEAPON: {
    icon: '🎯',
    shortLabel: '武器',
    sectionTitle: '狙擊武器 • WEAPONS',
  },
  TOP: {
    icon: '🧥',
    shortLabel: '上衣',
    sectionTitle: '戰術上衣 • TOPS',
  },
  PANTS: {
    icon: '👖',
    shortLabel: '下裝',
    sectionTitle: '戰鬥下裝 • PANTS',
  },
  SHOES: {
    icon: '👟',
    shortLabel: '戰靴',
    sectionTitle: '敏捷戰靴 • SHOES',
  },
};

/**
 * Returns crisp, custom-illustrated colored SVG artwork for every gear item in GEAR_CATALOG.
 */
export function renderGearSvg(gearId: string, size = 64): string {
  const svgs: Record<string, string> = {
    // WEAPONS
    wpn_carbine: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <rect x="6" y="40" width="22" height="10" rx="3" fill="#92400e" stroke="#111827" stroke-width="2.5"/>
        <rect x="24" y="36" width="28" height="10" rx="2" fill="#475569" stroke="#111827" stroke-width="2.5"/>
        <rect x="50" y="38" width="24" height="5" rx="1.5" fill="#94a3b8" stroke="#111827" stroke-width="2"/>
        <rect x="28" y="26" width="18" height="7" rx="3" fill="#1e293b" stroke="#111827" stroke-width="2"/>
        <circle cx="46" cy="29.5" r="3" fill="#38bdf8"/>
        <path d="M32 46 L29 56 L36 56 L38 46 Z" fill="#334155" stroke="#111827" stroke-width="2"/>
      </svg>`,

    wpn_piercer: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M5 42 L24 38 L24 50 L8 52 Z" fill="#b45309" stroke="#111827" stroke-width="2.5"/>
        <rect x="23" y="35" width="30" height="12" rx="2" fill="#d97706" stroke="#111827" stroke-width="2.5"/>
        <rect x="52" y="38" width="21" height="6" fill="#78350f" stroke="#111827" stroke-width="2"/>
        <rect x="70" y="36" width="6" height="10" rx="1" fill="#1e293b" stroke="#111827" stroke-width="2"/>
        <rect x="27" y="24" width="22" height="8" rx="3" fill="#0f172a" stroke="#111827" stroke-width="2"/>
        <circle cx="49" cy="28" r="3.5" fill="#22d3ee"/>
        <rect x="33" y="39" width="12" height="4" rx="2" fill="#22d3ee"/>
        <path d="M36 47 L34 59 L42 59 L43 47 Z" fill="#1e293b" stroke="#111827" stroke-width="2"/>
      </svg>`,

    wpn_railgun: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M6 40 L22 35 L25 49 L9 51 Z" fill="#0f172a" stroke="#22d3ee" stroke-width="2"/>
        <rect x="22" y="33" width="34" height="14" rx="3" fill="#1e293b" stroke="#111827" stroke-width="2.5"/>
        <rect x="55" y="35" width="20" height="4" rx="1" fill="#06b6d4" stroke="#111827" stroke-width="1.8"/>
        <rect x="55" y="42" width="20" height="4" rx="1" fill="#06b6d4" stroke="#111827" stroke-width="1.8"/>
        <rect x="28" y="38" width="22" height="4" rx="2" fill="#38bdf8"/>
        <rect x="27" y="22" width="24" height="8" rx="4" fill="#0284c7" stroke="#111827" stroke-width="2"/>
        <circle cx="51" cy="26" r="3.5" fill="#fde047"/>
        <path d="M34 47 L31 59 L40 59 L42 47 Z" fill="#0ea5e9" stroke="#111827" stroke-width="2"/>
      </svg>`,

    // TOPS
    top_tracksuit: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M24 18 L33 14 L40 26 L47 14 L56 18 L68 34 L59 41 L53 31 L53 64 L27 64 L27 31 L21 41 L12 34 Z" fill="#facc15" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M34 15 L40 34 L46 15 L46 64 L34 64 Z" fill="#18181b"/>
        <line x1="29" y1="30" x2="29" y2="62" stroke="#18181b" stroke-width="3"/>
        <line x1="51" y1="30" x2="51" y2="62" stroke="#18181b" stroke-width="3"/>
      </svg>`,

    top_flak: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M22 17 L33 13 L40 24 L47 13 L58 17 L70 35 L60 43 L54 32 L56 66 L24 66 L26 32 L20 43 L10 35 Z" fill="#ef4444" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="30" y="28" width="20" height="24" rx="3" fill="#1e293b" stroke="#111827" stroke-width="2"/>
        <rect x="33" y="33" width="14" height="5" rx="1.5" fill="#fbbf24"/>
        <rect x="33" y="42" width="14" height="5" rx="1.5" fill="#fbbf24"/>
      </svg>`,

    top_cyber: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M20 16 L33 12 L40 25 L47 12 L60 16 L71 34 L61 43 L54 32 L55 66 L25 66 L26 32 L19 43 L9 34 Z" fill="#06b6d4" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M33 14 L40 32 L47 14 L48 66 L32 66 Z" fill="#0f172a"/>
        <circle cx="40" cy="39" r="6" fill="#22d3ee" stroke="#ffffff" stroke-width="2"/>
        <circle cx="22" cy="23" r="4" fill="#fde047" stroke="#111827" stroke-width="1.8"/>
        <circle cx="58" cy="23" r="4" fill="#fde047" stroke="#111827" stroke-width="1.8"/>
      </svg>`,

    // PANTS
    pnt_track: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M24 14 L56 14 L61 66 L44 66 L40 34 L36 66 L19 66 Z" fill="#1e293b" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="24" y="14" width="32" height="7" fill="#0f172a" stroke="#111827" stroke-width="2"/>
        <rect x="36" y="14" width="8" height="7" fill="#fbbf24"/>
        <line x1="23" y1="22" x2="21" y2="64" stroke="#facc15" stroke-width="3"/>
        <line x1="57" y1="22" x2="59" y2="64" stroke="#facc15" stroke-width="3"/>
      </svg>`,

    pnt_cargo: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M23 14 L57 14 L62 66 L44 66 L40 34 L36 66 L18 66 Z" fill="#78350f" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="17" y="33" width="10" height="14" rx="2" fill="#b45309" stroke="#111827" stroke-width="2"/>
        <rect x="53" y="33" width="10" height="14" rx="2" fill="#b45309" stroke="#111827" stroke-width="2"/>
        <rect x="35" y="14" width="10" height="7" fill="#f97316" stroke="#111827" stroke-width="1.8"/>
      </svg>`,

    pnt_stealth: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M23 14 L57 14 L62 66 L44 66 L40 34 L36 66 L18 66 Z" fill="#0f172a" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="21" y="38" width="12" height="14" rx="3" fill="#22d3ee" stroke="#111827" stroke-width="2"/>
        <rect x="47" y="38" width="12" height="14" rx="3" fill="#22d3ee" stroke="#111827" stroke-width="2"/>
        <rect x="23" y="14" width="34" height="7" fill="#38bdf8" stroke="#111827" stroke-width="2"/>
      </svg>`,

    // SHOES
    sho_boots: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M20 20 L38 20 L40 44 L62 50 L64 60 L18 60 Z" fill="#18181b" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="18" y="57" width="46" height="6" rx="2" fill="#f8fafc" stroke="#111827" stroke-width="2"/>
        <rect x="20" y="24" width="19" height="5" fill="#facc15"/>
        <line x1="38" y1="32" x2="45" y2="32" stroke="#facc15" stroke-width="3" stroke-linecap="round"/>
        <line x1="39" y1="39" x2="47" y2="39" stroke="#facc15" stroke-width="3" stroke-linecap="round"/>
      </svg>`,

    sho_runners: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M18 28 L37 26 L43 43 L65 48 L66 59 L16 59 Z" fill="#ef4444" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="15" y="56" width="52" height="7" rx="3" fill="#fde047" stroke="#111827" stroke-width="2"/>
        <path d="M25 44 L44 38 L38 49 L52 47" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,

    sho_jetboots: `
      <svg width="${size}" height="${size}" viewBox="0 0 80 80" fill="none">
        <path d="M20 18 L40 18 L43 43 L65 49 L66 59 L18 59 Z" fill="#7c3aed" stroke="#111827" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="17" y="57" width="50" height="7" rx="3" fill="#22d3ee" stroke="#111827" stroke-width="2"/>
        <circle cx="25" cy="50" r="5" fill="#38bdf8" stroke="#ffffff" stroke-width="1.8"/>
        <path d="M21 25 L40 25" stroke="#f0abfc" stroke-width="4"/>
      </svg>`,
  };

  return (
    svgs[gearId] ??
    `<svg width="${size}" height="${size}" viewBox="0 0 80 80"><circle cx="40" cy="40" r="24" fill="#64748b"/></svg>`
  );
}
