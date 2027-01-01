# VEX robot game: the whole plan (1 Jan 2027, DRAFT, waiting for the owner's OK)

Stats and formulas: [vex-robot-stats-game.md](vex-robot-stats-game.md). Map 1: [vex-game-1-race.md](vex-game-1-race.md). Rules for the code as it stands: `.claude/rules/vex-parts.md`.

## Owner's words (1 Jan 2027)
Plan first. Made for a computer browser; phone may stay if it is no trouble. Block coding comes later and must use the stats. Every piece its own component. New stages must be easy to add. A stage can have special items: you fit extra things to the robot before it, maybe at home because it takes time. Online must not stutter; robots bump and can never pass through each other; balance decides who falls. Shooting later, leave room for it. The robots seen in the game are the ones WE built. People from outside may sign in later: they build from nothing and may not see the templates ("ทำเป็น10ไว้ก่อน" = probably tenant, asked).

## Pieces (each replaceable on its own)
| Piece | Job | Today |
|---|---|---|
| Robot card | facts from real parts → what it can do in the game | `race/racer.ts` ✅ |
| Robot picture | the model on the table → light copy, wheels spin | `race/model.ts` ✅ |
| Core (pure maths, same code in browser, node and server) | fixed step 1/120 s: drive, ground, slope, bump, fall | `race/sim.ts` ✅, one class: split into drive / bump / pick-ups / rules |
| Map = data | road, grounds, items, signs, what is allowed | `race/maps.ts` ✅ |
| Rules per game kind | race · target shooting · mission: start, score, end | race only, inside the core: take out |
| Driver | gives {gas, steer, action 1-4} each step. Kinds: keys, touch, computer, network, **block program**, later real controller | keys/touch/computer mixed in the stage: take out |
| Gear | anything fitted to a robot: weight + place → stats; passive (sand tyre) or with an action (shooter, pusher) | – |
| Pick-ups | coin, turbo, magnet, grip | in the core: take out into a registry |
| Stage drawing | world, camera, effects; knows nothing of rules | `race/world.ts`, `race/stage.ts` ✅ |
| Room | who is in, ready, start, referee, results | – |
| Screens | start, garage, room, driving, result | `components/vex/race/race-view.tsx`: split per screen |
One registry per row kind (map, rules, driver, gear, pick-up): new one = one file + one line. No `if (map === …)` anywhere.

## Robots in the game
Only built robots, others' too. A room sends the build's id + parts; each computer makes the light copy once and keeps it. The computer's three robots are plain boxes today → templates from our centre, with their own worked-out stats. Student without a robot: borrows a template.

## Garage: fit out before a stage
- A map says `gear: {allowed, slots, most weight, needed?}`. The list of stages shows "needs fitting" before you enter.
- Fitting happens in the builder itself (same snapping, same weight and balance maths) on a **copy for that stage** ("ชุดแต่ง"), saved to the account. The original never changes. Several sets per robot.
- In the room you only PICK a ready set, so nobody waits for anybody.
- Special parts are game-only (`game_…`): real weight, never in the real parts list. A gun up high = easier to knock over; that is the lesson.

## Bumping and balance (built)
Round bodies, heavier gives way less. Change of speed against centre of gravity height ÷ wheel base: small = rocks and steers badly, big = falls, 2 s on its side, then safe 2 s. Hit at a corner = turns. Later: body size from the real outline instead of one circle.

## Shooting (later, room left now)
Foam balls, not bullets: the ball has weight and speed, a hit uses the same `knock()` as a bump, so stats count on both sides. Shooter's reach from its motor and wheel; its weight and recoil from the part. Ball = a body in the core, decided by the referee. Most: 1 big, 3 small.

## Block coding (later)
Google Blockly (open source, Thai possible). The program is a Driver: "drive 1 m", "turn 90°", "if sensor sees wall" run on real stats and real sensor parts on the robot (no distance sensor = no such block). Runs step by step inside the core's clock, so the same program gives the same run every time. Never `eval` of children's code: own small interpreter with a step limit. Computer only.

## Online without stutter
**One referee per room, on a server**, runs the same core. Each computer sends its keys (30/s), the referee sends places (20-30/s). Your own robot answers at once (worked out at home, gently corrected), the others are drawn 0.1 s late and smooth. The referee decides every bump, so nobody passes through and nobody can cheat. Line lost = the computer drives on, 30 s to come back.

| | Supabase Realtime | Cloudflare Durable Objects |
|---|---|---|
| Referee | one child's computer: leaves → room stops, can cheat | neutral |
| Cost of a 5-min game of 4 at 15 messages/s (own estimate) | ~72,000 messages: ~70 games a month in the Pro quota of 5 million, then ~$0.18 each | ~1,800 billed requests + ~38 GB-s: the free plan's 100,000 requests a day = ~55 games a day |
| Shares limits with | the school's live chat (2,500 messages/s) | nothing |
Choice: **Cloudflare**. Needs an account of the school. Limits read 1 Jan 2027 in both docs. First test = 2 real computers in two places before building the rest. Supabase keeps what it is good at: rooms list, results, robots.

## People and rights
- `players`: one row per person who can play, `org_id` + kind (student | staff | guest) → the game never asks "is this a student?", only what the org may do: `templates`, `central_models`, `max_builds`, `rooms_with`. CodeLab = org 1.
- Outside people: own org, no templates, empty workspace. Default closed.
- Before opening to outsiders: VEX's CAD rights (today: staff and our students only) and parents' consent for children.
- Room: signed-in only, nicknames, no free chat (ready-made phrases at most).

## Stored
`vex.players`, `vex.orgs`, `vex.game_sets` (robot + gear per map), `vex.game_rooms`, `vex.game_results` (written by the referee only). Maps stay in code until there are ~5, then a table and a map editor.

## Order
0. ✅ Own robot alone / against the computer on map 1, balance and falling.
1. Split core into pieces above, no new look. Computer's robots = built ones. `scripts/check-race.mjs` must give the same times before and after.
2. Two-computer test of the referee; then rooms of 4 with link and code, results stored.
3. Map 2 with special gear + garage.
4. Shooting: first a target stage alone, then against each other.
5. Block coding: first a small course alone.
6. Guests from outside.

## Open for the owner
1. Cloudflare account for the room server? 2. Shooting = knock over / lose time (proposal), or HP until out? 3. Special gear free for all (proposal), or earned with coins? 4. Is "10" = tenant?
