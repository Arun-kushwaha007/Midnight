/**
 * Original, copyright-safe minimal SVG companion mascots.
 * Uses Midnight CSS custom properties so each mascot adapts to the active palette.
 */
export const MINIMAL_SVGS = {
  moon: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <circle cx="32" cy="32" r="24" fill="var(--midnight-surface, #343746)" stroke="var(--midnight-accent, #caa8fa)" stroke-width="2"/>
    <path d="M36 16a16 16 0 1 0 10 28.4A13.5 13.5 0 0 1 36 16Z" fill="var(--midnight-accent, #caa8fa)"/>
    <path d="M25 32q2 2 4 0M34 33q2 2 4 0" fill="none" stroke="var(--midnight-bg, #282a36)" stroke-width="2" stroke-linecap="round"/>
    <path d="M28 38q3 2.5 6 0" fill="none" stroke="var(--midnight-bg, #282a36)" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="45" cy="19" r="2" fill="var(--midnight-link, #8be9fd)"/>
    <circle cx="50" cy="26" r="1.4" fill="var(--midnight-text, #f8f8f2)"/>
  </svg>`,

  cat: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <path d="M16 28L19 12l12 10h2l12-10 3 16c1 14-5 24-16 24S15 42 16 28Z" fill="var(--midnight-surface, #343746)" stroke="var(--midnight-accent, #caa8fa)" stroke-width="2" stroke-linejoin="round"/>
    <path d="M20 24l1.5-7 6 5M44 24l-1.5-7-6 5" fill="var(--midnight-accent, #caa8fa)" opacity="0.5"/>
    <path d="M23 34q2.5-2.5 5 0M36 34q2.5-2.5 5 0" fill="none" stroke="var(--midnight-text, #f8f8f2)" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M30 39h4l-2 2.5Z" fill="var(--midnight-accent, #caa8fa)"/>
    <path d="M12 37h9M13 42h8M43 37h9M43 42h8" stroke="var(--midnight-link, #8be9fd)" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,

  mug: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <path d="M24 17q-2-4 0-8M32 15q-2-4 0-8M40 17q-2-4 0-8" fill="none" stroke="var(--midnight-link, #8be9fd)" stroke-width="2" stroke-linecap="round"/>
    <rect x="14" y="23" width="30" height="27" rx="7" fill="var(--midnight-surface, #343746)" stroke="var(--midnight-accent, #caa8fa)" stroke-width="2"/>
    <path d="M44 29h4a5.5 5.5 0 0 1 0 11h-4" fill="none" stroke="var(--midnight-accent, #caa8fa)" stroke-width="2.2"/>
    <circle cx="24" cy="36" r="2" fill="var(--midnight-text, #f8f8f2)"/>
    <circle cx="34" cy="36" r="2" fill="var(--midnight-text, #f8f8f2)"/>
    <path d="M26 41q3 2.5 6 0" fill="none" stroke="var(--midnight-text, #f8f8f2)" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="12" y1="53" x2="48" y2="53" stroke="var(--midnight-accent, #caa8fa)" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  ghost: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <path d="M16 32a16 16 0 0 1 32 0v20l-6-4-5 4-5-4-5 4-5-4-6 4V32Z" fill="var(--midnight-surface, #343746)" stroke="var(--midnight-accent, #caa8fa)" stroke-width="2" stroke-linejoin="round"/>
    <rect x="23" y="28" width="5" height="7" rx="2.5" fill="var(--midnight-accent, #caa8fa)"/>
    <rect x="36" y="28" width="5" height="7" rx="2.5" fill="var(--midnight-accent, #caa8fa)"/>
    <circle cx="21" cy="37" r="2" fill="var(--midnight-link, #8be9fd)" opacity="0.7"/>
    <circle cx="43" cy="37" r="2" fill="var(--midnight-link, #8be9fd)" opacity="0.7"/>
    <path d="M29 39q3 2 6 0" fill="none" stroke="var(--midnight-text, #f8f8f2)" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,
};
