# Head Count

A party game for a GifOS meeting. A harmless statement appears; everyone answers Yes or No about
themselves in secret; everyone guesses how many said Yes; the count is shown; the most surprising Yes
gets the floor and tells the story. People can add statements of their own. Seven rounds, three to twelve players, best with four or more.

Written for GifOS. The table (who plays, who keeps score, checked rows) is
[party-kit](../party-kit/README.md).

```
index.html     the first screen, a round, the wait for a third player, the final score
style.css      a chalkboard: slate green, chalk white, yellow for Yes, pink for No; two columns when wide
content.js     the statements (165+), each one a sentence about "I" that leads to a story
game.js        the rules. Pure: points, the tally, reduce()
secret.js      what each copy does with its answer and its guess (commit, open, check the result)
app.js         screens only
i18n/*.json    en, de, es, ru, zh-Hans (the statements themselves are English only)
icon.mjs       the icon animation
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: points, openings, whole games on a simulated table, leavers and cheats
```

## The rules

1. **Answer, 12 s.** Each player taps Yes or No about themselves.
2. **Guess, 15 s.** Each player taps how many said Yes, themselves included. The screen says: look at
   their faces, do not say your answer. If somebody did not answer it says so ("4 of 5 answered"), and the
   numbers stop there. A tap in the last second or two can reach the scorekeeper too late on a slow connection; it is then
   not counted, and that player's screen says so.
3. **The count.** The hands go up one by one while the tally is chalked; then what each person guessed, and
   the points. Five or more answers: exact 3, one off 1. Two to four answers: only the exact count scores, 2.
   A player without an answer can still guess, but gets no points; the screen says so before they guess.
4. **The story.** The table taps whose Yes surprised them most (10 s; nobody can pick themselves).
   That person has the floor for 20 s. "Rather not" passes it to the next most picked. "One more?"
   adds 15 s, once. With one Yes there is nothing to pick; with none there is no story.

A phase ends early when everyone who is here has done their part.

**Nobody answered.** With fewer than two answers there is nothing to guess: no guessing, no points, and the same
round comes again with a new statement. The second time in a row the game waits until somebody taps Go on.

**Your own statements.** On the first screen, before a game starts, each player can have up to three waiting (5 to 90
letters). During a game nobody can add one or take one back. They are played first, in random order. The writer's name is shown after the count.

**The end.** Everyone on the first place won. Beside the score stand two awards and up to three moments of the
game: the only Yes of a round, the story most people asked for, the wildest guess.

## On a phone

In a meeting a phone shows the app as a strip 137 px high, under the faces. The whole game is played there:
Yes and No, the number (side by side up to seven, with minus and plus above that), the names, the story buttons. A
number that was set with minus and plus but not sent counts when the time runs out. Full screen has more room and
covers the faces, so there the game says how to get back to them.

## How the answers stay secret, and stay put

Both the answer and the guess are **commitments**: the device sends a hash of the value, a fresh
128-bit salt, the round and the player's own id. The hash says nothing about the value (two possible
answers could be tried in a moment, but not 2^128 salts). When the guessing is over the board asks
everyone to **open**: each device sends its values and salts, and the scorekeeper checks them against
the commitments. The commitments, the openings and the result stay on the board through the round, so
**each device runs the same check and counts the points itself**. If the board's count or scores do
not match, that device shows a warning to its player.

- A player cannot change an answer or a guess after the phase closes: an opening that does not fit is
  refused, shown as "not counted", and scores nothing.
- The scorekeeper's device writes the board and could exchange a commitment there. So each device remembers
  the commitments as they stood when the answering and the guessing closed, and warns its player if one of
  them is exchanged or added later.
- Each device also remembers who was dealt into the round, and warns if anybody else answers, guesses or scores in it.
- Once the answers are being opened, the round is counted, even if players leave. A device that saw the opening and
  then no count warns its player.
- A commitment copied from another player (to answer whatever they answer) cannot be opened: the
  player's id is part of it.
- No opening within 5 s counts as no answer, and no answer means no points for the round.

`test.js` plays these cases and searches everything any device could read before the opening.

## What happens when people come and go

| | |
|---|---|
| Someone joins late | They see the running round at once, read "You play from the next round", and are dealt in at the next round. |
| Someone leaves in the middle of a round | Their answer and guess are dropped and the round goes on. Nobody waits for them. Their points stay on the final board. |
| Someone's seat is lost for a few seconds (a bad connection) | Back in the same step, they are in the round again with what they had already chosen. Their buttons stay for about 6 s, and what they tap is sent when the seat is back. If the step is over, they play from the next round. |
| Someone is away (a locked phone) | Nobody waits for them; if they are back in time they can still answer. If a count went by meanwhile, their device takes the score from the board. Away with the floor for 15 s: the floor passes on. |
| The person with the floor leaves | The floor passes to the next person in the queue, or the next round starts. |
| The player whose device keeps score leaves | The next player's device carries on from the board, in the middle of the round. Answers already given stand. |
| A device reloads in the middle of a round | It reads the same game again. What it had committed to is lost, so that round counts as no answer for it; it can still do the steps that are left. |
| Only two players are left | The game waits and says so. A round whose answers were not opened yet is played again when a third player sits down; once they are being opened it is counted first. The two can also end the game and keep the score. |
| The person who shared the game leaves the meeting | The game closes for everyone. No game can prevent that in a meeting; the first screen tells the sharer to stay, and "Watch instead" lets them stop playing without leaving. |
| The person who shared the game reloads the meeting page | In a meeting this closes the game for everyone too, like leaving. Where the platform keeps the game open, their new copy reads the table again and plays on. |
| The phone of the person who shared the game sleeps for a while | The others wait for it. When it wakes, every copy agrees again. |

## Seeing each other

A meeting shows clear faces only when it has a password and every camera is on with No blur or a background effect.
The first screen says so to everyone, and a late joiner is asked for the camera too. The app cannot see whether the
faces are clear, so it never claims it. Somebody who would rather not be seen can turn the camera away and still play.

## Who has to be trusted

One player's device keeps the score. The menu says whose. Everything below is about a device that runs a modified copy of
the game; with the published copy none of it happens.

**What no player can do:**

- read a sealed answer or guess before the device it belongs to opens it;
- open another player's sealed answer as if it were their own;
- as a player who does not keep the score: change an answer or a guess after the step has closed, answer or guess in a round they were not
  dealt into, or write themselves points.

**What the other devices notice, and say on their screens** (also as one line in the small strip on a phone):

- points or a count that do not follow from the opened answers;
- an answer or a guess that was exchanged or added after the guessing closed;
- somebody who counts in a round without having been dealt into it, or a player the meeting does not show at the table;
- a round whose answers were opened and that was then not counted, for example because it was dealt again;
- a new game that starts before the old one has ended;
- on your own device: an answer in your name that is not the one you gave.

A warning does not repair anything: the points on the board stay as they are, and the table decides what to do. It does not say
who did it. A device that slept, restarted or joined during a round cannot check that round fully.

**What a modified scorekeeper can still do unnoticed:**

- choose which statement comes next;
- end a step early, or say that an answer, a guess or an opening came too late;
- leave a player out of a round;
- answer for a player who gave no answer (only that player's own device says so);
- miscount who was asked for the story, or give the awards on the final screen to somebody else.

Play with people you trust: the device that keeps the score has to be believed for the rest.

## What stays possible

Head Count is a game of faces, so the first item is the game itself:

- **Reading and telling.** Anyone can say their answer out loud, mouth it, or message a friend. The
  screen asks people not to; nothing can stop them.
- **Lying about yourself.** Nobody can check whether you really fell asleep in a cinema. A player can
  answer whatever makes their own guess right. The story round is the only check, and a fun one.
- **Your own secrets.** A modified device knows its own answer and guess early, as it should, and
  nothing else: the others' are sealed.
- **Opening last, or not at all.** Openings arrive one after the other. A modified device can wait,
  read the others' openings, and then decide **not** to open its own, or leave the table. It cannot change its answer,
  only withdraw it; it then scores nothing that round, but the count the others guessed at drops by
  its Yes. Two players together can use this to spoil one round for the rest.
- **The device that shared the game** stores the rows and can drop or delay them: a player's answer
  may arrive too late, or the game may stall. It cannot read a sealed answer.
- **Any player can shut another one out.** The devices share one store, and a modified device can write
  another player's older message back over the new one, again and again. For as long as it does, that
  player's answers and guesses may never count, so they score nothing. The scorekeeping can also jump from
  device to device, and a device may warn about the score. Nothing false is accepted, and no sealed answer
  can be read this way. The game cannot prevent it: who may write in the store is decided by the
  platform. If somebody's answers keep getting lost, start again without the player you suspect.
- **Slowing the table down.** A modified device can send very long messages and delay the others' answers
  by some seconds.
- **Reading a statement early.** What a player writes is on the shared table as soon as it is added, with who wrote
  it. A modified device can read it before it comes up, and knows whose it is. It learns nobody's answer.
- **Marking statements as shown.** Any player's device can tell the table that statements were already
  shown tonight. A modified one can mark most of them, so that the next ones come from the 20 that are left.
- **Pretending to be someone.** Before a player's first key is seen, or while their device is away,
  another device can claim their seat. Everyone sees a line, and the real device complains when it is
  back.
- **The Stage.** A player can say no to the Stage or step off it; the game shows where to look instead.

## Known gaps

- In a meeting the game ends for everyone when the person who shared it leaves the meeting or
  reloads its page. This is a limit of the meeting too.
- The statements are English only. The other four languages translate the interface and say so on the
  first screen. The translations were not checked by native speakers.
- A guest who reloads the page in a meeting can take a minute or longer until they are back in the game. This is a limit of the
  meeting.
- Always guessing the middle number does better than guessing at random, as in any game about a count. Reading faces
  does better still.
- "Shown tonight" is remembered per device for 18 hours. A table of devices that have never played
  together can still meet a statement one of them saw on another night.

## Capabilities

`db` (the shared table, a shared `stage` collection that holds each player's meeting id, and a private
`save` collection for the sound switch and the statements shown tonight), `multiplayer`, and `stage`
(to ask the meeting to put the storyteller on its Stage; each person is asked once and can say no).
No camera, no microphone, no network. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node head-count/test.js      # the rules
node head-count/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT.
