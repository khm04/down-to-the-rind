# Down to the Rind

You are a very small cleaner inside a very large watermelon: Dot, Pippa, Moss or Pom. Sweep it down to the rind, fight the giant seeds who live there, and keep the best move of each one you beat. Alone, or with up to three friends.

**[Download for Windows](https://github.com/khm04/down-to-the-rind/releases/latest/download/Down-to-the-Rind-Windows.zip)**

Unzip the whole folder, then open `Down to the Rind.exe`. Windows may say it doesn't know the app, because it isn't signed: pick "More info", then "Run anyway".

![Dot at the strawberry stand](docs/stand.jpg)
![Fighting a seed with friends](docs/coop.jpg)

## Controls

| | |
|---|---|
| Move, look | W A S D, mouse |
| Sweep and hit | Left mouse, keep holding for a charged hit |
| Jump, dodge | Space, Left Shift |
| Parry a blue attack, defend | Tap V, hold V |
| Emotes | Hold B |
| Shop, take an ability | E |
| Look at the boss, melon map | Tab, M |
| Hide or show the jobs | T |

A PlayStation or Xbox controller works too. You can change every key in the settings. Abilities show their own keys once you have them. Hit a sleeping boss 3 times to start its fight. Each zone has a list at the top left: finish it to open the next zone. Closed zones are dark, so go back to the light when the countdown starts. After the seventh boss, take the key to the Final Gate.

## Playing with friends

The host picks "Play with friends" and gets a 5-letter room code. Friends type it and join. The first room of the day can take a minute while the server wakes up. On the same Wi-Fi, games show up by themselves. Everyone in a room needs the same version of the game.

## What is in here

- [`server/`](server): the room server. It passes messages between players so nobody has to change their router. `node server/test.js` tests it.
- [`server.txt`](server.txt): the address the game uses to find that server. Every copy of the game reads it, so do not move or rename it.
- [`render.yaml`](render.yaml): how the server is set up on Render.
- [`SOUND-CREDITS.txt`](SOUND-CREDITS.txt): the people whose public domain recordings are in the game.

The game's source code is not public.
