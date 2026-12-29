# One Button Game (Dice Defense)

A minimal 2D grid survival game controlled with a single button. Click the button or press `Space` to roll a 6-sided die and swap your auto-firing weapon while colorful enemy dots hunt you down.

Live build: https://ankur2753.github.io/one-button-game/

## Movement

- **Desktop.** The player dot wanders randomly around the grid and turns away from arena walls.
- **Phones.** Uses `DeviceOrientationEvent` gyro tilt (permission is requested automatically on the first button tap for iOS) to steer the player dot and shift enemy drift. Calibrates to your holding angle on start.

## Enemy AI (Pac-Man style)

Each enemy dot moves cardinally from tile to tile on the 16x10 grid, picking the neighbor closest to its target tile without reversing unless forced, with a periodic 16s chase / 4s scatter cycle:

- **Coral (Blinky).** Targets the player's current tile.
- **Pink (Pinky).** Targets 3 tiles ahead of the player's direction to cut them off.
- **Teal (Inky, wave 2+).** Uses a vector from the nearest chaser through 2 tiles ahead of the player to flank.
- **Amber (Clyde).** Chases when far away and peels off toward the bottom-left corner when within 5 tiles.

## Weapons

1. **Pea Shooter.** Steady auto-aim shots at the closest dot.
2. **Machine Gun.** Rapid bullet spray with slight spread.
3. **Spinning Sword.** Double-ended blade orbiting the player continuously.
4. **Bubblegum.** Pink sticky globs that freeze hit dots and splash-stick nearby ones.
5. **Laser Beam.** Piercing line shot hitting every dot in its path.
6. **Nova Burst.** Expanding pulse that knocks back and damages nearby dots.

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
