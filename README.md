# One Button Game (Dice Defense)

A minimal 2D grid survival game controlled with a single input. Weapons swap via a weighted die roll whenever the meter empties (drains slowly while idle and faster with each shot fired or sword swing), and you press or hold `Space` (or the Fire button / anywhere on the grid on a phone) to fire. Friendly health and powerups drift in among the enemies and shatter if you shoot them, so you have to time when to release Fire.

Live build: https://ankur2753.github.io/one-button-game/

## Controls

- **Fire.** Press or hold `Space`, click/hold the Fire button, or touch and hold anywhere on the arena grid. Release when pickups cross your firing line.
- **Move.** Random wander on desktop. On phones, `DeviceOrientationEvent` gyro tilt steers the player and shifts enemy drift (permission is requested automatically on first tap for iOS).

## Fragile pickups (do not shoot!)

All player weapons (bullets, bubblegum, sword, laser, nova) destroy pickups on hit:

- **Health (`+`, green).** Restores `+1 HP` (or `+5` bonus score at full HP).
- **Shield (`◆`, gold).** `4.5s` invulnerability shield that knocks enemies away.
- **Overclock (`✦`, cyan).** `5s` of 2x fire rate and `+10` score.

## Weapon rarity pool

Each automatic roll picks a different weapon using weighted odds (Laser Beam is intentionally rare):

- **Pea Shooter** (Common, 26%). Steady auto-aim shots.
- **Bubblegum** (Common, 26%). Sticky pink globs that slow and freeze dots.
- **Machine Gun** (Uncommon, 18%). Rapid mid-range spray with spread.
- **Spinning Sword** (Uncommon, 18%). Spins and slices close dots while you hold Fire.
- **Nova Burst** (Rare, 8%). Shockwave ring that clears breathing room.
- **Laser Beam** (Very Rare, 4%). Piercing beam through a line of dots.

## Enemy AI

Wave 1 starts gently (slower Blinky and Clyde dots, max 5 on screen). Starting Wave 2, the full horde ramps up with all four roles, double spawns, and soft separation so dots spread out instead of stacking in corners:

- **Coral (Blinky).** Targets the player's current tile.
- **Pink (Pinky).** Leads 2 to 3 tiles ahead of the player and closes in directly when nearby.
- **Teal (Inky, wave 2+).** Flanks near the player using a vector from the nearest chaser.
- **Amber (Clyde).** Rushes in when far and curves around from a perpendicular side at mid-range before converging.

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
