const BUDDY_SVGS = {
  demonslayer: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <path d="M14 26 Q14 10 32 10 Q50 10 50 26 L52 49 Q45 53 32 53 Q19 53 12 49 Z" fill="#1e1b22"/>
    <path d="M13 42 Q16 51 22 52 L19 42 Z" fill="#ff7a3d"/>
    <path d="M51 42 Q48 51 42 52 L45 42 Z" fill="#ff7a3d"/>
    <rect x="40" y="13" width="9" height="6" rx="2.5" fill="#f472b6" transform="rotate(14 44 16)"/>
    <circle cx="32" cy="33" r="15" fill="#ffe6dc"/>
    <path d="M17 29 Q23 19 32 21 Q41 19 47 29 Q41 24 32 25 Q23 24 17 29 Z" fill="#1e1b22"/>
    <circle cx="25.5" cy="31.5" r="3.2" fill="#f472b6"/>
    <circle cx="38.5" cy="31.5" r="3.2" fill="#f472b6"/>
    <circle cx="26.2" cy="30.6" r="1.2" fill="#ffffff"/>
    <circle cx="39.2" cy="30.6" r="1.2" fill="#ffffff"/>
    <circle cx="20.5" cy="35" r="2.1" fill="#fb7185" opacity="0.45"/>
    <circle cx="43.5" cy="35" r="2.1" fill="#fb7185" opacity="0.45"/>
    <line x1="17" y1="39" x2="47" y2="39" stroke="#e11d48" stroke-width="2"/>
    <rect x="23" y="36.5" width="18" height="6" rx="3" fill="#4ade80" stroke="#166534" stroke-width="1.4"/>
  </svg>`,

  jjk: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <path d="M20 48 Q32 43 44 48 L47 56 L17 56 Z" fill="#141d2c" stroke="#45b0d2" stroke-width="1.5"/>
    <circle cx="32" cy="34" r="15.5" fill="#ffe9dc"/>
    <path d="M14 27 L10 17 L20 20 L23 8 L31 16 L36 7 L41 17 L52 13 L48 24 L55 26 L47 30 Q32 22 17 30 Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
    <rect x="16.5" y="27" width="31" height="10" rx="4.5" fill="#0f172a" stroke="#45b0d2" stroke-width="1.2"/>
    <circle cx="25" cy="32" r="2.2" fill="#45b0d2" opacity="0.85"/>
    <circle cx="39" cy="32" r="2.2" fill="#45b0d2" opacity="0.85"/>
    <path d="M27 42 Q32 45.5 38 41.5" fill="none" stroke="#1e293b" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  spyxfamily: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <path d="M15 26 L19 10 L26 22 Z" fill="#1f1d24"/>
    <path d="M49 26 L45 10 L38 22 Z" fill="#1f1d24"/>
    <path d="M15 30 Q15 15 32 15 Q49 15 49 30 L50 47 Q42 50 32 50 Q22 50 14 47 Z" fill="#fab3ad"/>
    <circle cx="32" cy="35" r="14.5" fill="#ffebe2"/>
    <path d="M17 30 Q23 20 32 22 Q41 20 47 30 Q41 25 32 26 Q23 25 17 30 Z" fill="#fab3ad"/>
    <ellipse cx="26" cy="33" rx="3.2" ry="2.2" fill="#ffffff" stroke="#1f1d24" stroke-width="1.2"/>
    <ellipse cx="38" cy="33" rx="3.2" ry="2.2" fill="#ffffff" stroke="#1f1d24" stroke-width="1.2"/>
    <circle cx="26.5" cy="33.2" r="1.4" fill="#10b981"/>
    <circle cx="38.5" cy="33.2" r="1.4" fill="#10b981"/>
    <circle cx="21" cy="37" r="2" fill="#fb7185" opacity="0.45"/>
    <circle cx="43" cy="37" r="2" fill="#fb7185" opacity="0.45"/>
    <path d="M28 40 Q32 43 36 39.5" fill="none" stroke="#1f1d24" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,

  chainsawman: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <path d="M26 21 L26 15 L38 15 L38 21" fill="none" stroke="#1f2028" stroke-width="3" stroke-linecap="round"/>
    <path d="M49 39 Q56 36 55 30" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
    <circle cx="55" cy="29" r="3" fill="none" stroke="#94a3b8" stroke-width="2"/>
    <ellipse cx="34" cy="37" rx="17" ry="15" fill="#ff7a2f" stroke="#1f2028" stroke-width="1.8"/>
    <rect x="6" y="31" width="15" height="6" rx="3" fill="#cbd5e1" stroke="#1f2028" stroke-width="1.5"/>
    <circle cx="26" cy="32" r="2.2" fill="#141418"/>
    <circle cx="35" cy="32" r="2.2" fill="#141418"/>
    <circle cx="26.5" cy="31.3" r="0.7" fill="#ffffff"/>
    <circle cx="35.5" cy="31.3" r="0.7" fill="#ffffff"/>
  </svg>`,

  ghibli: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <path d="M32 10 Q38 6 42 12 Q36 16 32 10Z" fill="#86efac" stroke="#24332b" stroke-width="1.2"/>
    <path d="M18 22 L14 12 L24 18 Z" fill="#6b7f70" stroke="#24332b" stroke-width="1.5"/>
    <path d="M46 22 L50 12 L40 18 Z" fill="#6b7f70" stroke="#24332b" stroke-width="1.5"/>
    <ellipse cx="32" cy="37" rx="20" ry="19" fill="#6b7f70" stroke="#86efac" stroke-width="1.8"/>
    <ellipse cx="32" cy="43" rx="14" ry="11" fill="#f3efe0"/>
    <path d="M25 40 L27 38 L29 40 M31 40 L33 38 L35 40" fill="none" stroke="#6b7f70" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="23" cy="29" r="3.4" fill="#ffffff"/>
    <circle cx="41" cy="29" r="3.4" fill="#ffffff"/>
    <circle cx="23.5" cy="29" r="1.6" fill="#141d18"/>
    <circle cx="40.5" cy="29" r="1.6" fill="#141d18"/>
    <ellipse cx="32" cy="32.5" rx="2" ry="1.2" fill="#141d18"/>
  </svg>`,
};

export const ANIME_BUDDY_REGISTRY = {
  demonslayer: {
    id: 'demonslayer',
    name: 'Nezuko',
    series: 'Demon Slayer',
    quote: '*Happy Nezuko hums* 🎋',
    quotes: ['*Happy Nezuko hums* 🎋', '*Fierce Nezuko growl!* 🌸'],
    japanese: ['んふふ〜ん♪ 🎋', 'ムーーッ！ 🌸'],
    audioList: ['src/assets/audio/demonslayer_1.mp3', 'src/assets/audio/demonslayer_2.mp3'],
    audio: 'src/assets/audio/demonslayer_1.mp3',
    asset: 'src/assets/waifus/nezuko.png',
    svg: BUDDY_SVGS.demonslayer,
  },
  rezero: {
    id: 'rezero',
    name: 'Rem',
    series: 'Re:Zero',
    quote: 'Subaru-kun! 💙',
    quotes: ['Subaru-kun! 💙', 'Rem... demo! ☕'],
    japanese: ['スバルくん！ 💙', 'レム…でも！ ☕'],
    audioList: ['src/assets/audio/rezero_1.mp3', 'src/assets/audio/rezero_2.mp3'],
    audio: 'src/assets/audio/rezero_1.mp3',
    asset: 'src/assets/waifus/rem.png',
  },
  zerotwo: {
    id: 'zerotwo',
    name: 'Zero Two',
    series: 'Darling in the Franxx',
    quote: 'Darling! 🍭',
    quotes: ['Darling! 🍭', 'Dar-ling♪ 🚀'],
    japanese: ['ダーリン！ 🍭', 'ダー・リン♪ 🚀'],
    audioList: ['src/assets/audio/zerotwo_1.mp3', 'src/assets/audio/zerotwo_2.mp3'],
    audio: 'src/assets/audio/zerotwo_1.mp3',
    asset: 'src/assets/waifus/zero_two.png',
  },
  megumin: {
    id: 'megumin',
    name: 'Megumin',
    series: 'KonoSuba',
    quote: 'Explosion! 💥',
    quotes: ['Explosion! 💥', 'My ultimate destruction magic! 🪄'],
    japanese: ['エクスプロージョン！ 💥', '我が究極の破壊魔法！ 🪄'],
    audioList: ['src/assets/audio/megumin_1.mp3', 'src/assets/audio/megumin_2.mp3'],
    audio: 'src/assets/audio/megumin_1.mp3',
    asset: 'src/assets/waifus/megumin.png',
  },
  dragonmaid: {
    id: 'dragonmaid',
    name: 'Kanna',
    series: 'Dragon Maid',
    quote: 'Ohh! ⚡',
    quotes: ['Ohh! ⚡', 'Kobayashi-sama! 🌙'],
    japanese: ['おー！ ⚡', '小林さま！ 🌙'],
    audioList: ['src/assets/audio/dragonmaid_1.mp3', 'src/assets/audio/dragonmaid_2.mp3'],
    audio: 'src/assets/audio/dragonmaid_1.mp3',
    asset: 'src/assets/waifus/kanna.png',
  },
  bunny: {
    id: 'bunny',
    name: 'Mai',
    series: 'Bunny Girl Senpai',
    quote: 'Baka (Dummy)... 🐰',
    quotes: ['Baka (Dummy)... 🐰', 'Ara ara (My, my)♪ 💜'],
    japanese: ['バカ… 🐰', 'あらあら♪ 💜'],
    audioList: ['src/assets/audio/bunny_1.mp3', 'src/assets/audio/bunny_2.mp3'],
    audio: 'src/assets/audio/bunny_1.mp3',
    asset: 'src/assets/waifus/mai.png',
  },
  miku: {
    id: 'miku',
    name: 'Miku',
    series: 'Vocaloid',
    quote: 'Miku da yo! 🎵',
    quotes: ['Miku da yo! 🎵', 'Master! 💚'],
    japanese: ['ミクだよ！ 🎵', 'マスター！ 💚'],
    audioList: ['src/assets/audio/miku_1.mp3', 'src/assets/audio/miku_2.mp3'],
    audio: 'src/assets/audio/miku_1.mp3',
    asset: 'src/assets/waifus/miku.png',
  },
  eva: {
    id: 'eva',
    name: 'Rei',
    series: 'Evangelion',
    quote: "You won't die. 🔷",
    quotes: ["You won't die. 🔷", 'Omedetou (Congratulations)! 🌌'],
    japanese: ['あなたは死なないわ 🔷', 'おめでとう！ 🌌'],
    audioList: ['src/assets/audio/eva_1.mp3', 'src/assets/audio/eva_2.mp3'],
    audio: 'src/assets/audio/eva_1.mp3',
    asset: 'src/assets/waifus/rei.png',
  },
  sao: {
    id: 'sao',
    name: 'Asuna',
    series: 'Sword Art Online',
    quote: 'Baka, baka! ⚔️',
    quotes: ['Baka, baka! ⚔️', 'Yahoo! 🥪'],
    japanese: ['バカ、バカ！ ⚔️', 'ヤッホー！ 🥪'],
    audioList: ['src/assets/audio/sao_1.mp3', 'src/assets/audio/sao_2.mp3'],
    audio: 'src/assets/audio/sao_1.mp3',
    asset: 'src/assets/waifus/asuna.png',
  },
  killlakill: {
    id: 'killlakill',
    name: 'Ryuko',
    series: 'Kill la Kill',
    quote: "Yeah, let's go! ✂️",
    quotes: ["Yeah, let's go! ✂️", 'I got this! 🩸'],
    japanese: ['おう、いくぜ！ ✂️', '任せとけ！ 🩸'],
    audioList: ['src/assets/audio/killlakill_1.mp3', 'src/assets/audio/killlakill_2.mp3'],
    audio: 'src/assets/audio/killlakill_1.mp3',
    asset: 'src/assets/waifus/ryuko.png',
  },
  jjk: {
    id: 'jjk',
    name: 'Gojo',
    series: 'Jujutsu Kaisen',
    quote: 'Domain Expansion: Infinite Void 🕶️',
    quotes: ['Domain Expansion: Infinite Void 🕶️', "Yowai mo (You're so weak♪) 🤞"],
    japanese: ['領域展開：無量空処 🕶️', '弱いも♪ 🤞'],
    audioList: ['src/assets/audio/jjk_1.mp3', 'src/assets/audio/jjk_2.mp3'],
    audio: 'src/assets/audio/jjk_1.mp3',
    asset: 'src/assets/waifus/gojo.png',
    svg: BUDDY_SVGS.jjk,
  },
  spyxfamily: {
    id: 'spyxfamily',
    name: 'Anya',
    series: 'Spy x Family',
    quote: 'Waku waku! (So exciting!) 🥜',
    quotes: ['Waku waku! (So exciting!) 🥜', 'Anya likes peanuts! ⭐'],
    japanese: ['わくわく！ 🥜', 'アーニャ、ピーナツが好き！ ⭐'],
    audioList: ['src/assets/audio/spyxfamily_1.mp3', 'src/assets/audio/spyxfamily_2.mp3'],
    audio: 'src/assets/audio/spyxfamily_1.mp3',
    asset: 'src/assets/waifus/anya.png',
    svg: BUDDY_SVGS.spyxfamily,
  },
  chainsawman: {
    id: 'chainsawman',
    name: 'Pochita',
    series: 'Chainsaw Man',
    quote: 'Woof! 🪚',
    quotes: ['Woof! 🪚', 'Wan-wan! 🧡'],
    japanese: ['ワン！ 🪚', 'ワンワン！ 🧡'],
    audioList: ['src/assets/audio/chainsawman_1.mp3', 'src/assets/audio/chainsawman_2.mp3'],
    audio: 'src/assets/audio/chainsawman_1.mp3',
    asset: 'src/assets/waifus/pochita.png',
    svg: BUDDY_SVGS.chainsawman,
  },
  ghibli: {
    id: 'ghibli',
    name: 'Totoro',
    series: 'Studio Ghibli',
    quote: '*Sleepy Totoro rumble* 🍃',
    quotes: ['*Sleepy Totoro rumble* 🍃', '*Playful roar!* ☔'],
    japanese: ['うおぉぉ〜ん 🍃', 'がおーっ！ ☔'],
    audioList: ['src/assets/audio/ghibli_1.mp3', 'src/assets/audio/ghibli_2.mp3'],
    audio: 'src/assets/audio/ghibli_1.mp3',
    asset: 'src/assets/waifus/totoro.png',
    svg: BUDDY_SVGS.ghibli,
  },
};

export const ANIME_BUDDY_QUOTES = Object.fromEntries(
  Object.entries(ANIME_BUDDY_REGISTRY).map(([k, v]) => [k, v.quote])
);

export const COMPANION_OPTIONS = [
  { id: 'auto', name: 'Auto (Match Theme)', series: 'Adaptive' },
  ...Object.values(ANIME_BUDDY_REGISTRY).map((b) => ({
    id: b.id,
    name: b.name,
    series: b.series,
  })),
];

/**
 * Resolve companion metadata according to user companion choice and active theme.
 * @param {string} [companionId]
 * @param {string} [themeId]
 * @returns {typeof ANIME_BUDDY_REGISTRY[keyof typeof ANIME_BUDDY_REGISTRY] | null}
 */
export function resolveCompanion(companionId = 'auto', themeId = 'dracula') {
  if (companionId && companionId !== 'auto') {
    return ANIME_BUDDY_REGISTRY[companionId] ?? null;
  }
  return ANIME_BUDDY_REGISTRY[themeId] ?? ANIME_BUDDY_REGISTRY.demonslayer;
}

/**
 * Backward-compatible helper returning companion for an anime theme.
 * @param {string} themeId
 * @returns {typeof ANIME_BUDDY_REGISTRY[keyof typeof ANIME_BUDDY_REGISTRY] | null}
 */
export function getAnimeBuddy(themeId) {
  return ANIME_BUDDY_REGISTRY[themeId] ?? null;
}

/**
 * Backward-compatible helper returning companion SVG if present.
 * @param {string} themeId
 * @returns {string | null}
 */
export function getAnimeBuddySvg(themeId) {
  return ANIME_BUDDY_REGISTRY[themeId]?.svg ?? null;
}
