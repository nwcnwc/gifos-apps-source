# Three Poses

A game of frozen poses for a GifOS meeting. One player gets a secret word and strikes three poses for it, without a
word and without moving; everyone else watches and taps one of twelve words. The sooner, the more points.

The table (who plays, who keeps score, checked rows, the private draw) is
[party-kit](../party-kit/README.md). The game is original; it needs no server: the meeting is the room.

```
index.html     the first screen, a turn, the final score
style.css      cut paper: cream sheets, cobalt blue people, one coloured sheet for each pose; phone first
words.js      20 boards of twelve words, one kind each (window.PARTY_CONTENT)
figures.js     the cut-paper people, as numbers: drawn on the screens and in the icon
game.js        the rules. Pure: the draw, points, reduce()
secret.js      what each copy does with secrets (commit, add randomness, tap, open, check, object)
app.js         screens, and the request to put the actor on the Stage
i18n/*.json    en, de, es, ru, zh-Hans (the words to guess are English)
icon.mjs       the icon animation: one person, three poses
cover.svg      the store picture (screenshot.png is its render)
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: the content, the points, whole games on a simulated table, leavers and cheats
```

## The rules

- 3 to 12 players, best with four or more. Three players pose twice each, more pose once (the table can choose).
- **A turn.** The actor gets into the picture and taps **I'm in the picture** (who does not within 25 s is skipped).
  They see the word and plan for 8 s while the others read the board. Then three times: 4 s to get into a pose, 8 s to
  hold it. After the third pose there are 4 s for the last taps.
- **The taps.** A guesser may tap from the moment a pose is held until the next one is held, and change their mind at any
  time. The last choice carries forward. A second tap on the same word says "sure". When every guesser here is sure, the
  word comes out at once; another tap takes it back. It shows the others that somebody is sure, never of what.
- **Points.** The right word kept from pose 1, 2 or 3 to the end: 3, 2 or 1. Leaving it and coming back counts from the
  return. The actor: 1 for each guesser who ends on the right word, and 2 more if somebody had it at pose 1, even if that
  person let it go later.
- **Late joiners** watch the turn that is on and play from the next one, level with whoever posed least.
- **Leavers.** A guesser who leaves is not waited for. If the actor leaves, is away for 15 s, or their device restarts, the
  turn ends and scores nothing. If the scorekeeper leaves, the next seat carries on in the middle of a pose. With two
  players left the turn is finished, then the game ends with the scores so far.
- **A slow line.** After the last taps every guesser's device has 5 s to open its taps. One that is held up still counts while the
  word is on show (9 s more).
- **A guesser whose page reloads** plays on, but the taps from before can no longer be opened: they tap their word again and
  it counts from that pose. If they do not, it is no answer.
- **No word twice in one evening.** Each device keeps what it has played (for 18 hours) and tells the next table. Boards nobody
  has seen come first. When a board returns, its played words are crossed out for everyone; once fewer than six would be
  left, that board starts again.

## How the word stays secret

1. **The deal.** The actor's device makes a commitment (a hash of a salt and a nonce only that device knows) and it is locked
   into the board. Only then does every guesser add a random value that names that commitment.
2. **The word.** Everyone's random values together decide which board is on the table. Which of its twelve words is meant follows
   from those values and the actor's nonce. So only the actor's device can work it out, and the draw is fair if every guesser's
   value is counted and none of them works with the actor. A device that saw the turn begin works the board and the
   crossed-out words out again and tells its player if they are not the ones on the table.
3. **The taps.** Each tap leaves a guesser's device as a commitment to a word with a salt. It names the turn and the player, so
   copying somebody's commitment is useless.
4. **The reveal.** After the last taps the actor opens the commitment and every guesser opens **all** of their taps or none:
   nobody can show only the ones that turned out well. The scorekeeper checks each one and counts; the other devices
   check the same again and warn if the board disagrees.
5. **Afterwards** each guesser's device compares the taps shown under its name with its own. If they differ it objects, and an
   honest scorekeeper strikes them: they score nothing and everyone sees it.
6. **Sealed means sealed.** Every device that was at the table keeps what it first saw: the actor's commitment, the dealt board,
   and the taps of a pose once no more taps can count for it. If one of those changes afterwards, it tells its player.
7. **Signed rows.** Each device also signs a short row of its own for the turn: its commitment if it is the actor's, the value it
   added, its taps (as commitments), whether it objected. The scorekeeper cannot sign for others. When the board shows a
   deal, a value, a tap or an objection in a player's name and no such row turns up, the other devices warn after about 6 s.
8. **The count.** A game starts at 0 for everyone and only a reveal adds points. Each device keeps its own count from the
   reveals it saw. A turn that was already under way when it first appeared, and that its actor or its guessers did not sign,
   is not counted.

A warning does not undo anything: false points stay on the board. The table decides what to do about them.

`test.js` plays whole games and checks that no row any device could read held the nonce, or the salt of a tap, before
the reveal.

## What stays possible

One device keeps the score and writes the board; all others check it. **Play with people you trust: the device that keeps the
score has to be believed for the rest.** The menu says whose device it is, and everyone sees "Scores are now kept on X's
device" when that changes.

**What a player who does not keep score cannot do**

- Read the word, or what somebody tapped, from the shared rows before the reveal.
- Copy a neighbour's tap, change a tap after the taps are closed, or show only the taps that turned out well.
- Tap in the name of somebody whose device is in the game (see "Pretend to be someone" below), tap as the actor, or score
  without a tap.
- Name the word they want to pose, unless they work together with the last guesser to add a value.

**What the other devices notice and say**

This holds for a device that was at the table, awake and connected at the time.

- A commitment, a dealt board or a tap that changed after it was sealed.
- A board of words, or crossed-out words, that do not follow from everybody's values.
- Something in a player's name that this player's device did not sign: a deal, a value, a tap, an objection, or a whole turn
  that nobody played. The warning comes after about 6 s, so the points can be on the board before it.
- Points that do not follow from the reveals it saw.

**What a modified scorekeeper can still do unnoticed**

- **Choose between a few draws.** If it also poses it can leave guessers' values out, as if their line were slow: with three
  guessers there are up to seven draws to choose from instead of one.
- **Drop a tap on its way**, as if it came too late. The player's own screen then says that the tap is still on its way or did not
  arrive in time.
- **Date its own tap back by one pose**, because an honest tap may still be on its way until the next pose is over.
- **Hold a step or cut it short**, end a turn or the game early, or start again from 0. Everybody sees it happen, no warning
  explains it. "Watch instead" or leaving by that player, or a new game shared by somebody else, ends it.
- **Rewrite the awards** and the best moments on the final screen. Only the points are checked.
- **Write what it likes for a device that was asleep**, came later, reloaded or had lost its line. Such a device goes on from
  the scores it finds. A modified device can also make itself scorekeeper by following the take-over steps, and if it brings
  another table with it, the others go on from the scores there.

**What any modified device, or any player, can do**

- **Talk, mouth, move.** The game cannot see a camera or hear a microphone. Freezing and keeping silent are up to the
  actor, and to the table. The actor can also message the word to a friend.
- **Know its own word early.** A modified actor's device knows it a few seconds before the plan begins.
- **See who has tapped** and who changed their mind, not what they tapped.
- **Use a second of grace.** A tap that says it was made for the last pose is believed for one second into the next.
- **Steer the word as a pair.** The actor and the last guesser to add a value can do that together.
- **Claim that words or boards were already played tonight.** That can decide which board comes next, not the word: crossed-out
  words are the same for everybody and at least six stay in play.
- **Object to its own true taps.** That removes its own points and what the actor got for them, and everyone sees who objected.
- **Refuse to open.** Without the actor's commitment the turn ends without points. A guesser who does not open their taps gets
  nothing and costs the actor that point.
- **Pretend to be someone.** Before a player's first key is seen, or while their device is away, another device can claim their
  seat. Everyone sees a line, and the real device complains when it is back, but taps could be faked meanwhile.
- **The device that shared the game** stores the rows and can drop or delay them: turns stall or are skipped. It cannot read the
  word from them.

## Known gaps

- **The game ends for everyone when the person who shared it leaves the meeting or reloads the page.** That is a limit of the
  meeting. The first
  screen says so to the sharer. Anyone, the sharer included, can stop playing with "Watch instead" and stay; if that person
  kept score, the next player takes over at once.
- **A meeting blurs every face** until it has a password and everyone has the camera on with No blur (or a background effect).
  One person without a camera blurs everybody again. The first screen says what to do; the game cannot see whether faces are
  blurred.
- **A guest who reloads the page can take a minute or longer until they are back.** That is a limit of the meeting. The player sees
  the game at once, but what they send does not arrive at first: the screen says that a tap is still on its way. The game
  goes on without them and takes them back when they are heard again.
- **A device that loses its line for longer than about 8 s** may carry on the game by itself. When it is back, one of the two
  games gives way, and a device can then show a score warning although nobody cheated.
- The words are English only. The other four languages say so on the first screen.
- On a computer the game asks the meeting to put the actor on its Stage; on a phone it does not, because the picture is no
  larger there and the meeting's question would lie over the words. So an actor on a phone is seen among the others. The actor can say no, and some meetings have no Stage: then the
  others find the actor among the pictures.
- **A phone in full screen shows the game and no faces.** The game says so to a guesser and names the way back to the strip,
  which holds the twelve words under the pictures.
- The meeting asks each person once whether the game may put them on the Stage. The game brings that question up on the first
  screen and asks to answer it first; left unanswered it stays in front of the lower part of the game. When somebody steps up, the meeting may open a
  window to frame their picture, in front of the game. The actor has to close it; the instructions say so.
- A pose needs a steady, well-lit picture from the waist up. The game asks for that and cannot check it.

## Capabilities

`db` (the shared table, a shared `stage` collection that holds each player's meeting id, and a private `save` collection for
the sound switch and what was played tonight), `multiplayer`, and `stage` (to ask the meeting to put the actor on its Stage).
No camera, no microphone, no network. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node three-poses/test.js      # the rules
node three-poses/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT.
