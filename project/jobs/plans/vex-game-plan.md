# VEX robot game: the whole plan (1 Jan 2027, owner OK 1 Jan 2027: "do it about like this")

> **Moved 1 Jan 2027**: the builder and the game now live in their own repo `~/Projects/codelab/vex-builder` (owner: vexbuilder.codelabthailand.com, separate data, Google sign-in, admins first, Cloudflare for rooms). The plan goes on there in `project/game-plan.md` + `project/move.md`; this file is history. `/3d` and `/vexteam/builder` stay untouched here until the move is finished.

Stats and formulas: [vex-robot-stats-game.md](vex-robot-stats-game.md). Map 1: [vex-game-1-race.md](vex-game-1-race.md). Rules for the code as it stands: `.claude/rules/vex-parts.md`.

## Owner's words (1 Jan 2027)
Plan first. Made for a computer browser; phone may stay if it is no trouble. Block coding comes later and must use the stats. Every piece its own component. New stages must be easy to add. A stage can have special items: you fit extra things to the robot before it, maybe at home because it takes time. Online must not stutter; robots bump and can never pass through each other; balance decides who falls. Shooting later, leave room for it. The robots seen in the game are the ones WE built. People from outside may sign in later: they build from nothing and may not see the templates ("ทำเป็น10ไว้ก่อน" = probably tenant, asked).

## Pieces (each replaceable on its own)
| Piece | Job | Today |
|---|---|---|
| Robot card | facts from real parts → what it can do in the game | `lib/vex/game/racer.ts` ✅ |
| Robot picture | the built model → light copy, wheels spin | `model.ts` ✅ |
| Body (pure maths, same code in browser, node and server) | fixed step 1/120 s: drive, ground, slope, rock, fall | `body.ts` ✅ |
| Bumping | bodies against each other | `bump.ts` ✅ |
| Road | where on the map, height, ground | `track.ts` ✅ |
| Map = data | road, grounds, items, signs, what is allowed | `maps.ts` ✅ |
| Rules per game kind | race (`run.ts` ✅) · target shooting · mission: start, score, end | race only |
| Driver | gives {gas, steer, help} each step: hands, computer ✅ · network, **block program**, real controller later | `drivers.ts` ✅ |
| Items | coin, turbo, magnet, grip: one row each | `picks.ts` ✅ |
| Gear | anything fitted to a robot: weight + place → stats; passive (sand tyre) or with an action (shooter, pusher) | – |
| Stage drawing | world, camera, effects; knows nothing of rules | `world.ts`, `stage.ts` ✅ |
| Robots not on the table | saved build → robot, out of sight | `components/vex/game/robot-maker.ts` ✅ |
| Room | who is in, ready, start, referee, results | – |
| Screens | start, driving, result ✅ · garage, room | `components/vex/game/*.tsx`, one file each |
One registry per row kind (map, rules, driver, gear, pick-up): new one = one file + one line. No `if (map === …)` anywhere.

## Robots in the game
Only built robots, others' too. A room sends the build's id + parts; each computer makes the light copy once and keeps it. The computer's three robots = templates of the same set (✅ 1 Jan 2027: the ones whose lap time alone is closest to the player's). **Next: levels** (owner 1 Jan 2027): the player picks a level, each level has its robots; we add robots to the levels later. IQ has only 2 driving templates, V5 8: more IQ robots needed. Student without a robot: borrows a template.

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

## A system of its own (owner 1 Jan 2027: separate from CodeLab's, linked to it)
Proposal, waiting for a name and a domain:
- New app + own repo + own database: 3D builder, parts, stats, game, players. CodeLab keeps children, parents, courses.
- The builder has to move too: people from outside build there and must never touch the school's database.
- Link: CodeLab's "3D" buttons open the app with a signed ticket (who, org, kind; lives 1 minute). Students keep code + PIN, staff their Google sign-in; the game knows a nickname and an id, no family data.
- Copied once: `vex.builds`, `vex.own_parts`, bucket `vex-parts`. Old links `/3d` and `/vexteam/builder` lead there.
- Ready for it: `lib/vex/game` needs nothing of CodeLab but `tr()`; the builder needs `vexApi()`, `authFetch`, `components/ui`.
- **At first only the admin sees the game** (`<Builder game>`, super_admin; how I read "ให้เป็นชื่อแอดมินอันแรก", to be confirmed).

## Known, not done
- The time star (85 s) is right for IQ; good V5 bases do 45-55 s: own time per set.

## Stored
`vex.players`, `vex.orgs`, `vex.game_sets` (robot + gear per map), `vex.game_rooms`, `vex.game_results` (written by the referee only). Maps stay in code until there are ~5, then a table and a map editor.

## Order
0. ✅ Own robot alone / against the computer on map 1, balance and falling.
1. ✅ 1 Jan 2027 Core split into pieces, computer's robots = built ones. `scripts/check-game.mjs` gives the same times before and after.
1b. Own app, see below. Before rooms: rooms, players and results are stored there from the first day.
2. Two-computer test of the referee; then rooms of 4 with link and code, results stored.
3. Map 2 with special gear + garage.
4. Shooting: first a target stage alone, then against each other.
5. Block coding: first a small course alone.
6. Guests from outside.

## Open for the owner
1. Cloudflare account for the room server? 2. Shooting = knock over / lose time (proposal), or HP until out? 3. Special gear free for all (proposal), or earned with coins? 4. Is "10" = tenant?
