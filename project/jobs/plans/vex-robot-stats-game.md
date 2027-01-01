# VEX robot stats + robot game (owner, 31 Dec 2026) — plan, IQ first

<!-- toc -->
**Contents** (9)
- Owner's rules
- 1. What is stored
- 2. Formulas
- 3. Build quality (why a robot runs badly)
- 4. Ground and wheels
- 5. Game add-ons
- 6. Controls
- 7. Order
- Open for the owner
<!-- /toc -->

Goal: every robot built in `/vexteam/builder` carries stats worked out from the real parts. Later a game with stages (race, shooting, missions with lifting) where each player brings their own robot. Nothing is typed in by hand: change the robot, the stats change.

## Owner's rules
- Speed comes from real numbers: motor force, gear ratio, wheel size and kind, weight, friction.
- Wheel kind matters: an omni wheel rolls well but is easily pushed sideways and slides a little.
- Game wheels that are not VEX (sand tyre …) come later, usable in the game only, and each one says which ground it is good on.
- Several motors on one axle or joined by chain/gears add up.
- On-screen buttons = the VEX controller, not more. Later a real VEX controller plugged in.
- War stage: big gun 1 per robot, small guns 2-3, HP goes down. Pneumatics = one press opens, next press closes.
- IQ first (one motor kind), then V5 (motors of different wattage).

## 1. What is stored
`vex.builds.stats` jsonb, versioned `{v, facts, stats, warnings}`; worked out on save, re-made when `v` is older. The server works it out again before a game counts (never trust the browser).

**Facts (real units)**
| Fact | From |
|---|---|
| mass g, centre of mass, size | mesh volume x density by material; fixed weights for motor, brain, battery |
| motors: kind, count, job (drive / lift / claw / spin) | `lib/vex/motion.ts` groups |
| gear ratio and stages per job | motion.ts trains |
| drive: free speed, top speed, push force, 0 to top speed, turn speed | section 2 |
| wheels: kind, diameter, load on each, track, wheelbase | parts + centre of mass |
| lift: height, load it can hold, time bottom to top | motion.ts travel + torque |
| claw: opening, grip force · pneumatics: strokes per tank | same |
| tip angle front / side | centre of mass over the wheel base |
| rub points, loose axles, cable snags | section 3 |

**Stats shown to players (0-100, from facts)**: Speed · Acceleration · Push · Side hold · Turning · Lift · Balance · Toughness (HP) · Endurance (battery) · Build quality. Facts are shown under each bar so children learn why.

## 2. Formulas
- Motor line: torque(w) = stall x (1 - w/free). V5 motors are electronically limited: torque = min(stall, power / w).
- Wheel force F = sum(motor torque) x ratio x eff / wheel radius. eff = 0.95 per gear pair, 0.93 per chain (tunable guesses).
- Grip limit = mu(wheel, ground) x load on driven wheels. Force used = min(F, grip): too much torque = wheels spin.
- Rolling loss = (c_roll + rub) x weight. Top speed = where F meets the loss, so a heavy or rubbing robot really is slower than rpm x circumference.
- Side hold = sum over wheels of mu_side x load. Sideways push above it = the robot slides.
- Lift: load = (torque x ratio x eff - own arm weight x reach) / reach. Too fast a ratio = cannot lift, too slow = safe but late. Both get a hint.
- Battery use = motor power over time; near stall for long = motor heats and loses power.

### Known numbers
| Motor | Free rpm | Stall torque | Power | Mass | Source |
|---|---|---|---|---|---|
| IQ Smart Motor | 120 | 0.414 N·m | 1.4 W | 75 g | VEX product page / KB |
| V5 11 W, 36:1 | 100 | 2.1 N·m | 11 W | 155 g | VEX KB |
| V5 11 W, 18:1 / 6:1 | 200 / 600 | 1.05 / 0.35 (from ratio) | 11 W | 155 g | derived |
| V5 5.5 W | 200 | 0.5 N·m | 5.5 W | to check | VEX KB |

Only grip figures found: a rough forum tilt test on foam tile (4" omni 0.93, 4" tyre 0.81, 5" wheel 0.67), forward only. **No measured sideways value**: `mu_side` for omni is a guess (0.1-0.2) until we pull one with a spring scale at school. Same for IQ wheels.

## 3. Build quality (why a robot runs badly)
- No spacer / washer between wheel or gear and the frame: gap along the axle < 0.5 mm = rub, adds loss per contact.
- Axle held on one side only = wobble. Collar missing = axle can slide out.
- Cable inside the swept volume of a moving part = snag risk.
- Lift ratio too fast / too slow; centre of mass too high; motor not wired to the brain.
Each one is a warning with the part highlighted, and costs points until fixed.

## 4. Ground and wheels
One table `ground x wheel kind -> {mu, mu_side, roll}`; grounds: foam tile, wood, sand, mud, ice, grass. Wheel kinds: IQ tyre, omni, traction, mecanum, high strength, + game wheels. A new wheel = one row, with "good on / bad on" text made from the row. Game parts are a set of their own (`game_…` ids, flag `gameOnly`): real builds and the parts list never show them.

## 5. Game add-ons
- Mount points = free holes; every weapon has a real mass, so a big gun costs speed and balance.
- Big gun max 1, small gun max 3 (counted by the server). HP = from mass, number of joined parts and how well they are joined; plates in front take damage first; HP left is stored per match, not per robot.
- Fair play: classes by motor count and mass.

## 6. Controls
- IQ controller: 2 sticks (A/B, C/D), L up/down, R up/down, E up/down, F up/down. V5: 2 sticks, L1 L2 R1 R2, arrows, X B Y A.
- One action map (`drive`, `turn`, `group 1..n up/down`, `fire`) with adapters: touch, keyboard, controller.
- Real controller: VEX's Virtual Driving Skills page takes an IQ gen 2 controller over USB-C through the browser's own connect window (VEX KB 32136521364244; on Windows it shows as "Communications Port", which points to Web Serial), so it can be done. The data format is not published: open question, needs one real controller on this Mac. V5 controller: nothing found yet. Web Serial = Chrome/Edge on a computer only, no iPad / iPhone.

## 7. Order
Step 1 done 1 Jan 2027 (also rub / one-sided / loose axles from step 2; button "ค่าสแตทหุ่น", kept in `vex.builds.stats` on save). V5 motors added 1 Jan 2027 (`SETS`, `V5_MOTORS`). Lift, claw and toughness are not in it. All guesses sit at the top of `stats.ts` (`IQ_FIELD`, `WATTS`, `WEIGHT` with `est`, `SCALE`).
1. `lib/vex/stats.ts` (pure) for IQ: mass, motors, ratio, speed, push, side hold, balance, warnings + stats card in the builder.
2. Lift / claw / build-quality checks. 3. ~~V5 motors~~ done. 4. First stage: race on foam tile, then grounds. 5. Lifting missions. 6. Weapons + HP. 7. Real controller.

## Open for the owner
- Who plays (students only?) waits on the sharing/login answers.
- One pull test of IQ wheels at school for real side grip.
