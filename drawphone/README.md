# Drawphone

Draw & guess and Telephone for a GifOS meeting: one draws and everyone races to guess, or draw, pass it
on, and guess what they drew.

Telephone follows **[Drawphone](https://github.com/tannerkrewson/drawphone)** by Tanner Krewson (MIT),
whose game needs a Node server for its rooms. This copy has no server: the meeting is the room. Draw &
guess was written for GifOS. The table (who plays, who keeps score, checked rows, secrets) is
[party-kit](../party-kit/README.md).

```
index.html     the table, a turn, the final score, Telephone
style.css      a sketchbook on a night-blue desk; phone-first, two columns when wide
words.js       the word pack: 600+ words in five languages, with levels and extra accepted answers
game.js        the rules. Pure: the judge, lists, the word draw, reduce() for both games
secret.js      what each copy does with secrets (commit, add randomness, judge, hint, reveal, check, compare)
draw.js        the pad (finger or mouse) and the viewer that plays incoming ink as a moving line
app.js         screens only
i18n/*.json    en, de, es, ru, zh-Hans
icon.mjs       the icon animation
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: the judge, lists, whole games on a simulated table, leavers and cheats
vendor/        the MIT notice of Drawphone (packed inside the GIF too)
```

## How a turn of Draw & guess keeps the word secret

1. **The deal.** Every player keeps a commitment ready (a hash of a salt and a nonce only their device
   knows). When a turn opens, the drawer's commitment is locked into the board. Only then does every
   other player add a random value that names that commitment.
2. **The words.** The six words of the turn follow from the drawer's nonce and everyone's random
   values. Only the drawer's device has the nonce, so only it can work them out; the drawer cannot
   steer them, because the commitment was locked before the random values existed. The first three are
   offered, the next three are the "other words".
3. **The clue.** The drawer publishes one clue, in the language of the person who pressed Start, and a sealed note of which
   of the six it took. With the built-in words the clue is the exact shape (one mark per letter) only when at least 20 unused
   words have that shape; otherwise it is just the number of words, or no more than "length not shown". So each built-in level
   starts with 20 words or more that fit. A list of your own can have fewer.
   Later, single letters open as hints. The drawer does not choose them: one rule splits the words that fit into parts of at
   least 8, the second time at least 4, and the word's part decides which letter opens, or that none does. So a missing hint
   gives away no more than a hint. (With fewer than 20 words at the start these parts can be smaller.)
4. **Guesses** travel boxed to the drawer's key, with the name of their maker and the turn inside, so nobody can send
   somebody else's again. The drawer's device judges them and publishes verdicts: a wrong guess in words, a right one only
   as "got it", a near miss only as "close" for that guesser. **One guess asks about one word:** "close" is said only when the
   guess is near a single one of the words that fit the clue. A guess with several answers in it, joined up or not, or one that
   is near several words, gets one and the same reply whatever the word is. The device judges three guesses of one player at
   once and then one more every three seconds.
5. **The reveal.** When the turn ends the drawer opens the commitment, but only when its own clock has run out, everyone here
   has guessed right by its own judging, or one guesser has been left for 15 seconds. If the scorekeeper ends the turn
   earlier, the word stays closed and the turn ends without points. From the moment it opens the word the drawer's device
   counts no guess. The scorekeeper and every other
   device recompute the words and check that the revealed one was on offer and that the clue and the
   hints were true. Points go on the board only then. A reveal that fails, or never comes, means
   nobody scores that turn, and everyone is told.
6. **Afterwards** each guesser's device re-judges its own guesses against the revealed word. If a
   right guess was refused, it tells the table.

Before the reveal no shared row holds the word, its number, an unsalted hash of it, or a seed that yields it, and what is
public always leaves several words possible. `test.js` plays whole games, searches everything any device could read, and
counts the words that fit the clue at every level and in every language.

## Cheating: what is ruled out, what is noticed, what is not

**What no player can do** (anyone but the player whose device keeps score):

- Read the word itself, or its number, from what the devices send each other before it is revealed. What is public narrows it
  down to a group of words (see "Knowing the deck" below), not to one.
- Score, judge, open hints or reveal in somebody else's name. Every row is signed, and only players at the table count.
- Read what somebody else guessed right or nearly right, or send that guess again as their own. Guesses are boxed to the drawer.
- As the drawer: choose the words that are dealt, or change the word after the clue is out.
- Send words with a reaction. Its row holds the number of one of four pictures, and nothing else is shown.

**What the other devices notice and say.** Each one remembers what it saw while it was awake and puts up a red line, which
stays until the next game, when it sees:

- points that do not follow from the counted turns; a counted turn that was changed, struck out, left out or invented;
- a turn that goes back, or more turns than agreed; a game dropped in the middle; settings, teams or used words changed;
- a commitment, a random value or the clue changed after it was settled; players nobody has seen; hearts from nobody.
- Only on the screen of the player it concerns: a guess, a heart or a random value you never sent, a turn of yours you never
  opened, or your turn as the drawer cut short.
- Without a red line: a right guess of yours that was refused, or a hit you never made. Your device tells the table.

**What a modified scorekeeper can still do unnoticed:**

- set the speed bonus of a right guess inside its limits (50 to 100 points); ignore a guess or a heart as if it came too late;
- change the order of drawing, skip a turn by saying that the drawer was away, or end the game early;
- when it also draws, leave out other players' random values and so choose among a few deals;
- change something at the moment another device takes over the score, or while a device sleeps or has just joined.

Play with people you trust: the device that keeps the score has to be believed for the rest.

Some things need no modified scorekeeper:

- **Telling someone.** The drawer, or anyone who has it, can say the word aloud, or agree on a code (reactions too).
- **Knowing the deck.** The word pack is open, so a modified guesser's device can list the words that fit the clue and try them
  one by one: three at once, then one every three seconds, without looking at the drawing. In simulated turns such a device
  knew the word after 15 seconds in about one turn in five, and after 30 seconds in about two in five.
  Its wrong guesses stand on every screen. **A short list of your own is no protection:** with 30 words it was one
  turn in two after 30 seconds, with 10 words nearly every turn.
- **Two players together.** The drawer and the last player to add a random value can pick the words between them.
- **The drawer judges.** A modified drawer's device can accept a wrong guess from a friend, and it knows the "other words"
  from the start. A drawer who never opens the word spoils the turn: nobody scores.
- **"That's writing!"** is a vote: when more than half of those who guess say it, nobody scores that turn. Nothing checks
  that it is true. The votes themselves cannot be invented: every device looks for them in the voters' own signed rows.
- **"I sent no such guess"** can be said falsely. It costs that player's own points and the drawer's 30 for them, and a line
  names the player.
- **Pretending to be someone.** Before a player's key is first seen, or while their device is away, another device can claim
  their seat. A line says so.
- **The device that shared the game** stores the rows and can delay or drop them. It cannot read the word.
- **Telephone** has no score and no secrets: a modified device can read ahead. Word lists of your own can be read by everyone
  at the table. So can hearts, before the end.

A red line is a warning, not a verdict: a very bad connection can in rare cases put one up in an honest game.

## What changed since version 1.2

- **Writing the word does not pay.** Whoever guesses can tap "That's writing!", also while the word is shown. When more than half do,
  nobody scores that turn, and the drawing cannot become the drawing of the game.
- **On a phone on its side** the paper has the full height of the screen and everything else stands beside it.
- In Telephone the buttons that start something new come only after the last chain is told, a player who sent nothing is
  stepped over with the last words or drawing, and with five players nobody gets their own chain back.
- **Everyone draws.** You choose once, twice or three times each. Before, three people drew in a round.
- **New points.** A right guess scores 50 to 100, more the faster it comes, with 20 and 10 on top for the first two; the
  drawer gets 30 for each player who got it, 120 at most. Before, it was 10, 8, 6 and 3.
- **Each game stands alone.** It ends with a winner and a gallery. Totals no longer run on over several rounds.
- **The drawings come back at the end**, one after another on every screen, and a heart from each player makes one of
  them the drawing of the game.
- New: the drawer picks one of three words, two teams, word levels, your own lists, near misses, hints, and a word that no
  shared row gives away.
- Whoever has the word sees the answer they got it with and can send reactions that float over every screen. When one guesser
  is left, the clock goes down to 15 seconds; their points still count from the turn's own time.
- In Telephone your own work stays on screen while the others finish.
- A guess with two answers in it ("cat dog") does not count. A colour, a size or a number beside the word does no harm.

## When the room loses a seat for a moment

A connection that drops for a few seconds can cost a player the seat. The game waits 6 seconds before it treats that person
as gone: the guess box and the pad stay, the turn is not ended or skipped, and when the seat is back the clock shows the time
as if nothing had happened. "Watch instead" is no lost seat: it takes effect at once on your own screen.

## Known gaps

- **On a phone, a warning about cheating shows only when the game is open in full.** The small strip under the
  faces does not show it.
- The clue is in one language for the whole table: that of the person who pressed Start. Others see which language it is.
  A guess still counts in all five.
- With an own list of fewer than 40 words the clue is usually left out, because too few words share a shape. In a long game
  a short list runs dry; then the words used longest ago can come back.
- **In a meeting the game closes for everyone when the person who shared it leaves the meeting.** The
  game says so on the sharer's first screen. **A reload of that person's page ends the game too**, for
  everyone. Anyone, the sharer included, can stop playing with "Watch
  instead" and stay; if that person kept score, the next player takes over at once.
- **After a reload, a player waits.** Anyone but the sharer can reload: most
  are back in a few seconds, but somebody who joined the meeting late can wait up to about two minutes until
  the others' devices hear their page again. Their points are kept. A round they were
  drawing ends, and nobody scores in it.
- The translations (de, es, ru, zh-Hans), of the screens and of the word pack, were not checked by native
  speakers.
- The gallery is shown at the end of a game and is not saved in the file. Telephone rounds are.
- A drawing by someone who left before a late joiner arrived cannot be checked by that late joiner, so
  it shows blank in their gallery.

## Capabilities

`db` (the shared table, and a private `save` collection for Telephone rounds, word lists and the sound
switch) and `multiplayer`. No network, no wasm. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node drawphone/test.js      # the rules
node drawphone/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT. Telephone's chain rules after Drawphone, Copyright (c) 2016 Tanner Krewson; see
[`vendor/COPYING-drawphone.txt`](vendor/COPYING-drawphone.txt).
