# Too Close

A party game for a GifOS meeting. Everyone photographs one thing at home; each picture is then shown to
the others extremely close and widens in five steps. Guess it early for more points.

Built on [party-kit](../party-kit/README.md): players come from the meeting, one device keeps score, and
any other device can take over in the middle of a turn.

```
content.js   tips, ideas and the list of built-in pictures (window.PARTY_CONTENT)
game.js      the rules: pure, runs under node. The match, the crop, the points, reduce()
secret.js    what each copy does with secrets: offer a picture, put out crops, match guesses, reveal
art.js       26 original vector drawings for players without a camera
app.js       the screens
icon.mjs     the icon, drawn in code (screenshot.png shows the drawings of art.js)
test.js      node tests: whole games on a simulated table, with leavers and cheats
build.mjs    packs everything into one App GIF
```

Build: `node too-close/build.mjs`. Test: `node too-close/test.js`.

## Rules

1. Setup (2 minutes): each player gives one picture (a photo, a file or a built-in drawing), taps where
   the close-up starts (the game proposes the busiest spot, and refuses one with nothing to see) and types its name
   plus, if they like, another word for it. For everyday things the game adds the other names by itself: mug, cup.
   When only one player is still choosing, no more than 45 s are left.
2. One turn per picture, 45 s: five steps of 9 s, from a tenth of the picture to the whole of it.
   The others type guesses. The match forgives typing slips, capitals, articles and plurals.
3. The result shows the points first, then the near misses. The owner sees every guess and
   can count one of them: a near miss, or one of the last two steps. For the others the rest waits behind a button. The clock keeps running.
4. Guessers score 5/4/3/2/1 by step. The owner scores 2 for each guesser who needed step 3 or later. A miss the
   owner counted is worth half its step, rounded up, and nothing to the owner.
5. The final screen has the winner, then the wall: every picture with its name, its owner, who had it first and
   the best wrong guess (the one made when most of the picture was in view). A tap plays the zoom again.
   A turn that was lost has a tile that says why. The next game clears the wall.

One guess goes out every 2.5 s. A guess typed sooner waits and goes out by itself; it keeps the step it was
typed on. The rules keep the same pace: a player can have at most three guesses more on the board than one every
2.5 s since the look began. So six in the first step, and 21 in the whole look.

A late joiner watches the picture on show, guesses from the next one, and may add a picture, which goes
last. A guesser who leaves is no longer waited for. If the owner of the picture on show leaves, is away
for 15 seconds or restarts their device, the turn ends and nobody scores; until then the picture and the points wait. The game goes on with two
players and ends when one is left. A device that restarts loses its picture (it was only in memory) and
plays on as a guesser; the player can add another picture, unless theirs was the one on show.

## Where a photo goes

- The photo is cut to a square of at most 2048 px and kept in memory on its owner's device. It is never
  saved and never sent whole during the look.
- For each step the owner's device draws that part of the picture into a new 288 px canvas and encodes
  it again as a JPEG (about 5 to 25 KB). That crop is the only thing written to the shared `crop`
  collection; the row is replaced at every step and deleted after the turn. A wider crop is made only
  when the board says its step has begun and the owner's device has seen about that much time go by; the whole
  picture, at 288 px, when the look is over.
- Each device keeps the crops it was shown in memory until the next game, for the wall. Somebody who joined
  late or restarted lacks some of them: their device asks, and the owner of such a picture, if still here, puts
  the whole picture (288 px) out once more on the final screen. So people who arrive after a picture's turn can
  see it there. It is deleted when the next game starts.
- The names stay on the owner's device. The board holds a salted commitment to them from the setup on, bound to
  the game and to the owner. At the end of the look the owner's device publishes names and salt, and the others check
  them. It does not take the board's word for the end: it waits until the 45 seconds have gone by on its own clock
  (3 seconds less at most), or until it has itself called a guess right for everybody who is guessing.
- Guesses are sealed for the owner. The owner's device matches them and publishes the verdict: a wrong
  guess in words, a right one only as "has it".

## How a guess is kept honest

1. With every guess the guesser's device puts a salted commitment to its words on the board. The step a guess
   counts for is fixed there, when it arrives, not when the owner answers.
2. The owner's device answers only guesses that the board lists. The rules take no answer about any other.
3. After the reveal every guesser's device compares the list with its own guesses. If something is wrong, it
   opens that one commitment, and the rules decide by the words: a right guess counts for its step, a wrong one
   comes off the list, and words the guesser never typed are replaced by the true ones. If the owner's device had
   called a right guess wrong, a wrong one right, or shown other words, everyone sees a line that says so and the owner gets
   nothing for the picture. A guess with no answer may be a slow connection: it is counted, with no line. However late the
   name is shown, at least 10 seconds are left for this.

## What stays possible

One player's device keeps the score for all. "Modified" below means a device that runs a changed copy of the game.

**What a player cannot do, as long as the device that keeps the score is honest**

- Read a picture's name from the shared data before it is shown, or read what another player guessed right.
- Change the name of their picture once its turn has begun. A name that does not fit the commitment, or that is not
  shown at all, scores nothing for anyone.
- Use a copy of another player's commitment, for a picture or for a guess: it opens only for the player who made it.
- Guess for their own picture, for somebody else, after the look, or faster than the pace above.
- Object falsely to an owner's answer: only the words that fit the commitment open it.
- Have two pictures played in one game.

**What the other devices notice and say**

A device compares the board with what it has seen itself, from the moment it joined or last restarted. It shows a standing
warning when

- the scores do not add up from the list of right guesses, or a point has no guess on the board behind it;
- a locked name or a listed guess changes, a guess is put in after the look or for a step long past, or a player disappears;
- the game goes back to an earlier step, a player gets a second turn, a finished turn changes, or a new game starts in the
  middle of one;
- a guess of its own is missing or is not the one it sent, or its own right guess is not counted;
- for its own picture: the board shows an answer it did not give, or points for a guess it did not call right.

The last two are noticed only by the device they concern. The warning says that something is wrong, not who did it. After a
change of scorekeeper a device allows for a board that is a step older. A line is shown when the scorekeeper changes.

**What a modified scorekeeper can still do unnoticed**

- Stall, or break the game off, or refuse a guess or a name as if it had come too late.
- Make a step a little shorter or longer, and give its own guesses the better step when two are close.
- Get the name up to 3 seconds before the look ends.
- Write false counts for the awards on the final screen.
- Say false things about a player whose device has just joined, restarted, slept or left: nobody else may know better.
- Help a friend whose device is modified too.

Play with people you trust: the device that keeps the score has to be believed for the rest.

**What a modified owner or guesser can still do**

- An owner can send a crop that is wider than the step on show, or a different picture altogether. Other devices do not
  hold the original. They only refuse a crop that claims a later step than the board's.
- An owner can call a right guess wrong, answer late or not at all, list a wrong guess as right, or show words nobody
  typed. During the look the others see that false list; somebody falsely listed as right cannot guess again in that look,
  and the look ends early when everyone is listed. After the name is shown the guessers' devices put the list right as
  above, and the owner gains nothing. If a guesser's device has restarted since, or has left, the false answer stays.
- An owner can give the picture up, or not show the name, when the others did well: then nobody scores.
- An owner with a friend whose device is modified too: the friend keeps quiet about a wrong guess that is listed as right.
  That is worth what telling the friend the answer is worth, at most 5 points a picture for the friend, and 2 for the
  owner when it is listed at step 3 or later.
- A guesser can let a program type, at the pace above. A guess may hold one word too many, so ten guesses in the first step
  can try two names each: enough for about 20 of the 26 built-in drawings. A photo of your own is much safer from that.
- A guesser can stamp a guess with the step before the one on show for 2.6 seconds after a step opens, the same grace a
  slow connection gets. That is worth one point.
- Anybody can save the crops they are sent, or read from the shared data which of the others is close, although only the
  owner's screen says so.

**Without changing anything**

- Nothing stops an owner from saying what it is, or a guesser from telling a friend. A player who can see the owner's desk on
  camera may spot the object.
- A crop is a picture. Anyone can take a screenshot, also of the whole picture at the end of the turn. Do not photograph
  anything private.
- Counting a miss is the owner's call, also for a guess that is plainly wrong. Everyone sees what was counted, it is worth
  half, and the owner gets nothing for it.
- Two players may pick the same built-in drawing.

## Limits of the meeting

- **On a phone, a warning about cheating shows only when the game is open in full.** The small strip under the
  faces does not show it.
- **The game ends when the person who shared it leaves the meeting or reloads.** Their device also holds the master copy
  of the shared rows. A modified one can drop or delay them: a crop that does not arrive, a guess that does not reach the owner.
- **A guest who reloads can take a minute or longer until they are back in the game.** The reload loses that device's
  picture and its keys. If the picture was on show, the turn ends and nobody scores. If it was still to come, it is taken
  out, and the player can add another one, which comes last.
- **The meeting may start the game again on one device by itself.** This was seen after the sharer's device had slept, and
  once about 20 seconds after another player had left. It counts as a reload of that device.
- **Using someone's name while their device restarts.** For a picture, guesses are sealed to the key its owner has when
  the turn opens. Someone who takes a name before that could read the guesses and judge them, but cannot open the
  picture's name, so nobody scores. Everyone sees the line that the device restarted.

The general limits of the shared layer (keys, replays, a restarted device) are in the party-kit README.

## Not proven by the automated tests

The test meetings use a fake camera: "Take a photo" is driven through the photo sheet of the meeting, on
a desktop and on a phone-sized page, and the still is used as a picture in the game. A picture file and
"no camera here" are tested outside a meeting. No real lens and no real phone was used, so how sharp a
real close-up looks at the first step was not judged.
