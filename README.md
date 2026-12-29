# One Button Game (Dice Defense)

A minimal 2D grid survival game controlled with a single button. Click the button or press `Space` to roll a 6-sided die and equip a timed auto-firing weapon while colorful enemy dots hunt you down.

Live build: https://ankur2753.github.io/one-button-game/

## Movement

- **Desktop.** The player dot wanders randomly around the grid and turns away from arena walls.
- **Phones.** Uses `DeviceOrientationEvent` gyro tilt (permission is requested automatically on the first button tap for iOS) to steer the player dot and shift enemy drift. Calibrates to your holding angle on start.

## Enemy AI

All enemy dots actively hunt the player from tile to tile on the 16x10 grid with soft separation so they spread out instead of stacking in corners:

- **Coral (Blinky).** Targets the player's current tile.
- **Pink (Pinky).** Leads 2 to 3 tiles ahead of the player and closes in directly when nearby.
- **Teal (Inky, wave 2+).** Flanks using a vector from the nearest chaser through the player, clamped near the player so it never drifts off into an empty corner.
- **Amber (Clyde).** Rushes in when far and curves around from a perpendicular side at mid-range before converging.

## Weapons (timed)

Every rolled weapon lasts a few seconds before dropping to a weak fallback spark, so keep rolling the die (1.5s roll cooldown) to stay armed:

1. **Pea Shooter (8s).** Steady auto-aim shots at the closest dot.
2. **Machine Gun (7s).** Rapid mid-range spray with spread.
3. **Spinning Sword (6.5s).** Close-range spinning blade that slices dots.
4. **Bubblegum (7.5s).** Sticky pink globs slow and freeze dots.
5. **Laser Beam (6s).** Mid-range piercing beam through a line of dots.
6. **Nova Burst (4.5s).** Short-lived shockwave that clears breathing room without acting as an infinite shield.

## Local development

```sh
npm install
npm run dev
```

## Build and deploy

```sh
npm run build
npm run deploy
```

Built with Vite, React, TypeScript, and HTML5 Canvas.
