# Cuqui Browser — Design System, Glassmorphism & Paper MCP Blueprint

> **Visual Direction: "Cozy Glassmorphic Atlas"**  
> Derived directly from the **Cuqui Browser** icon (`cuqui-icon.png`): a warm caramel pup resting calmly atop a midnight-indigo and sage-green globe. Every surface pairs tactile frosted glass over slow-moving organic shaders, balancing warm storybook comfort with crisp oceanic clarity.

---

## 1. Brand & Aesthetic Guardrails

### Design Ethos
- **Quietly Alive**: Subtle, GPU-accelerated organic shaders (`MeshGradient`, `GrainGradient`, `Warp`) sit behind frosted browser chrome so the window breathes softly without distracting from page content.
- **Tactile Frosted Depth**: Glass surfaces always pair translucent backdrop blur with a faint micro-grain texture and crisp specular top rim—never flat, untextured blocks.
- **Warm Neutral Specular Rims**: Glass borders use warm ivory or muted slate alpha hairlines (`inset 0 1px 0`) rather than synthetic glowing neon outlines.

### Strict Guardrails
1. **No Purple on Dark Backgrounds**: The icon's small **Wisteria Collar** (`#9C64A5`) is reserved exclusively for the light **Meadow & Collar** theme (deepened to `#7D4B86` for WCAG AA legibility) and an optional micro profile-collar dot. Dark themes (**Midnight Atlas** and **Hearth Espresso**) never use purple text, glowing violet shadows, or purple UI chrome.
2. **No Glowing Colored Borders**: Do not wrap glass cards or window frames in bright colored strokes or neon outer glows. Use neutral specular highlights (`rgba(255, 248, 238, 0.22)` on dark, `rgba(255, 255, 255, 0.78)` on light).
3. **Avoid Cliché Web Tropes**: No grid-line or dot-matrix overlays behind headlines, no pulsing-dot status "biscuit" pills above headings, no CSS gradient text fills on headlines, and no over-nested cards (keep card nesting ≤ 2 levels).
4. **Accessible Ink Contrast**: Maintain ≥ 4.5:1 text contrast for body/UI labels and ≥ 3:1 for large display headings across all glass densities, even as shaders drift underneath.

---

## 2. Extracted Icon Source Palette (`cuqui-icon.png`)

Pixel audit of the `1024×1024` Cuqui Browser icon (`cuqui-icon.png`), sorted by area coverage:

| Swatch Name | Hex | RGB | Icon Coverage | Icon Anatomy | Semantic Design Role |
|---|---|---|---|---|---|
| **Honey Caramel** | `#DA9A63` | `rgb(218, 154, 99)` | `41.0%` | Primary fur | Primary dark-mode accent, focus aura, active CTA |
| **Midnight Atlas** | `#303F6A` | `rgb(48, 63, 106)` | `22.2%` | Globe ocean | Dark-mode glass base & light-mode primary ink |
| **Sage Meadow** | `#889887` | `rgb(136, 152, 135)` | `14.7%` | Globe continents | HTTPS / privacy shield, positive & calm secondary accent |
| **Roasted Cocoa** | `#674337` | `rgb(103, 67, 55)` | `6.0%` | Outer ears & tail | Warm espresso dark-glass midtone |
| **Toasted Ochre** | `#B4754C` | `rgb(180, 117, 76)` | `2.7%` | Fur contour shadow | Light-mode primary accent & dark pressed/hover caramel |
| **Deep Espresso** | `#4E352D` / `#34241F` | `rgb(78, 53, 45)` / `rgb(52, 36, 31)` | `2.6%` | Snout & closed eyes | Warm dark anchor surfaces & deep cocoa shadow |
| **Wisteria Collar** | `#9C64A5` | `rgb(156, 100, 165)` | `1.1%` | Pup's collar | Light-theme jewel accent (`#7D4B86`) & subtle profile badge |
| **Soft Apricot** | `#D69B78` | `rgb(214, 155, 120)` | `1.0%` | Inner ears | Warm specular highlight & shader ambient bloom |

---

## 3. Four Selectable Themes (CSS Custom Properties)

All four themes share an identical token contract. **Midnight Atlas** is the default `:root` theme.

### 3.1 `midnight-atlas` *(Default — Dark Oceanic Glass)*
Deep globe-indigo canvas anchored by `#303F6A`, warmed with Honey Caramel `#DA9A63` interactive focus and Sage Meadow `#889887` security indicators.

```css
:root,
[data-theme="midnight-atlas"] {
  color-scheme: dark;

  /* Canvas & Ambient Backdrop */
  --bg-canvas: #0b1120;
  --bg-canvas-mid: #17223b;
  --bg-canvas-glow: #303f6a;
  --bg-viewport: rgba(13, 20, 38, 0.72);

  /* 4-Tier Glass Surfaces */
  --glass-inset: rgba(12, 19, 36, 0.44);
  --glass-shell: rgba(20, 31, 56, 0.56);
  --glass-card: rgba(25, 38, 68, 0.62);
  --glass-elevated: rgba(28, 41, 72, 0.74);
  --glass-hover: rgba(38, 54, 92, 0.68);
  --glass-active: rgba(218, 154, 99, 0.16);

  /* Specular Borders & Hairlines */
  --border-glass: rgba(245, 237, 227, 0.14);
  --border-glass-subtle: rgba(245, 237, 227, 0.08);
  --border-specular-top: rgba(255, 248, 238, 0.22);

  /* Ink Hierarchy */
  --ink-primary: #f6efe7;
  --ink-secondary: rgba(246, 239, 231, 0.74);
  --ink-muted: rgba(246, 239, 231, 0.50);

  /* Accents & Interactive States */
  --accent-primary: #da9a63;
  --accent-primary-hover: #e5ae7d;
  --accent-primary-pressed: #b4754c;
  --ink-on-accent: #1e140e;
  --accent-secondary: #889887;
  --accent-soft: rgba(218, 154, 99, 0.16);

  /* Status & Browser Chrome */
  --status-https: #889887;
  --status-https-bg: rgba(136, 152, 135, 0.16);
  --status-warning: #e5ae7d;
  --status-danger: #d97c6c;
  --collar-dot: #9c64a5;

  /* Shadows & Focus */
  --shadow-window: 0 28px 72px rgba(4, 8, 18, 0.62), 0 4px 18px rgba(4, 8, 18, 0.36);
  --shadow-elevated: 0 18px 46px rgba(4, 8, 18, 0.54), 0 2px 10px rgba(4, 8, 18, 0.30);
  --focus-ring: 0 0 0 3px rgba(218, 154, 99, 0.36);
}
```

### 3.2 `hearth-espresso` *(Warm Dark Cocoa Glass)*
Inspired by Cuqui's ears, snout, and resting fur (`#34241F` / `#4E352D` / `#674337`) with glowing Honey Caramel `#DA9A63` and Soft Apricot `#D69B78` highlights, plus a subtle `#7D93C4` cool counterbalance for muted metadata.

```css
[data-theme="hearth-espresso"] {
  color-scheme: dark;

  /* Canvas & Ambient Backdrop */
  --bg-canvas: #140d0a;
  --bg-canvas-mid: #281a15;
  --bg-canvas-glow: #4e352d;
  --bg-viewport: rgba(24, 15, 12, 0.74);

  /* 4-Tier Glass Surfaces */
  --glass-inset: rgba(22, 14, 11, 0.48);
  --glass-shell: rgba(40, 26, 21, 0.58);
  --glass-card: rgba(51, 33, 27, 0.64);
  --glass-elevated: rgba(56, 37, 30, 0.76);
  --glass-hover: rgba(78, 53, 45, 0.66);
  --glass-active: rgba(218, 154, 99, 0.18);

  /* Specular Borders & Hairlines */
  --border-glass: rgba(255, 240, 224, 0.14);
  --border-glass-subtle: rgba(255, 240, 224, 0.08);
  --border-specular-top: rgba(255, 244, 232, 0.21);

  /* Ink Hierarchy */
  --ink-primary: #fbf3ea;
  --ink-secondary: rgba(251, 243, 234, 0.74);
  --ink-muted: rgba(251, 243, 234, 0.50);

  /* Accents & Interactive States */
  --accent-primary: #da9a63;
  --accent-primary-hover: #e4ad7d;
  --accent-primary-pressed: #b4754c;
  --ink-on-accent: #1e140e;
  --accent-secondary: #d69b78;
  --accent-cool-meta: #7d93c4;
  --accent-soft: rgba(218, 154, 99, 0.18);

  /* Status & Browser Chrome */
  --status-https: #889887;
  --status-https-bg: rgba(136, 152, 135, 0.16);
  --status-warning: #d69b78;
  --status-danger: #d97c6c;
  --collar-dot: #9c64a5;

  /* Shadows & Focus */
  --shadow-window: 0 28px 72px rgba(10, 5, 3, 0.65), 0 4px 18px rgba(10, 5, 3, 0.38);
  --shadow-elevated: 0 18px 46px rgba(10, 5, 3, 0.56), 0 2px 10px rgba(10, 5, 3, 0.32);
  --focus-ring: 0 0 0 3px rgba(218, 154, 99, 0.38);
}
```

### 3.3 `morning-cuqui` *(Warm Cream Light Glass)*
Airy sunlit cream parchment glass (`#FAF4EC` → `#F1E3D2`) grounded by Midnight Atlas ink (`#222E4F`) and Toasted Ochre `#B4754C` primary controls.

```css
[data-theme="morning-cuqui"] {
  color-scheme: light;

  /* Canvas & Ambient Backdrop */
  --bg-canvas: #faf4ec;
  --bg-canvas-mid: #f1e3d2;
  --bg-canvas-glow: #e5ceb3;
  --bg-viewport: rgba(255, 252, 247, 0.72);

  /* 4-Tier Glass Surfaces */
  --glass-inset: rgba(242, 232, 219, 0.52);
  --glass-shell: rgba(255, 251, 245, 0.66);
  --glass-card: rgba(255, 252, 248, 0.74);
  --glass-elevated: rgba(255, 252, 248, 0.82);
  --glass-hover: rgba(255, 255, 255, 0.86);
  --glass-active: rgba(180, 117, 76, 0.13);

  /* Specular Borders & Hairlines */
  --border-glass: rgba(48, 63, 106, 0.10);
  --border-glass-subtle: rgba(48, 63, 106, 0.06);
  --border-specular-top: rgba(255, 255, 255, 0.76);

  /* Ink Hierarchy */
  --ink-primary: #222e4f;
  --ink-secondary: rgba(34, 46, 79, 0.72);
  --ink-muted: rgba(34, 46, 79, 0.48);

  /* Accents & Interactive States */
  --accent-primary: #b4754c;
  --accent-primary-hover: #a1643d;
  --accent-primary-pressed: #8c5431;
  --ink-on-accent: #fffbf6;
  --accent-secondary: #5a745c;
  --accent-soft: rgba(180, 117, 76, 0.14);

  /* Status & Browser Chrome */
  --status-https: #5a745c;
  --status-https-bg: rgba(90, 116, 92, 0.14);
  --status-warning: #b4754c;
  --status-danger: #b54d42;
  --collar-dot: #9c64a5;

  /* Shadows & Focus */
  --shadow-window: 0 24px 64px rgba(48, 63, 106, 0.16), 0 4px 16px rgba(103, 67, 55, 0.08);
  --shadow-elevated: 0 16px 40px rgba(48, 63, 106, 0.18), 0 2px 8px rgba(48, 63, 106, 0.08);
  --focus-ring: 0 0 0 3px rgba(180, 117, 76, 0.28);
}
```

### 3.4 `meadow-collar` *(Botanical Sage Light Glass)*
Botanical sage continent glass (`#EDF3ED` → `#DCE6DC`) paired with the pup's Wisteria Collar deepened to `#7D4B86` for crisp AA contrast on translucent light surfaces.

```css
[data-theme="meadow-collar"] {
  color-scheme: light;

  /* Canvas & Ambient Backdrop */
  --bg-canvas: #edf3ed;
  --bg-canvas-mid: #dce6dc;
  --bg-canvas-glow: #c8d7c8;
  --bg-viewport: rgba(250, 253, 250, 0.72);

  /* 4-Tier Glass Surfaces */
  --glass-inset: rgba(226, 236, 226, 0.54);
  --glass-shell: rgba(248, 252, 248, 0.66);
  --glass-card: rgba(251, 254, 251, 0.74);
  --glass-elevated: rgba(252, 254, 252, 0.82);
  --glass-hover: rgba(255, 255, 255, 0.88);
  --glass-active: rgba(125, 75, 134, 0.12);

  /* Specular Borders & Hairlines */
  --border-glass: rgba(48, 63, 106, 0.10);
  --border-glass-subtle: rgba(48, 63, 106, 0.06);
  --border-specular-top: rgba(255, 255, 255, 0.78);

  /* Ink Hierarchy */
  --ink-primary: #23304d;
  --ink-secondary: rgba(35, 48, 77, 0.72);
  --ink-muted: rgba(35, 48, 77, 0.48);

  /* Accents & Interactive States */
  --accent-primary: #7d4b86;
  --accent-primary-hover: #6c3e75;
  --accent-primary-pressed: #593261;
  --ink-on-accent: #faf6fb;
  --accent-secondary: #b4754c;
  --accent-soft: rgba(125, 75, 134, 0.13);

  /* Status & Browser Chrome */
  --status-https: #527356;
  --status-https-bg: rgba(82, 115, 86, 0.14);
  --status-warning: #b4754c;
  --status-danger: #b54d42;
  --collar-dot: #7d4b86;

  /* Shadows & Focus */
  --shadow-window: 0 24px 64px rgba(35, 48, 77, 0.15), 0 4px 16px rgba(82, 115, 86, 0.09);
  --shadow-elevated: 0 16px 40px rgba(35, 48, 77, 0.18), 0 2px 8px rgba(35, 48, 77, 0.08);
  --focus-ring: 0 0 0 3px rgba(125, 75, 134, 0.26);
}
```

---

## 4. Four-Layer Glassmorphism & Depth System

| Layer | Name | Surface Role | CSS / Shader Recipe |
|---|---|---|---|
| **Layer 0** | **Living Shader Wallpaper** | Full-bleed stage background behind window & setup cards | `@paper-design/shaders-react` (`MeshGradient`, `GrainGradient`, or `Warp`) + CSS multi-radial fallback |
| **Layer 1** | **Micro-Grain Tactile Film** | Eliminates plastic smoothness across glass panels | SVG `<feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3"/>` at `opacity: 0.035–0.05`, `mix-blend-mode: overlay` |
| **Layer 2** | **Shell Glass (`--glass-shell`)** | Browser outer frame, vertical sidebar rail, compact top bar | `background: var(--glass-shell); backdrop-filter: blur(28px) saturate(165%); border: 1px solid var(--border-glass); box-shadow: inset 0 1px 0 var(--border-specular-top), var(--shadow-window);` |
| **Layer 3** | **Elevated Popover Glass (`--glass-elevated`)** | Onboarding tour popups, setup modal, `⌘K` Command Palette | `background: var(--glass-elevated); backdrop-filter: blur(36px) saturate(185%); border: 1px solid var(--border-glass); box-shadow: inset 0 1px 0 var(--border-specular-top), var(--shadow-elevated);` |

### Glass Density Modifiers (`[data-glass="..."]`)
Allow users to adjust translucency live during setup and inside `cuqui://theme`:

| Density Preset | Shell Blur | Elevated Blur | Surface Opacity Multiplier | Best For |
|---|---|---|---|---|
| **`soft`** | `20px` / `saturate(150%)` | `28px` / `saturate(170%)` | `0.85×` (more translucent) | Showcasing moving shader color behind chrome |
| **`crystal`** *(Default)* | `28px` / `saturate(165%)` | `36px` / `saturate(185%)` | `1.00×` (reference tokens) | Balanced legibility + liquid frosted glass |
| **`mist`** | `38px` / `saturate(135%)` | `46px` / `saturate(150%)` | `1.18×` (creamier frosted diffusion) | Long reading sessions & maximum text clarity |

```css
/* Density Token Overrides */
:root,
[data-glass="crystal"] {
  --blur-shell: 28px;
  --blur-elevated: 36px;
  --sat-shell: 165%;
  --sat-elevated: 185%;
  --glass-opacity-boost: 0%;
}

[data-glass="soft"] {
  --blur-shell: 20px;
  --blur-elevated: 28px;
  --sat-shell: 150%;
  --sat-elevated: 170%;
  --glass-opacity-boost: -10%;
}

[data-glass="mist"] {
  --blur-shell: 38px;
  --blur-elevated: 46px;
  --sat-shell: 135%;
  --sat-elevated: 150%;
  --glass-opacity-boost: +14%;
}
```

---

## 5. Paper Shaders Presets (`@paper-design/shaders-react` & Paper Canvas)

Use `@paper-design/shaders-react@0.0.84` (Apache 2.0) for React or matching shader fills inside Paper. Always enforce `speed={0}` when `prefers-reduced-motion: reduce` is active or when the user pauses motion.

### Theme Color Arrays & Shader Modes

| Theme | `MeshGradient` `colors` | `GrainGradient` `colors` & `colorBack` | `Warp` `colors` |
|---|---|---|---|
| **Midnight Atlas** | `['#0B1120', '#17223B', '#303F6A', '#DA9A63']` | `colorBack="#0B1120"`, `colors={['#303F6A', '#889887', '#DA9A63']}` | `['#0B1120', '#233156', '#303F6A', '#B4754C']` |
| **Hearth Espresso** | `['#140D0A', '#281A15', '#674337', '#DA9A63']` | `colorBack="#140D0A"`, `colors={['#4E352D', '#B4754C', '#D69B78']}` | `['#140D0A', '#34241F', '#674337', '#DA9A63']` |
| **Morning Cuqui** | `['#FAF4EC', '#F1E3D2', '#E5CEB3', '#D8E1D7']` | `colorBack="#FAF4EC"`, `colors={['#E5CEB3', '#D69B78', '#C8D6C7']}` | `['#FAF4EC', '#F1E3D2', '#DFC6AB', '#CBD7CA']` |
| **Meadow & Collar** | `['#EDF3ED', '#DCE6DC', '#C8D7C8', '#E6D9EA']` | `colorBack="#EDF3ED"`, `colors={['#C8D7C8', '#9C64A5', '#D69B78']}` | `['#EDF3ED', '#DCE6DC', '#BFCFB8', '#DECFE3']` |

### Default Shader Parameters

| Shader Preset | Atmosphere Name | Recommended Props |
|---|---|---|
| **`MeshGradient`** *(Default)* | *Calm Mesh* | `speed={0.22}` · `distortion={0.75}` · `swirl={0.25}` |
| **`GrainGradient`** | *Tactile Grain* | `speed={0.28}` · `softness={0.62}` · `intensity={0.45}` · `noise={0.35}` · `shape="corners"` |
| **`Warp`** | *Fluid Warp* | `speed={0.24}` · `proportion={0.45}` · `softness={0.85}` · `distortion={0.32}` · `swirl={0.55}` · `scale={1.15}` |

### CSS Ambient Fallback (Non-WebGL2 / Static Paper Frame)
```css
.cuqui-ambient-fallback {
  background:
    radial-gradient(62% 56% at 18% 22%, var(--bg-canvas-glow) 0%, transparent 70%),
    radial-gradient(50% 48% at 84% 76%, var(--accent-soft) 0%, transparent 72%),
    linear-gradient(145deg, var(--bg-canvas) 0%, var(--bg-canvas-mid) 100%);
}
```

---

## 6. Typography, Spacing & Concentric Corner Radii

### Font Stack
Google Fonts import:
```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500..700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
  rel="stylesheet"
/>
```

```css
:root {
  --font-display: 'Fraunces', Georgia, serif;
  --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
}
```

### Type Scale

| Role | Font Family | Size / Line-Height | Weight | Letter Spacing |
|---|---|---|---|---|
| **Display Hero (Welcome / New Tab)** | `Fraunces` | `36px / 1.12` (`clamp(1.75rem, 3vw, 2.25rem)`) | `600` | `-0.025em` |
| **Section / Modal Title** | `Fraunces` | `24px / 1.2` | `600` | `-0.02em` |
| **Tour Popup / Card Heading** | `Plus Jakarta Sans` | `15px / 1.35` | `600` | `-0.01em` |
| **Browser UI / Tab / Body** | `Plus Jakarta Sans` | `13px / 1.45` | `500` | `0em` |
| **Reader Article Body** | `Plus Jakarta Sans` | `16px / 1.72` | `400` | `0em` |
| **URL Pill / Keyboard Shortcut / Hex** | `JetBrains Mono` | `12px / 1.4` | `500` | `0.01em` |

### Concentric Corner Radii & Spacing
Nested rounded containers maintain mathematically concentric inner radii (`R_inner = R_outer - padding`):

| Element | Radius Token | Value | Padding / Inset |
|---|---|---|---|
| **Browser Window Frame** | `--radius-window` | `22px` | `6px` outer shell padding |
| **Inner Content Viewport** | `--radius-viewport` | `16px` | `22px - 6px = 16px` |
| **Setup Modal / Tour Popover / Cards** | `--radius-card` | `14px` / `12px` | `16px–24px` internal padding |
| **Sidebar Tabs / Inputs / Swatches** | `--radius-control` | `10px` | `8px 10px` |
| **URL Pill / Space Switcher / Badges** | `--radius-pill` | `999px` | `6px 12px` |

---

## 7. React Animation & Motion Specification (`motion/react`)

| Animation Role | Motion Curve / Spring | Duration / Physics | Usage |
|---|---|---|---|
| **Snappy Micro-Interaction** | `type: "spring"` | `stiffness: 420, damping: 32, mass: 0.8` | Tab switches, Space pill `layoutId`, glass density toggle |
| **Gentle Window / Step Morph** | `type: "spring"` | `stiffness: 260, damping: 28, mass: 1` | Welcome → Theme → Layout → Browser window launch |
| **Onboarding Tour Popover** | `type: "spring"` | `stiffness: 360, damping: 26, mass: 0.85` | Anchored popup entrance (`scale: 0.94 → 1`, directional offset `10px → 0`) |
| **Welcome Icon Breathing Halo** | `ease: "easeInOut"` | `duration: 6, repeat: Infinity` | Subtle `scale: [1, 1.03, 1]` and `y: [0, -5, 0]` on Cuqui medallion |
| **Theme Crossfade** | CSS transition | `280ms cubic-bezier(0.22, 1, 0.36, 1)` | Smooth color, glass tint, and border transitions on theme swap |

### Motion Rules
- **Shared-Element `layoutId`**: Use `layoutId="cuqui-theme-ring"`, `layoutId="cuqui-space-pill"`, and `layoutId="cuqui-glass-pill"` for smooth sliding selection indicators.
- **Directional `AnimatePresence`**: Onboarding step changes slide horizontally (`x: direction * 28`, `opacity: 0 → 1`) with `mode="wait"`.
- **Reduced Motion**: Wrap app in `<MotionConfig reducedMotion="user">` and pause shader uniforms (`speed={0}`) when reduced motion is preferred.

---

## 8. Paper MCP Artboard Blueprint (6 Frames @ `1440×900`)

All artboards sit on a `1440×900` desktop stage filled with **Layer 0** (`Midnight Atlas` shader backdrop unless noted) + **Layer 1** micro-grain.

### Frame 01 — `01 — Welcome Screen`
- **Stage**: `1440×900` Midnight Atlas `MeshGradient` canvas.
- **Centered Glass Modal**: `780×540` (`--glass-elevated`, `border-radius: 22px`, specular top rim).
- **Contents**:
  1. Top pill indicator (`Step 1 of 3` in muted mono, clean and static—no pulsing dot).
  2. **Cuqui Icon Medallion**: `112×112` frosted glass circle holding `cuqui-icon.png` over a soft `GrainGradient` radial halo (`#DA9A63` / `#303F6A`).
  3. **Headline (`Fraunces` 34px)**: *"Meet Cuqui — a calmer window to the web."*
  4. **Subcopy (`Plus Jakarta Sans` 15px)**: *"Shaped around warm caramel glass, living shaders, and spaces built for focus."*
  5. **Shader Atmosphere Selector**: 3 interactive glass pills (*Calm Mesh*, *Tactile Grain*, *Fluid Warp*).
  6. **Actions**: Primary pill button (*"Begin Setup"* in `#DA9A63` with `#1E140E` text) + subtle ghost link (*"Skip to Browser"*).

### Frame 02 — `02 — Theme & Glass Selection`
- **Centered Glass Modal**: `780×560` (`--glass-elevated`, `border-radius: 22px`).
- **Header**: Step dots (`1 · 2 · 3`), headline *"Choose your atmosphere"*.
- **2×2 Theme Preview Grid**: Four miniature glass browser cards (`340×140` each) showing real color swatches, mini sidebar/URL bar preview, mode badge (`Dark` / `Light`), and active Caramel selection border:
  1. **Midnight Atlas** *(Active)* — `#0B1120` / `#303F6A` / `#DA9A63` / `#889887`
  2. **Hearth Espresso** — `#140D0A` / `#4E352D` / `#DA9A63` / `#D69B78`
  3. **Morning Cuqui** — `#FAF4EC` / `#E5CEB3` / `#B4754C` / `#5A745C`
  4. **Meadow & Collar** — `#EDF3ED` / `#C8D7C8` / `#7D4B86` / `#B4754C`
- **Glass Intensity Bar**: Segmented pill (*Soft* · *Crystal* [Active] · *Mist*).
- **Footer**: *Back* ghost button + *Continue to Layout* primary button.

### Frame 03 — `03 — Layout Selection`
- **Centered Glass Modal**: `780×520` (`--glass-elevated`, `border-radius: 22px`).
- **Header**: *"Pick how your tabs live"*.
- **2 Side-by-Side Layout Cards** (`340×250` each):
  - **Vertical Glass Sidebar** *(Recommended)*: Miniature schematic highlighting left `248px` translucent rail, space pills, and wide uncluttered viewport.
  - **Compact Top Bar**: Miniature schematic highlighting single unified `58px` translucent top header and edge-to-edge viewport.
- **Footer**: *Back* + *"Launch Cuqui Browser"* primary CTA.

### Frame 04 — `04 — Browser Window: Vertical Glass Sidebar`
- **Outer Browser Frame**: `1280×780` centered inside `1440×900` stage (`--glass-shell`, `border-radius: 22px`, `padding: 6px`).
- **Left Glass Sidebar (`248px` wide)**:
  - Top row: macOS traffic lights (`#E27D68`, `#DA9A63`, `#889887`), `20×20` Cuqui crest + `"Cuqui"`, and sidebar/layout toggle icon button (`#tour-layout`).
  - **Floating Glass Address Pill (`#tour-address`)**: Sage Meadow `#889887` HTTPS lock badge + `cuqui://start` (`JetBrains Mono`) + `⌘K` hint.
  - **2×2 Pinned Favorite Glass Tiles**: Compact frosted tiles (e.g., *Cuqui Mail*, *Atlas Notes*, *Paper Studio*, *Reading List*).
  - **Spaces Switcher**: 3-tab glass pill bar (*Personal* [Active], *Studio*, *Roam*).
  - **Open Tabs List**: `Start Page` (active), `Theme Studio (cuqui://theme)`, `Designing a Quieter Browser (cuqui://reading)`, plus `+ New Tab` button.
  - **Bottom Bar**: Quick **Theme Orb (`#tour-theme`)** showing active palette swatch + **Shader Atmosphere (`#tour-shader`)** button + Settings icon.
- **Main Content Viewport (`flex: 1`, `border-radius: 16px`, `--bg-viewport`)**:
  - Displays **`cuqui://start`**: centered Cuqui crest, live greeting/clock (`Fraunces`), frosted search pill (`"Search the web or enter URL..."`), and 4 calm glass shortcut cards.

### Frame 05 — `05 — Browser Window: Compact Top Bar`
- **Outer Browser Frame**: `1280×780` centered inside `1440×900` stage (`--glass-shell`, `border-radius: 22px`, `padding: 6px`).
- **Unified Top Glass Bar (`58px` height)**:
  - Left: Traffic lights, Cuqui crest, Back / Forward / Reload glass icon buttons.
  - Left-center: Compact horizontal glass tab pills (`Start`, `Theme Studio`, `Quiet Reader` active).
  - Center: Floating glass URL pill (`cuqui://reading`, Sage HTTPS shield, `⌘K` badge).
  - Right: Quick Theme Orb, Shader Mood button, Layout Switch button (toggle back to Sidebar).
- **Main Content Viewport (`border-radius: 16px`)**:
  - Displays **`cuqui://reading`**: distraction-free editorial essay *"Designing a Quieter Browser"* (`Fraunces` heading, `Plus Jakarta Sans` 16px `1.72` line-height body, top-right *Glass Reader / Solid Paper* toggle pill).

### Frame 06 — `06 — Onboarding Tour Popups & Cmd+K Command Palette`
Showcases the interactive overlay states anchored over Frame 04:
1. **Four Anchored Tour Popups** (`284px` wide, `--glass-elevated`, `border-radius: 14px`, directional glass caret + target spotlight ring):
   - **Popup 1 (`#tour-layout`)**: *"Switch Chrome Anytime"* — *"Jump between Vertical Glass Sidebar and Compact Top Bar without losing a single tab."* + `"Try toggling"` quick button + `1 / 4`.
   - **Popup 2 (`#tour-theme`)**: *"Icon-Crafted Palettes"* — *"Swap between Midnight Atlas, Hearth Espresso, Morning Cuqui, and Meadow & Collar."* + `2 / 4`.
   - **Popup 3 (`#tour-shader`)**: *"Living Shader Backdrop"* — *"Switch between Calm Mesh, Tactile Grain, and Fluid Warp or pause motion."* + `3 / 4`.
   - **Popup 4 (`#tour-address`)**: *"⌘K Glass Spotlight"* — *"Jump tabs, search, or change themes straight from your address bar."* + `Done` button + `4 / 4`.
2. **`⌘K` Command Palette Overlay**:
   - Centered `560px` wide elevated frosted glass modal (`--glass-elevated`, `border-radius: 16px`), live search input (`"Type a command, tab, or URL..."`), and grouped results (*Open Tabs*, *Switch Theme*, *Browser Actions*) with Honey Caramel active row highlight.

---

## 9. Paper MCP Handoff Prompt

Copy and paste the prompt below into your Paper MCP-connected chat to build all 6 artboards directly from this specification:

```text
Read THEME.md in the repository root and design 6 high-craft 1440×900 artboards in Paper using Cuqui's icon (cuqui-icon.png) as the brand centerpiece:
1. "01 — Welcome Screen" (Midnight Atlas shader backdrop, centered 780×540 elevated glass modal, Cuqui medallion with soft GrainGradient halo, Fraunces display headline, 3 shader mood pills, Begin Setup CTA).
2. "02 — Theme & Glass Selection" (2×2 live theme preview grid for Midnight Atlas, Hearth Espresso, Morning Cuqui, and Meadow & Collar + Soft/Crystal/Mist glass density pill).
3. "03 — Layout Selection" (Vertical Glass Sidebar vs. Compact Top Bar side-by-side glass schematics + Launch button).
4. "04 — Browser Window: Vertical Glass Sidebar" (1280×780 translucent shell, 248px sidebar with traffic lights, HTTPS Sage shield URL pill, 2×2 pinned tiles, Personal/Studio/Roam space tabs, open tabs, bottom theme/shader orbs, and cuqui://start viewport).
5. "05 — Browser Window: Compact Top Bar" (unified 58px top glass bar with compact tab pills, centered URL pill, and cuqui://reading editorial article viewport).
6. "06 — Onboarding Tour Popups & Cmd+K Palette" (anchored spring-callout glass popups with target spotlight rings over Frame 04, plus the centered 560px Cmd+K glass command palette).

Follow every hex token, 4-tier glassmorphism rule, concentric border radius, typography pairing (Fraunces + Plus Jakarta Sans + JetBrains Mono), and the strict guardrails in THEME.md (no glowing colored borders, no purple accents on dark themes, no grid backgrounds).
```
