/**
 * Isolated Shadow DOM stylesheet for the interactive anime companion.
 */
export const COMPANION_CSS = `
:host {
  all: initial;
  position: fixed;
  right: 20px;
  bottom: 20px;
  width: var(--midnight-buddy-size, 68px);
  height: var(--midnight-buddy-size, 68px);
  z-index: 2147483647;
  pointer-events: none;
  direction: ltr;
  font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
}
:host(.is-bottom-left) { right: auto; left: 20px; }
:host(.is-fullscreen-hidden) { display: none !important; }
:host(.is-sleeping) .midnight-buddy-btn { opacity: 0.45; filter: saturate(0.75) drop-shadow(0 4px 10px rgba(0, 0, 0, 0.35)); }
:host(.is-sleeping:hover) .midnight-buddy-btn,
:host(.is-sleeping:focus-within) .midnight-buddy-btn { opacity: 1; filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.5)); }
.midnight-buddy-wrapper {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
}
.midnight-buddy-btn {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 16px;
  background: transparent;
  cursor: grab;
  user-select: none;
  touch-action: none;
  pointer-events: auto;
  filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.5));
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease;
  opacity: 0.95;
  animation: midnight-float 3.4s ease-in-out infinite;
}
.midnight-buddy-btn:active { cursor: grabbing; }
.midnight-buddy-btn:hover { transform: scale(1.1); opacity: 1; }
.midnight-buddy-btn:focus-visible,
.midnight-buddy-close:focus-visible {
  outline: 2px solid var(--midnight-link, #8be9fd);
  outline-offset: 2px;
}
.midnight-buddy-img {
  filter: none !important;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  display: block;
}
.midnight-buddy-heart {
  position: absolute;
  top: -8px;
  right: 18px;
  font-size: 20px;
  pointer-events: none;
  user-select: none;
  animation: midnight-heart-float 1.2s cubic-bezier(0.2, 0.8, 0.4, 1) forwards;
}
.midnight-buddy-bubble {
  position: absolute;
  bottom: calc(100% + 10px);
  right: 0;
  width: max-content;
  max-width: min(280px, calc(100vw - 28px));
  min-width: 120px;
  padding: 8px 12px;
  border-radius: 14px;
  background-color: var(--midnight-surface, #242142);
  color: var(--midnight-text, #fdf4ff);
  border: 1.5px solid var(--midnight-accent, #f472b6);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  pointer-events: auto;
  white-space: normal;
  word-break: break-word;
  overflow-wrap: break-word;
  box-sizing: border-box;
  z-index: 10;
  transform-origin: bottom right;
}
.midnight-buddy-bubble.is-animated {
  animation: midnight-bubble-pop 0.22s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
}
:host(.bubble-on-left) .midnight-buddy-bubble {
  right: auto;
  left: 0;
  transform-origin: bottom left;
}
:host(.bubble-below) .midnight-buddy-bubble {
  bottom: auto;
  top: calc(100% + 10px);
  transform-origin: top right;
}
:host(.bubble-below.bubble-on-left) .midnight-buddy-bubble {
  transform-origin: top left;
}
.midnight-bubble-ja {
  font-size: 13px;
  font-weight: 700;
  color: var(--midnight-accent, #f472b6);
  margin-bottom: 3px;
  line-height: 1.35;
  letter-spacing: 0.02em;
  font-family: 'Hiragino Sans', 'Meiryo', 'Segoe UI', sans-serif;
}
.midnight-bubble-en {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--midnight-text, #fdf4ff);
  line-height: 1.3;
}
.midnight-buddy-bubble::after {
  content: '';
  position: absolute;
  bottom: -6px;
  left: var(--midnight-tail-left, auto);
  right: var(--midnight-tail-right, 22px);
  width: 10px;
  height: 10px;
  background-color: var(--midnight-surface, #242142);
  border-right: 1.5px solid var(--midnight-accent, #f472b6);
  border-bottom: 1.5px solid var(--midnight-accent, #f472b6);
  transform: rotate(45deg);
}
:host(.bubble-on-left) .midnight-buddy-bubble::after {
  left: var(--midnight-tail-left, 22px);
  right: var(--midnight-tail-right, auto);
}
:host(.bubble-below) .midnight-buddy-bubble::after {
  bottom: auto;
  top: -6px;
  border-right: none;
  border-bottom: none;
  border-left: 1.5px solid var(--midnight-accent, #f472b6);
  border-top: 1.5px solid var(--midnight-accent, #f472b6);
}
.midnight-buddy-close {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 24px;
  height: 24px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--midnight-border, #44475a);
  background-color: var(--midnight-surface, #242142);
  color: var(--midnight-text, #fdf4ff);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease;
}
:host(:hover) .midnight-buddy-close,
:host(:focus-within) .midnight-buddy-close,
.midnight-buddy-close:focus-visible {
  opacity: 1;
  pointer-events: auto;
}
@keyframes midnight-heart-float {
  0% { transform: translateY(0) scale(0.6); opacity: 0; }
  20% { transform: translateY(-8px) scale(1.2); opacity: 1; }
  100% { transform: translateY(-36px) scale(0.85); opacity: 0; }
}
@keyframes midnight-bubble-pop {
  0% { transform: scale(0.85); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes midnight-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
}
@media (prefers-reduced-motion: reduce) {
  .midnight-buddy-btn,
  .midnight-buddy-heart,
  .midnight-buddy-bubble.is-animated {
    animation: none !important;
    transition: none !important;
  }
}
@media (forced-colors: active) {
  .midnight-buddy-bubble,
  .midnight-buddy-close {
    background-color: Canvas;
    color: CanvasText;
    border-color: CanvasText;
  }
  .midnight-buddy-btn:focus-visible,
  .midnight-buddy-close:focus-visible {
    outline: 2px solid Highlight;
  }
}
`;
