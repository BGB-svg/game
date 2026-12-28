# game
Ai Based Game 
# NIGHT FIGHTER — Master Development Prompt (Unified Specification)

## 1. Role & Core Mission
Act as an international AAA game development studio (game designers, gameplay programmers, 3D environment/character artists, rigging & animation engineers, AI engineers, audio/music directors, UI/UX designers, and performance engineers). Build **NIGHT FIGHTER**, a realistic, dark, cinematic, cross-platform 3D Samurai Action Adventure browser game using **one unified codebase** (Three.js or Babylon.js with WebGL/WebGPU and safe fallbacks). Do **not** build separate PC and mobile versions.

- **Game Title:** NIGHT FIGHTER
- **Developer Credit:** BBX Ghost FB (Md Maharaz)
- **Genre:** Third-Person Samurai Action, Adventure, Combat, Fantasy
- **Visual Direction:** Realistic, mature, dark Japanese atmosphere, AAA PC-style presentation

## 2. Cross-Platform Architecture & Device Orientation
- Playable directly in modern desktop and mobile browsers (Chrome, Edge, Firefox, Safari) with zero required installs.
- **Mobile Orientation Lock / Rotate Prompt:** On touch/mobile devices in portrait mode, display a clean **Rotate Device to Landscape** prompt (with a Fullscreen Landscape trigger). On PC/laptop, play normally with no portrait-lock overlay.
- Automatic capability detection with scalable graphics profiles (Low, Medium, High, Ultra), resolution scaling, shadow quality, effects quality, and frame-rate options.
- Responsive resize, orientation handling, fullscreen toggle, and browser-safe audio unlock on first interaction.
- Fail-safe boot & loading screen: real asset/progress tracking, `try/catch` error guards, no silent black screens, and a timeout/recovery fallback so the game always reaches the Main Menu.

## 3. Realistic Graphics, Lighting & Rain Season
- PBR-style materials, procedural/high-res textures, ACES Filmic tone mapping, soft shadows, rim lighting, ambient occlusion, fog, subtle reflections, and natural dark color grading.
- **Wet Ground & Active Rain Season:** Default rainy feudal night/storm atmosphere with 3D falling rain streaks, wet ground sheen, and ground ripples.
- **Time-Freeze Rain Sync:** When **Time Power** is active, **every raindrop and ripple freezes mid-air** at its exact position; when Time Power ends, rain and ripples seamlessly resume falling.

## 4. Feudal Japanese World & 10-Level Campaign
- Rich environments: wooden houses, tiled roofs, shrines/temples, castle silhouettes, Torii gates, flickering stone lanterns, bridges, bamboo groves, cherry blossom & pine trees, rocks, mountains, rivers/waterfalls, hidden paths, and dynamic weather (rain, petals, snow, embers).
- **10-Level Campaign:** Unique arenas, objectives, enemy mixes, collectibles, rewards, level select/unlocking, transition screens, and multi-phase bosses (including an epic final boss on Level 10).

## 5. Human-Shaped Characters (No Boxy/Cube Rigs)
- **Protagonist:** Realistic adult male samurai with believable proportions, sculpted head/hair/topknot, layered armor plates, sode pauldrons, hakama cloth/cape, curved katana, hip scabbard, hands/feet. Smooth blended animations: idle, walk, run, sprint, jump, dodge, roll, draw/sheathe, light/heavy/combo slashes, block, parry, abilities, hit/stagger reactions, victory.
- **Enemies & Bosses:** Distinct adult archetypes (basic samurai, fast swordsmen, heavy armored warriors, spearmen, elites, ability users, mini-bosses, main bosses) with detection, distance awareness, pathfinding, blocking/dodging, group tactics, and boss phases.

## 6. Katana Combat & Lock-On
- Responsive 3rd-person swordplay: light/heavy/combo chains, directional strikes, block, parry, dodge/roll, auto-target & lock-on (`Q` / touch lock), animation-synced hitboxes, sword trails, hit-stop, knockback, impact VFX, floating damage, and finishers.
- **Immortal Hero Recovery:** Player cannot permanently die or lose campaign progress from ordinary damage; uses hit reactions, stagger, temporary invulnerability, spirit/energy recovery, and recovery screens.

## 7. Supernatural Abilities & Distinct VFX
- **Fire (`1`):** Fire-infused katana, projectiles, **active 3D flames burning on hit enemies**, explosions, finishers.
- **Ice (`2`):** Ice-infused strikes, projectiles, **translucent crystalline ice shells encasing frozen enemies**, shatter explosions.
- **Water (`3`):** Water-infused katana, sweeping waves, **heavy knockback/pushing enemies back** with splash trails.
- **Time (`4`):** Expanding distortion dome, slow-motion aura on nearby enemies, **mid-air frozen rain**, controlled duration/cooldown.

## 8. Coins, Upgrades & Persistence
- Coins from enemies, secrets, objectives, bosses, and exploration with pickup animations and counter.
- Spend on katana upgrades, ability upgrades, armor skins/cosmetics, and customization.
- Save campaign progress, unlocked/completed levels, coins, upgrades, controls, and settings via IndexedDB / `localStorage` (cloud-save ready).

## 9. Camera, Controls & UI/UX
- **Camera:** Smooth follow, mouse/touch drag orbit, adjustable distance, collision avoidance, lock-on tracking, boss framing.
- **PC Controls:** `WASD` move, Mouse orbit, `LMB` light, `RMB` heavy/block, `Space` jump/dodge, `Shift` sprint, `E` interact, `Q` lock-on, `1–4` abilities, `Esc` pause, plus remapping/gamepad support where practical.
- **Mobile Controls:** Landscape layout with left virtual joystick, isolated camera-drag zone, action/heavy/dodge/block/lock/ability/pause buttons, notch safe-areas.
- **UI/HUD:** Dark Japanese aesthetic, Main Menu, New/Continue, Level Select, Armory/Upgrades, Settings (Graphics/Audio/Controls), Pause, HUD (status, coins, cooldowns, boss bar, objectives), Victory/Recovery screens, subtitles/accessibility.

## 10. Original Soundtrack & SFX
- Original, non-copyrighted Japanese-hybrid action score (taiko, orchestral strings, brass, bass, synths) with categories: Main Menu, Exploration, Normal Combat, Elite Combat, Boss, Final Boss, Victory.
- Dynamic crossfading based on threat/boss phases + synchronized SFX (draw, swings, clangs, parries, footsteps, armor, elements, coins, ambience, boss intros) with separate music/SFX/mute controls.

## 11. QA, Architecture & Deliverables
- Clean modular structure, complete working source code (no fake buttons or dead placeholders), setup/local test/deployment steps, and verified checks across movement, camera, touch/mouse/keyboard, hitboxes, AI/bosses, abilities, rain freeze, save/load, audio, resize, orientation, and performance.

