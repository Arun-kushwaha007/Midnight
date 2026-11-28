# Midnight — Autonomous Agents Governance & Engineering Manual

> **Document Status**: ACTIVE & ENFORCED  
> **Role**: Master Governance Blueprint for AI Agents, Pair Programmers, and Human Engineers  
> **Target Stack**: Vanilla JavaScript (ES Modules / Extension Runtime), Vanilla CSS, Manifest V3 (Chrome & Firefox), Node.js Built-in Test Runner (`node:test`)

---

## 1. Project Purpose & Scope

**Midnight** is a cross-browser web extension (Chrome & Firefox) for anyone — students, readers, designers, and developers — that transforms bright, light-mode websites into comfortable, aesthetic dark-mode experiences using curated color palettes.

The project serves the following core missions:
1. **Universal Aesthetic Dark Mode**: Turn any light-mode website into a cohesive dark theme using 7 curated palettes (Dracula, Nord, Tokyo Night, Gruvbox Dark, One Dark, Catppuccin Mocha, Solarized Dark) with live Contrast, Brightness, and Media Dim sliders.
2. **Flash-Free, Media-Safe & Code-Aware Engine**: Inject base theme variables at `document_start` to prevent white flashes, preserve images/videos/SVGs, and keep `<pre>`/`<code>` blocks legible with proper contrast.

---

## 2. Core Governance Principles

### 2.1 The Greenfield Rule
This is a fresh-slate, zero-dependency engineering effort. Zero legacy technical debt or external npm runtime dependencies are permitted.

### 2.2 Requirement to Inspect Docs Before Changing Architecture
Before creating or modifying any architecture, data contract, or core logic:
- Agents **MUST inspect** relevant documentation in `docs/superpowers/specs/` and `docs/superpowers/plans/`.
- No architectural assumptions or fabricated schemas are permitted.

### 2.3 Explicit Commit Authorization & Branch Safety Protocol
- **Never Commit Without Explicit Permission**: Agents and pair programmers must **NEVER execute `git commit` without explicit permission from the user**. All code additions and modifications must remain available in the working directory for user review until the user explicitly directs a commit.
- **WARNING: Direct Commits to `main` Are Guarded**: Direct commits to the `main` branch are strictly prohibited without prior authorization. Features and architectural changes should be isolated in dedicated feature branches or staged for review.

---

## 3. Project Engineering Rules

1. **Zero Runtime Dependencies**: Pure vanilla JS and CSS only. Build and test scripts use Node.js v18+ built-ins (`node:fs`, `node:path`, `node:test`, `node:assert`).
2. **Zero Global Runtime Monkey-Patching**: Never overwrite browser primitives (`window.fetch`, `window.history`, etc.).
3. **Strict 500-Line File Ceiling**: Keep every JS/CSS/HTML file focused and under 500 lines.
4. **Centralized Theme Tokens**: All 7 palettes live in `src/themes.js` and map to `--midnight-*` CSS custom properties.
5. **Accessibility (WCAG 2.1 AA)**: Popup UI uses semantic HTML (`<header>`, `<main>`, `<section>`, `<button>`, `<input type="range">`), keyboard focus rings, and readable contrast.
6. **Clean Teardown**: Toggling Midnight OFF must remove all injected `<style>` tags, `data-midnight-*` attributes, and root inline CSS variables without leaving residual artifacts.
7. **Privacy-by-Design**: Zero telemetry, zero external network requests, zero PII storage. Settings are stored locally in `chrome.storage.sync` (with `chrome.storage.local` fallback).
8. **Ponytail Principles & YAGNI**: Build the simplest solution that actually works. Avoid speculative abstractions.
9. **Zero Commits Without Permission**: Always leave changes staged/unstaged for user review unless explicitly asked to commit.

---

## 4. Summary of Rule Files

Focused rule references are located in `.agents/rules/`. Note that rules specific to Next.js/React/SSR (such as `25-technical-seo.md` or React hook rules) apply only to web app projects and are superseded by this vanilla MV3 extension blueprint where not applicable.
