# CHAIN SWING (G0421)

A colorful 2D HTML5 Canvas physics platformer where you use linked swings, pendulum momentum, and timing to cross perilous canyons across four progressively challenging levels.

---

## Game Overview

- **Game ID:** G0421
- **Title:** Chain Swing
- **Genre:** 2D Physics Platformer
- **Start Screen:** Animated swinging-hero artwork, adventure scenery, direct play/level/help navigation, and dedicated audio settings.
- **Objective:** Jump from cliff platforms, attach to overhead chain anchors, build pendulum momentum, transfer cleanly between linked swings, avoid moving blockers, wind currents, and timed barriers, and land safely on each destination platform.

---

## Gameplay & Scoring

- **Pendulum Physics:** True delta-time sub-stepped rope constraint physics with gravity, tangential swing pumping, and momentum-preserving release launches.
- **Scoring System:**
  - Attaching to a swing point (`+75`)
  - Smooth swing-to-swing transfers (`+150`)
  - Consecutive transfer streak bonuses (`+50` per additional transfer, capped at `+300`)
  - Timed perfect releases from the side arc (`+50`)
  - Clearing moving blockers (`+100`) & timed barriers (`+125`)
  - Safe platform landings (`+100`)
  - Level completion bonus + speed efficiency bonus based on par time
- **Progression:** Completing each level unlocks the next (`localStorage` persistence). Completing Level 4 unlocks the final victory celebration screen.

---

## Controls

### Desktop Keyboard Controls
| Key | Action |
| --- | --- |
| `A` / `Left Arrow` | Move left / Pump swing backward |
| `D` / `Right Arrow` | Move right / Pump swing forward |
| `Space` | Jump (on platform) / Release (while swinging) |
| `E` | Attach to nearby swing / Release |
| `P` | Pause / Resume game |
| `R` | Restart current level |

### Mobile Touch Controls
- **◀ / ▶:** Move left or right and pump momentum while swinging
- **JUMP:** Jump off platforms or release from a swing
- **GRAB / RELEASE:** Attach to a nearby glowing swing ring or release mid-swing
- **⏸:** Pause / Resume game

---

## Level Descriptions

1. **Level 1 – Swing Training (`Very Easy`)**  
   Single-screen sunny meadow canyon with no timer pressure, contextual tutorial prompts, highlighted grab rings, and two linked swings to master attaching, pumping, releasing, and transferring.
2. **Level 2 – Moving Blockers (`Easy to Medium`)**  
   Side-scrolling sunset sandstone canyon featuring three linked swings, patrolling horizontal blockers between swing arcs, and a live timer.
3. **Level 3 – Wind & Momentum (`Medium`)**  
   High-altitude alpine mountain gorge introducing tailwind updrafts, headwinds, elevated floating platforms, a moving platform, and four linked swings.
4. **Level 4 – The Ultimate Chain Swing (`Medium to Challenging`)**  
   Twilight storm chasm combining five connected swings, moving blockers, timed pulsing energy barriers, alternating gale tailwinds and headwinds, a moving rest ledge, and a final long swing to the Citadel.

---

## Project Structure

```text
chain-swing/
├── index.html          # Semantic HTML5 layout, Canvas, HUD, and overlay screens
├── style.css           # Responsive cartoon UI styling and mobile touch layout
├── script.js           # Game engine, physics, 4 levels, renderer, Web Audio SFX
├── README.md           # Project documentation and deployment guide
└── assets/
    ├── images/
    │   └── icon.svg    # Game SVG icon
    └── sounds/
        └── .gitkeep    # Placeholder (all SFX synthesized via Web Audio API)
```

---

## Technology Details

- **HTML5 & Canvas 2D API:** Custom procedural environments with parallax scenery, twilight starfields, canyon hazards, metallic chain links, lightweight swing trails and catch/release sparks, and an explorer hero animated across idle, running, jumping, falling, swinging, and landing poses.
- **CSS3:** Responsive Flexbox/Grid layout with a glassmorphic HUD, adaptive touch controls, keyboard focus states, and reduced-motion support.
- **Vanilla JavaScript (ES6+):** Frame-rate-independent `requestAnimationFrame` delta-time loop with `1/120s` pendulum physics sub-stepping and Web Audio API synthesized sound effects. Zero external assets or build tools required.

---

## Running Locally

Because the game uses zero external dependencies or network fetches:

1. **Direct Browser Open:** Double-click `index.html` (or open it in Chrome/Edge/Firefox).
2. **Or via a Local Static Server (recommended):**
   - **VS Code Live Server:** Right-click `index.html` → **Open with Live Server**.
   - **Node (`npx serve`):** Run `npx serve .` in the `chain-swing` directory and open the shown `http://localhost:...` URL.

---

## Publishing on GitHub Pages

1. Push the repository to GitHub (`main` branch).
2. Open **Settings → Pages** in your GitHub repository (`karthikabalamurugan028-glitch/chain-swing`).
3. Under **Build and deployment**, select **Deploy from a branch**, choose **`main`** and **`/ (root)`**, then click **Save**.
4. Your live game URL will be published at:  
   `https://karthikabalamurugan028-glitch.github.io/chain-swing/`
