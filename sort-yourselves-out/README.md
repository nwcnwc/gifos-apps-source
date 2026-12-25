# Sort Yourselves Out

A team game for a GifOS meeting. Everyone holds a secret thing; together the table hangs them all on one
ladder in the right order: lightest to heaviest, oldest to newest, slowest to fastest.

Written for GifOS. The table (who plays, who keeps score, checked rows, the private draw) is
[party-kit](../party-kit/README.md).

```
index.html     the first screen, the ladder, the final score
style.css      a workshop wall: green pegboard, a wooden ladder, cream tags; two columns when wide
content.js     162 things over 7 measures, each with its true number, its spread and its source
cover.svg      the store picture, drawn as SVG; screenshot.png is the same picture
sources.json   for every thing: the source, its title and what it says, and a second source (not packed)
game.js        the rules. Pure: which things may share a round, the pools, the points, reduce()
secret.js      what each copy does with hidden things (commit, add randomness, show), and its audit of the board
app.js         screens only
i18n/*.json    en, de, es, ru, zh-Hans (the things themselves are in English)
icon.mjs       the icon animation
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: the content rules, the pools, whole games on a simulated table, leavers and cheats
```

## The rules

1. The whole table is one team. A measure appears ("Lightest to heaviest"). Each player privately gets one
   thing; two each with three or four players; three each if only two are left.
2. One after another the players say their things out loud, 8 seconds for each thing. A player's things go
   on the ladder when their turn starts. Then 45 seconds of open talk. You move only your own things, with
   up and down buttons, by dragging, or by tapping the thing and then a rung. When everyone has tapped Ready the talk ends early.
3. The ladder is revealed from the bottom, rung by rung, with the true number: quick at first, slow for the
   last two. Then the things slide into the true order and each says how far it had to go. A thing on its true
   rung is worth 2 points, a thing one rung away 1 point, so a ladder of eight is worth 16. The round names its
   best call (the thing on its rung with the closest neighbour) and its worst miss.

A ladder hung blindly wins about 23% of the points with eight rungs and 36% with five; the lowest rating ends
at 35%.

Five rounds with five different measures, then a team rating and awards. Three can start; eight play a
round; more watch.

| what happens | the rule |
|---|---|
| someone joins late | they see the running round at once, read "You play from the next round", and are dealt in at the next round, from zero |
| someone leaves in the talk | their things stay on the ladder; anyone still playing may move them; nothing waits for their Ready |
| the player whose turn it is leaves | their turn ends at once; what they had hung stays, and anyone may move it |
| someone ends the game from the menu | the game asks first, says who ended it, and gives no rating if no ladder was finished |
| someone leaves before saying their thing | the hidden thing leaves with them: that rung is removed and the round goes on |
| someone is away 15 s while they still hold a hidden thing, or does not show it within their 8 s | the same: that rung is removed |
| the scorekeeper leaves | the next player in seat order carries the round on from the board, in the middle of any phase |
| a player's device reloads (not the sharer's) | if it still held a hidden thing, it gives it up for this round (it can no longer open it) and plays again from the next round; things already on the ladder stay |
| fewer than two things reach the ladder | the round is void: nobody scores, and the next round opens |
| two players are left | the game goes on, three things each. One player left: the game ends and says why |
| the person who shared the game leaves the meeting or reloads | the game closes for everyone (see "Limits of the meeting") |

## The numbers

Every thing carries its true number, the spread that reliable sources give for it, and a source
(`sources.json` adds the title, what the source says, and a second source). Two things are only dealt
into the same round when their spreads are clearly apart: for a ratio measure the bigger one's low end is
at least 1.2 to 1.5 times the smaller one's high end; for years there are at least ten years between
them. So no round turns on a difference that sources disagree about. `test.js` checks this for every
pair a round can deal.

Things that were shown at this table are not dealt again while their measure has enough fresh ones. Each
device also remembers for 12 hours what it has shown, and the one that taps Start passes its list on. Nobody
can check that list, so it is only a wish: it counts in a measure only while it leaves at least two things
for every rung, and it never leaves a pool with a single thing if there is another that fits.

## How a thing stays private until it is said

1. **Pools.** When a round opens, the scorekeeper picks the measure and, for each rung-to-be, a small
   pool of things. Any thing of one pool is clearly apart from any thing of every other pool. The pools
   are public.
2. **The draw.** Every player keeps a commitment ready (a hash of a salt and a number only their device
   knows). The round locks the commitments in; only then does every player add a random value that names
   them. Which thing of its pool a player holds follows from that player's hidden number and the *other*
   players' random values.
3. **My own part.** Each device compares the board with what it sent itself. Another commitment or another
   random value under its player's name, one of its old commitments dealt again, or a value under a name that
   was not dealt in: then it shows a warning, sends nothing more for this draw and keeps its own things out
   of the round.
4. **Saying it.** When a player's turn to speak starts, their device opens the commitment. The
   scorekeeper, and then the other devices, check it and work out the same things. A number that does
   not open the commitment puts nothing on the ladder, and everyone is told whose it was.
5. **The record.** Each device keeps its own record of the game, for the whole sitting: how far it had come, the
   draw of the round, what was opened, how the ladder hung, and the points it counted itself.

## What is safe, what is noticed, what stays possible

One player's device keeps the score and writes the board. The other devices check it; they cannot replace it.

**What no other player can do** (somebody who does not keep score)

- Read your hidden thing from the shared rows before your turn. They see its pool, and that can be a single
  thing (see below).
- Put another thing in your hand, move your thing while you are in the game, or answer in your name, as long as
  your device is there.
- Change their own commitment or random value once the round has it. A commitment that was used before, or that
  another player holds, is not taken.

**What the other devices notice and say, with a red line**

- Your own device: a commitment, a random value or an opening under your name that it did not send.
- A device that was there: a value under a name that was not dealt in; a commitment, random value, pool or opened
  thing that changes afterwards; a thing that does not follow from the draw.
- A thing on the ladder that changes its place among the others although nobody who may move it asked, and any change
  once the reveal has started.
- Points of the round, of a player or of the team, the highest total, the list of rounds or the count of right rungs
  that differ from the device's own count.
- A board that goes back, skips to another round or game, or ends early without a reason.

A warning puts nothing right: the board stays as the scorekeeper wrote it. Ask, and start a new game.

**What a modified scorekeeper can still do unnoticed**

- Pick the measure and the pools: easy ones, or pools of one thing.
- Leave out a player's random value or opening as if it had come too late, leave somebody out of a round, or shorten a
  turn or the talk.
- Make up a random value for a dealt player who has left or whose device is asleep: only that player's own device could tell.
  With that it can choose among the things of its own pool.
- End the game early in somebody else's name.
- Put a thing on another rung than its owner asked for, in the moment the owner moves it. The owner sees where it hangs.
- Write wrong numbers of moves for the awards "Restless hands" and "The statue".
- Use a gap in what a device has seen. A device that has just joined or reloaded believes the board it finds, for about ten
  seconds also what stands under its own player's name. A device that slept takes over what it missed. When another
  player takes over the scorekeeping, a change made in the 8 seconds before (30 on a device that kept score itself)
  can pass.

This list may not be complete. Play with people you trust: the device that keeps the score has to be believed for the
rest. Each device shows a line when the scorekeeper changes, and the menu says who keeps score.

**What the game does not try to stop**

- **Looking up the answers.** The true numbers are inside the app, on every device. Anyone who opens the
  app's files, or just searches the web during the talk, knows the right order. The menu says so. It is a team
  game: there is nobody to beat.
- **Knowing a hidden thing early, roughly.** The pools are public, so a modified device knows that
  Bob's hidden thing is one of the few in his pool before Bob says it. With five or six rungs a pool almost
  always holds two things or more. With seven or eight rungs some measures have too few things for that: about
  one pool in five then holds a single thing, which is known outright, and more late in a long evening. The
  player who taps Start can push that up a little with a made-up list of things "seen tonight". It also knows from
  the pools roughly where each rung will end up. Since everything is said out loud seconds later, this spoils a
  surprise, not the score.
- **Your own thing.** A modified device can read its own thing the moment the deal closes, a little
  before the screen shows it.
- **Saying something else.** A player can say a different thing than the one on their card; the ladder
  shows the true one when their turn starts.
- **Two players together.** A player and the last one to add a random value can steer which thing of
  the pool that player gets.
- **Refusing to show.** A player whose device never opens its commitment only removes their own rung.
- **Moving a leaver's thing.** Once a player has left, anyone at the ladder may move their things. That
  is the rule, not a fault, but it means a leaver cannot defend their rung.
- **The device that shared the game** stores the rows and can drop or delay them: rounds stall, or
  players are skipped as "too late". It cannot change what a commitment opens to.
- **Pretending to be someone.** Before a player's first key is seen, or while their device is away,
  another device can claim their seat. The others see a line, and the real device complains when it is back.

**A warning can be nobody's fault.** If the room was split and two groups played on apart, or a device missed the
end of a game, the boards do not fit and the warning shows although nobody cheated. It goes away with the
next game.

## Limits of the meeting

- **The game ends for everyone when the person who shared it leaves the meeting or reloads the page.** The
  first screen tells the sharer to stay. Anyone, the sharer included, can stop playing with "Watch
  instead" and stay; if that person kept score, the next player takes over at once. If the sharer's
  phone sleeps, the others' rounds go on only as far as the meeting still delivers the shared rows.
- **A guest who reloads can take a minute or longer until they are back in the game.** The others play on.
- The meeting can lose a player's seat for some seconds. The buttons stay for about 6 seconds, and what the
  player taps in that time counts when the seat is back, if the step is still open. If it happens before the player's things
  are on the ladder, the things are gone for this round, as if the player had left.

## Known gaps

- The meeting can show its own toolbar over the lowest 120 px of the game for a few seconds. During a round the
  ladder, the menu and the one button end above that line, in every panel that is 560 px high or more (720 px when it
  is 430 px wide or less). In a lower one, and on the first and the last screen, the lowest button can be covered
  until the toolbar hides itself.
- The things, their hints and the revealed numbers are in English only. The first screen says so in the
  other four languages. The interface translations were not checked by native speakers.
- The game needs nobody's camera or microphone and does not use the Stage: saying a thing out loud is
  left to the meeting. A player who is muted can still play; the ladder shows their thing.
- Ready is cleared for everyone whenever a thing moves, so two people who keep moving the same pair can
  hold the reveal until the 45 seconds are over.
- With eight players a round has eight rungs, the most a small panel can show with 44 px buttons.

## Capabilities

`db` (the shared table, and a private `save` collection for the sound switch and tonight's things) and
`multiplayer`. No network, no camera, no microphone. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node sort-yourselves-out/test.js      # the rules
node sort-yourselves-out/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT.
