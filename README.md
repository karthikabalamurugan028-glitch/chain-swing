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

## Adventure Systems

- **Collectibles & Power-ups:** Gather coins, stars, and gems for score and lifetime coin totals. Shield, score-booster, and slow-motion pickups grant temporary effects shown in the HUD.
- **Challenges:** Rotating hazards, crumbling platforms, portals, hidden secret routes, and the Storm Warden boss add optional and level-specific challenges. Defeating the boss unlocks its dedicated completion screen.
- **Checkpoints:** Activate checkpoint markers to save progress locally. Continue from the menu or retry from the latest checkpoint; Restart returns to the level start.
- **World Map & Character Suits:** The four existing levels are presented as worlds, unlocked in progression order. Collect coins to unlock and equip alternate explorer suits; selection is saved locally.
- **Time Trial:** Enable the optional countdown in Settings. Best completion times are saved and displayed in the level, world, and completion screens.
- **Achievements & Weather:** Unlock milestones such as First Swing, Coin Collector, Perfect Landing, Level Master, and Adventure Champion. Rain, fog, and storm effects add atmosphere, while the wind challenge can be disabled in Settings.
- **Dynamic Skies:** Lighting shifts smoothly between day and night, with stars and a moon after dark. Chains, particles, and background effects are rendered on the existing Canvas.

---

## Controls

### Desktop Keyboard Controls
| Key | Action |
| --- | --- |
| `A` / `Left Arrow` | Move left / Pump swing backward |
| `D` / `Right Arrow` | Move right / Pump swing forward |
| `Space` | Jump (on platform) / Release (while swinging) |
| `E` | Attach / release or transfer to another nearby chain |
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
   Sunny meadow canyon with contextual tutorial prompts, highlighted grab rings, collectibles, and two linked swings to master attaching, pumping, releasing, and transferring.
2. **Level 2 – Moving Blockers (`Easy to Medium`)**  
   Side-scrolling sunset sandstone canyon featuring three linked swings, patrolling blockers, rain, portals, and a live timer.
3. **Level 3 – Wind & Momentum (`Medium`)**  
   High-altitude alpine gorge introducing tailwind updrafts, headwinds, elevated floating platforms, a moving platform, fog, secret areas, and four linked swings.
4. **Level 4 – The Storm Citadel (`Medium to Challenging`)**
   Stormy chasm combining five connected swings, moving blockers, timed barriers, a checkpoint, and the Storm Warden boss encounter.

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

## Professional Enhancement Pass

The 25-phase visual and UX enhancement pass preserves the existing levels, pendulum physics, collision systems, progression, and Web Audio engine. Recent validation targets:

- Verify all four levels load and complete with existing unlock progression.
- Verify attach, release, transfer, jump, pause, restart, and checkpoint flows.
- Verify menu, level selection, pause, completion, and game-over overlays at desktop and mobile sizes.
- Verify Live Server loads `index.html`, `style.css`, `script.js`, and local assets without console errors.
- Verify reduced-motion and small-screen responsive layouts.

---

## Publishing on GitHub Pages

1. Push the repository to GitHub (`main` branch).
2. Open **Settings → Pages** in your GitHub repository (`karthikabalamurugan028-glitch/chain-swing`).
3. Under **Build and deployment**, select **Deploy from a branch**, choose **`main`** and **`/ (root)`**, then click **Save**.
4. Your live game URL will be published at:  
   `https://karthikabalamurugan028-glitch.github.io/chain-swing/`
