# Game 1: robot race — map 1 (owner, 1 Jan 2027)

<!-- toc -->
**Contents** (7)
- Owner's words
- Map 1 "เนินวนสะพาน" (119 m, 2 laps, 75-85 s)
- A map is data
- Rooms (proposal)
- Order
- Open for the owner
- Decided
<!-- /toc -->

Whole game: [vex-game-plan.md](vex-game-plan.md) (rooms, gear, shooting, coding, outsiders: that file wins where the two differ). Step 1 is built: `lib/vex/game`, `components/vex/game`, button "แข่ง" in the builder.

First draft (not in the app): `~/Projects/codelab/vex-parts/race-draft/index.html`. Source beside it: `maps.ts` (data), `sim.ts` (pure maths), `main.ts` (drawing), `build.mjs`; `node build.mjs test` drives every map with 3 robots. Own simple robots, no VEX CAD. Formulas and ground table: [vex-robot-stats-game.md](vex-robot-stats-game.md).

## Owner's words
Racing first, with a base, ups and downs, bends, rough ground; one map at a time, maps can be added; items, coins, score. 4 players at a time. It must teach: a robot with speed but no torque struggles on the ramp.

## Map 1 "เนินวนสะพาน" (119 m, 2 laps, 75-85 s)
| Part | Teaches | Fast, little force | 1:1 | 4 motors, big wheels |
|---|---|---|---|---|
| Long straight | top speed | 100% | 100% | 100% |
| Steep hill (28%) | force against weight | 42% | 75% | 84% |
| Leaning bend | side grip | good | good | good |
| Stones | wheel kind | 54% | 80% | 89% |
| Sand | wheel width, force | 39% | 76% | 91% |

(% of the robot's own top speed, example driver; robot figures are made up for the draft.) Totals stay within 8 s. Items never stand just before a part that teaches something.
- On screen: bar "แรงที่ใช้ไป" + why it is slow; after the race: % per part and one piece of advice.
- Coins 10 points, time bonus; 3 stars = finished, time, 70% of the coins. Items: turbo, coin magnet, grip.
- All speeds shown x6 (real IQ is about 0.4 m/s), same for all.

## A map is data
Points [x, z, height, width], grounds, banks, humps, bridges, coins, items. New map = one object; new ground = one row per wheel kind.

## Rooms (proposal)
Create room → 4-digit code + link; link = the way into the same room. Friend picks a robot, presses ready; the host starts; 3-2-1 at the same server time. Empty seats can be filled by the computer. Each device drives its own robot and sends its place a few times a second (Supabase Realtime). **Robots bump each other** (owner 1 Jan 2027), the heavier one gives way less: `bump()` in `sim.ts`. Online, each device works out its own bumps against the last known place of the others and a strong hit is sent as an event, so a slow line is felt as little as possible: try this first with two real devices. Result checked by the server; stats worked out again there. Lost connection = that robot goes on as the computer.

## Order
1. Map 1 alone with the student's own robot (from `vex.builds`), inside `/3d`. 2. Rooms of 4. 3. Map 2.

## Open for the owner
Look and length of map 1.

## Decided
- 1 Jan 2027: robots bump · only people signed in may enter a room (a link opened without sign-in goes to sign-in first, then into the room). Nicknames only, no chat = proposal, not objected to.
