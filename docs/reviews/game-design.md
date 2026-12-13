# The Drive 2: game design

Author: game designer and engineer agent. Branch `worktree-agent-aab406bacb8696b2c`.
Scope: `dist/drive.js`, `drive.css`, `bank.js`, `franchise.js`, `perks.js`, `fixtures.js`, the new `dist/game/*`, and `tools/*.py`.

## 1. Why the game feels one-dimensional today

I played Practice, Regular and Franchise on an iPhone 15 in Playwright (screenshots `/home/user/ratio-work/game/shots/old-*.png`) and read all of the game code and the 7,129-question bank.

1. **Every snap is the same interaction.** You tap one of three lanes, then answer a four-option multiple-choice question. Nothing else ever happens. All 7,129 questions come from about 12 templates. 1,715 of them are "who led TEAM in X" and 1,173 are "who put up N receiving yards to lead TEAM against OPP".
2. **The lane choice is not a decision.** Short, Medium and Deep are worth +10, +20 and +35 yards, and a miss costs the same in every lane. Deep is always correct to call, so there is no risk/reward. The lanes are also only loosely tied to difficulty. Depth-chart questions sit in Medium, while Super Bowl receiving leaders sit in Short.
3. **The football is fake.** It is always "& 10" and a first down comes after any correct answer. Time is "snaps", so there is no clock, no timeouts, no spike and no clock management. A field goal always succeeds, the PAT is automatic, there is no punt, and you never play defense, so the opponent never exists.
4. **No meta layer.** There is nothing to collect, no record of how good you are, no daily hook and nothing to share. Franchise is 17 identical drives with a simulated 17–17 baseline score.
5. **Feedback is a text swap.** A correct answer changes a heading. The ball glides only on the Franchise screen.

## 2. Vision

The Drive should feel like **calling a fourth quarter**, not taking a quiz. Trivia is the engine: knowledge moves the ball, but every snap is also a football decision about play type, clock, risk and field position, made against a defense that changes its look. A real fan should feel two things. "I know this, so I'll take the deep shot." And "Two-high safeties, 3rd and 7, 0:48 left with one timeout: short pass to the sideline."

## 3. The five dimensions

| # | Dimension | What the player decides |
|---|---|---|
| 1 | **Knowledge formats** | Ten question formats, each testing a different skill (recall, estimation, ranking, recognition, partial knowledge) |
| 2 | **Play-calling and risk** | Run / Short / Deep / Trick against a revealed defensive look. Each play has its own format, yardage, clock cost and failure mode (stuff, incompletion, interception, fumble). 4th-down Go/FG/Punt with real kick rates and expected points |
| 3 | **Game situation** | Real downs and distance, a game clock, timeouts, spikes, the two-minute warning, field position, scoring, PAT or two. Opponent possessions where *you call the defense* |
| 4 | **Progression** | Player cards earned from correct answers, a 3-card game-day hand played as boosts, a coaching staff (OC/DC) unlocked by milestones, a scouting report of your accuracy by format/era/team, streaks and a daily drive with a copyable result grid |
| 5 | **Franchise depth** | Full fourth quarters with defense, real 2025 opponents, division rivals (opponent-themed questions), playoff pressure, a season narrative feed and a franchise record book |

### Dimension 1: question formats
All facts are generated from nflverse data (games.csv, player season stats, weekly stats, draft picks, players), never from memory. Each format is a different skill:

| Format | Play | Skill | Example shape |
|---|---|---|---|
| Over/Under | Run | Estimation | "2021 · Jonathan Taylor · rushing yards. Over or under the line?" |
| Stat duel | Run | Comparison | "2019 receiving yards: player A (team) or player B (team)?" |
| Classic (bank.js) | Short | Recall | The existing 7,129 questions |
| Scout report | Short | Team recognition | "2015: record · PF · PA · playoff exit. Which team?" |
| Final score | Short | Game memory | "2019 Divisional · HOU at KC. Final?" with four real playoff scorelines |
| Monster game | Short | Single-game recall | "Week N, year, vs OPP: passing line. Who?" |
| Who am I (clue ladder) | Deep | Deduction | Season line → college → draft slot → teams; fewer clues earns more yards |
| Name 3 of 6 | Deep | Partial knowledge | "Tap the 3 with 1,000+ rushing yards in 2016" (partial credit) |
| Match the lines | Deep | Association | Pair 3 players with 3 season lines from the same year |
| Put in order | Trick | Ranking | "Order by 2018 receiving yards" or "by draft pick" |

Difficulty target is 80/100. Over/Under lines sit 4–14% from the true value. Duels use the same stat, the same year and a gap of 3–20%. Distractors come from the same position, the same season and similar values. Ladders lead with a non-peak season.

### Dimension 2: play-calling
| Play | Format | Gain if right | If wrong | Clock |
|---|---|---|---|---|
| Run | binary | 4–7 yd (look-adjusted) | Stuffed, −2 to +1 | 35 s, runs |
| Short | 4-choice | 8–13 yd | Incomplete | 25 s, or 6 s if incomplete |
| Deep | ladder / pick-3 / match | 18–45 yd (by clues or partial credit) | Incomplete. **Interception** against Two-high | 10 s or 6 s |
| Trick | put in order | 30+ yd | **Fumble**, turnover | 10 s, once per possession |

Defensive looks change the math each snap: **Base**, **Blitz** (deep +10 yards, run −2), **Two-high** (deep miss = INT, short +3), **Stacked box** (run −3, deep +8), **Prevent** (late, short +4, deep −10). A **Goal line** look appears inside the 5. The look is shown as a chip with a one-line tell.

4th down offers **Go**, **Field goal** and **Punt**. The FG make probability comes from real 2015–2025 kicking by distance bucket, computed from nflverse season stats. The panel shows expected points: FG % × 3 against Go, using *your own* hit rate for that play type (from your scouting report). The punt shows the real 2015–2025 net average. PAT uses the real post-2015 rate (94.4%). Two points is a Short or Deep question.

### Dimension 3: game situation
- Real downs and distance, with a first-down marker on the field.
- A game clock in seconds. Runs keep it moving, incompletions stop it, there are 3 timeouts, spikes (cost a down, 3 s) and an automatic two-minute warning.
- **Defense:** in Regular and Franchise games the opponent gets the ball. You see their formation (a tell with real tendencies by down and distance). You call **Run fit / Zone / Deep help / Blitz**, then answer a question. In Franchise it's about *the opponent's* franchise. A correct read plus a correct answer makes a big play (TFL, PBU, sack, INT). A wrong read limits the damage. A miss gives up yards. The opponent punts, kicks real-probability field goals, goes for it late and kneels to close out the game.
- **Situations:** 12 one-possession practice situations kept, plus a full **Fourth quarter** and a **Goal line stand** played on defense.

### Dimension 4: progression (stored in `ratio.drive.v1`, separate from the diary)
- **Cards:** a correct Who-am-I, Duel, Over/Under, Pick-3 or Match answer can award that player's card, showing a real season line from data. Duplicates level a card up to level 3. Before kickoff you set a **3-card hand**. Each card is playable once per game: QB removes a wrong option or reveals a free clue, RB makes the next Run unstoppable (min +5), WR/TE adds yards to the next completion, a defender forces a stop on a missed defensive snap, and K adds +10 percentage points to a kick.
- **Staff:** one OC and one DC. Defaults are free. Others unlock at milestones (cards collected, games won, daily streak, answer streak). Examples: Air Raid (deep +5), Ground & Pound (runs never lose yards), Clock Manager (4 timeouts), Blitz Lab (correct blitz = strip-sack chance), Film Room (shows the opponent tendency %).
- **Scouting report:** accuracy by format, era (2010–14, 2015–19, 2020–25) and team, the best answer streak, drives, TDs and the film room of recently missed questions with the right answers.
- **Daily drive:** a date-seeded situation where everybody draws the same question for the same call order. One counted attempt per day plus a copyable grid (text only).

### Dimension 5: Franchise
- Each game is a full fourth quarter: start score and field position from the existing difficulty table, with defense possessions in between.
- **Rivals:** division opponents (real divisions) are tagged Rivalry. They start harder and draw opponent-themed questions.
- **Playoff pressure:** no topic preview in road playoff games, and the playoff mix leans to Deep formats.
- **Narrative:** after each game, a headline built from what actually happened in your game (the deciding play, the turnover, the comeback), plus streak and clinch lines.
- **Record book:** best record, longest win streak, most points, biggest comeback and titles, across seasons.
- **Migration:** `ratio.franchise.v1` keeps loading. Saved seasons are unchanged. A v1 in-progress game converts to the new state (field position, downs and remaining snaps become clock time). New fields are additive.

## 4. Prioritized build plan
1. **Data pipeline** (`tools/drive_data.py`): one compact `dist/game/data.js` (players, notable seasons, team seasons, playoff games, single-game monster lines, kicking/punting rates). Validated in Python (years 2010–2025, no ties where uniqueness matters).
2. **Generators** (`dist/game/questions.js`): pure, seeded and self-validating (unique answer, distinct options, distractors genuinely wrong, years in range). Node tests generate thousands per format.
3. **Engine** (`dist/game/engine.js`): a pure, serializable state machine with seeded RNG covering downs, clock, looks, plays, defense, kicks and the score. Unit tests cover the rules.
4. **UI** (`dist/drive.js` + `drive.css`): scoreboard, field with marker, play-call grid, the format widgets, feedback with animation, the 4th-down EV panel and the defense call screen.
5. **Profile** (`dist/game/profile.js`): stats, cards, hand, staff, daily, share text.
6. **Franchise rewrite** on the new engine with migration, rivals, narrative and records.
7. Polish: motion (Motion Mini via `glide`), reduced motion, a one-handed layout, a11y and load time (lazy data).

Deferred: play-by-play "real situation" questions (what did the team call on 4th and 1), a numeric final-score entry, and leaderboards (no backend).
