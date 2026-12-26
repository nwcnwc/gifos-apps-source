# Lips Only

A lip-reading party game for a GifOS meeting. One player mouths a short phrase without a sound; everyone
else watches their lips. Three times they tap one of four look-alike cards; the fourth time there are no
cards, they type what they think they saw, and the speaker crowns the funniest misreading.

**The game needs faces.** A meeting blurs them until it has a password and everyone has the camera on with
No blur or a background effect. The first screen says so; the game cannot check it.

The table (who plays, who keeps score, checked rows, the private draw) is
[party-kit](../party-kit/README.md). The game is original; it needs no server: the meeting is the room.

```
index.html     the first screen, a turn, the final score
style.css      a silent film: black title cards, cream type, lipstick red; phone first
phrases.js     100 sets of four phrases in four levels, and 88 phrases for the round without cards
game.js        the rules. Pure: points, the draw, reduce()
secret.js      what each copy does with secrets (commit, add randomness, answer, open, check, object)
app.js         screens only
i18n/*.json    en, de, es, ru, zh-Hans (the phrases themselves are English)
icon.mjs       the icon animation: lips mouthing four shapes
cover.svg      the store picture, drawn by hand in SVG (screenshot.png is its render)
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: the content, the points, whole games on a simulated table, leavers and cheats
```

## The rules

- 3 to 12 players. Everybody speaks once; the table can choose twice.
- A turn is one speaker and **four phrases**, each harder than the one before: a level 1 set, a level 2 set
  (level 3 in the second half of the game), a level 4 set, then a phrase **without cards**.
- **Levels.** Level 1 is the warm-up: four different lengths and first lip shapes. At level 2 two of the four
  phrases have the same number of syllables and the same first lip shape, at level 3 three, at level 4 all
  four. Level 4 phrases differ in one or two words, so timing the mouth is no better than guessing. No two
  phrases of a set differ only in letters that look the same on the lips (p, b, m; f, v; t, d, n).
- The speaker turns the camera on with No blur, checks in their own picture that mouth and chin are in it, mutes, and taps **They see
  my mouth** (20 s, then the turn starts by itself). **Skip my turn** passes to the next player.
- With cards: 5 to 7 s to read them (more for longer ones), 15 s of mouthing (up to three times, counted
  with **Said it**), and a 6 s last call for anyone who has not tapped. The first tap is final. After
  the last call the game waits 2 s more for taps that are still on their way: a tap made while the player's own
  clock still runs counts. One that needs longer does not, and that player reads that it came too late.
- Without cards: the same, but the readers type up to 40 letters and have 20 s after the lips close. Words
  not sent by then go out by themselves. Then every copy shows the real phrase and every misreading, large,
  and the speaker crowns one (20 s, more with many answers; crowning none is fine). Names are shown after that.
- A phrase is opened as soon as everyone still here has answered.
- **Points.** A right card 1, the first right card 1 more; the right words typed 2; the crowned misreading 1;
  the speaker 1 for every reader who got it. Case, articles, digits, spacing and slips such as swapped or
  doubled letters are forgiven; another word is a misreading, also when it looks the same on the lips.
- A late joiner watches the turn that is on and plays from the next one. A reader who leaves is not
  waited for. If the speaker leaves, is away for 15 s, or their device restarts, the turn ends and the
  phrase on the table scores nothing. A reader whose page reloads plays on
  once the meeting hears that device again (see Known gaps); a tap made just before the
  reload can no longer be opened and counts as no answer. When somebody
  has just left, the reveal waits up to half a minute longer for a device that hears nothing for a moment. If the scorekeeper leaves, the next seat carries on from the
  board in the middle of a phrase. With two players left the turn is finished, then the game ends with
  the scores so far and says it needs three.
- A set is not dealt twice in one evening: each device keeps the sets it has played (for 18 hours) and
  tells the next table. When a level runs dry it starts again. A free phrase can come back after 44 others.
- The table cannot check what a device says it has played, so that never uses a list up: at least 5 sets of
  each level and half of the free list stay in the draw. A device remembers only what was really played.

## How the phrase stays secret

1. **The deal.** When a turn opens, the speaker's device makes four commitments (each a hash of a salt
   and a nonce only that device knows) and they are locked into the board. Only then does every reader
   add a random value that names those four commitments.
2. **The phrase.** For each of the four rounds, the card to mouth (or the phrase of the free list) follows from that round's nonce and
   everyone's random values. Only the speaker's device has the nonce, so only it can work the card out,
   and a speaker who does not keep score cannot steer it, because the commitments were locked first. The cards on
   show and the free list are public; which phrase is meant is not on the board in any form.
3. **The answers.** A tap or a typed line leaves a reader's device as a salted commitment that names the
   player and the phrase. Sending a neighbour's commitment as one's own gains nothing: it cannot be opened
   under another name. The order of the commitments on the board decides who was first.
4. **The reveal.** After the last call the speaker opens that round's commitment and the readers open
   theirs. The scorekeeper checks each one and counts the points. Opening one round does not open the next:
   each has its own nonce.
5. **The other devices check.** They work out the draw, the card and the points again, remember what they saw
   sealed for as long as the page is open, and warn their player when the board says something else (the list below).
6. **Afterwards** each reader's device compares the pick shown under its name with the tap it made. If
   they differ it objects: that pick is struck for everyone to see and scores nothing.

`test.js` plays whole games and checks that no row any device could read held a nonce or a salt of the
deal before the reveal.

## Fair play

One player's device keeps the score and writes the board; the menu says whose. The other devices check it as far as
they can.

**What no player can do**

- Find the phrase, or somebody's answer, on the shared table before it is opened. Only the speaker's device knows the
  phrase (the speaker can of course tell somebody).
- Open an answer as something else than what was sealed, or score with a copy of a neighbour's sealed answer.
- Without keeping score: give points, answer twice, answer after the cards are opened, or act for another player who is
  connected.

**What the other devices notice and say**

- Something sealed was exchanged, was used before, or an answer was added or removed after the opening; the board went
  back a step or put the turn under another name.
- The public value of the draw does not follow from the random values on the board, or this player's own value
  was changed or left out long after it was sent.
- The card or the points do not follow from what was opened, or the scores do not match the reveals this device has seen.
- Somebody answered who is not in the game, or answered twice.
- An answer, an objection or a crown in this player's own name that this device did not send. Only that player's
  device can tell. The player also reads it when their own answer did not count.

A device that was asleep, was reloaded, joined late or lost its connection cannot judge what it missed. After a bad
connection a warning can also be a mistake.

**What a modified scorekeeper can still do unnoticed**

- **Choose the cards on show.** Its device picks the set, the order of the four cards and the free phrases that are left out.
  When that player is the speaker too, they can choose in this way which phrase they mouth, and tell a friend early.
- **Decide what arrives, and when.** It can lose a tap, put its own tap first, call an answer too late, ignore a crown or an
  objection, or end a phrase, a turn or the game early. The player it happens to may see it; the others are not warned.
- **Act for somebody who is away** or has just reloaded: add their random value (and so steer the draw), tap or object
  for them.
- **Pretend that a message got lost** and skip a reveal, with at most the points such a phrase can bring.
- **Write the extras.** The awards and the list of best misreadings on the final screen are not checked.
- **Use a change of scorekeeper.** The new one may start from a board that is a moment older. In that moment a tap can be
  lost or change places. A modified device can also make itself scorekeeper; the others then read whose device keeps
  the scores.

**Play with people you trust: the device that keeps the score has to be believed for the rest.**

Some things need no change to the game at all:

- **Being heard or seen another way.** The speaker can whisper, forget to mute, or hold up a note; a reader can say the
  answer aloud or message a friend. The game cannot see a camera or hear a microphone.
- **Two players together.** A speaker who tells a friend the card gains them both points. The speaker and the last reader to
  add randomness can also steer the draw together.
- **Your own secret, and your own speed.** A modified speaker's device knows all four of its phrases from the start of the
  turn. A modified reader's device can tap faster than a person and take the bonus for the first right card, if it guesses right.
- **Counting taps.** Everyone can see who has tapped and in which order, not what.
- **Knowing the list.** The free phrases ship with the game, so a half-read phrase can be matched against them. By saying
  falsely what was played tonight, a player can cut that list to 44 phrases and a level to 5 sets.
- **Favourites.** The speaker crowns whom they like. The names are hidden on screen until then, but a modified device
  can read them.
- **Objecting without cause** removes a reader's own points for that phrase and the speaker's one point for it; everyone
  sees who objected.
- **Refusing to open.** A speaker who does not open ends their turn, and that phrase scores nothing. A reader who does
  not open gets nothing for it and costs the speaker that point.
- **The device that shared the game** stores the rows and can drop or delay them.
- **Pretending to be someone.** Before a player's first key is seen, or while their device is away, another device can claim
  their seat. The others see a line saying that this player's device restarted.

## Known gaps

- **In a meeting the game closes for everyone when the person who shared it leaves the meeting or
  reloads the page.** The first screen says so to the sharer. Anyone, the sharer included, can stop
  playing with "Watch instead" and stay; if that person kept score, the next player takes over at once.
- **The same can happen when that person's device sleeps for about 20 seconds**, a locked phone for example.
  The meeting then takes them for gone. In five tries the game went on three times and closed on
  another player's screen twice.
- **A player who reloads the page in a meeting may wait a minute or longer to play on.** Until then they may
  see no game or only watch, because what they send is not heard at first. The game cannot shorten this.
  It goes on without them and takes them back when they are heard again. This is a limit of the meeting,
  not of the game.
- **On a very slow connection a tap in the last moment can still come too late** (more than about 2 s on its
  way). It then does not count, and the player is told.
- The phrases are English only. The other four languages say so on the first screen.
- Lip-reading needs a clear, large, well-lit face at a steady frame rate. On a small or dark picture
  the later levels become a guess. The game asks the speaker to check that mouth and chin are in their own picture; it
  cannot see it itself.
- On a phone the game is best in the small view under the faces, held upright. Full screen covers the faces, and on its side
  they are small: the game says so while there are lips to read.
- The game cannot mute a microphone. It does not ask for the Stage: on an upright phone the picture there is not larger.

## Capabilities

`db` (the shared table, and a private `save` collection for the sound switch and the sets played
tonight) and `multiplayer`. No camera, no microphone, no network. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node lips-only/test.js      # the rules
node lips-only/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT.
