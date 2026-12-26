# Show-Off Showdown

A party game for a GifOS meeting, built on [party-kit](../party-kit/README.md). A challenge appears for
everyone ("Something older than you"); people fetch a thing that fits and hold it up to their cameras,
the room calls up the ones it wants to hear from, two plead their case, and the rest vote. Three or more players, six rounds, about ten minutes.

```
content.js   the challenges (window.PARTY_CONTENT): { id, text }, 135 of them
game.js      the rules, pure: the board, reduce(), points(), tally(), audit(), awards()
secret.js    what each copy does with its sealed vote, and what it re-checks (no page code)
app.js       the screens
style.css    the look: a small theatre at night
icon.mjs     the icon, drawn in code
cover.svg    the store picture (screenshot.png is its render)
build.mjs    packs everything with party-kit into one App GIF
test.js      node tests: points, awards, whole games on the simulator with leavers and cheats
i18n/        en, de, es, ru, zh-Hans (the challenges themselves are English only; the lobby says so)
```

Build: `node show-off-showdown/build.mjs`. Test: `node show-off-showdown/test.js`.

## The rules

| phase | time | what happens |
|---|---|---|
| fetch | 40 s | The challenge. Each player answers once: **GOT IT!**, **I will describe one** (from their seat), or **Nothing this time**. The phase ends when everyone here has answered; when only one is still away, no more than 15 s are left. |
| show | 3 s | 3-2-1. |
| call | up to 10 s | Everyone holds theirs up, and taps one person they want to hear from: one tap, final, not for oneself. Ends when everyone here has called. With only two things there is nothing to choose: 5 s of holding up. |
| lineup | 4 s | The two who go up, by how many each was called, and who else was called. |
| plead | 15 s each | The two speak in turn. "I am done" ends a plea early. |
| vote | 12 s | Everyone else in the round taps one of the two names. Final on the first tap. |
| open | up to 5 s | The sealed votes are opened together. |
| result | 12 s | Winner 4, loser 1, tie 2 each, nobody voted 1 each; every other fetcher 1; 1 for being called, however often; voters with the majority 1, when at least two voted. "Next round" moves on at once. |

Who goes up: the two who were called most; among equals, or when nobody called, those who duelled least so far.
As soon as there are only as many rounds left as players who were never up, the second place is kept for one of
them, and the first place too when there are more of them than rounds. The plate then says so. So with up to twelve
players everyone who has a thing every round goes up at least once.

After six rounds: the final score and at most two awards, for two different people where possible (Silver
Tongue, Most Wanted, Armchair Explorer, Fastest Legs, Crowd Whisperer).

Rules for the edges:

- **Fewer than two have one.** One: a walk-over, 2 points, no vote. None: nobody scores.
- **Late joiner.** Sees the running round at once, with "You play from the next round", and is dealt in
  when the next round starts. Their taps do nothing before that.
- **Someone leaves in mid-round.** No phase waits for a person who has gone: the fetch and the vote
  close as soon as everyone still here has answered.
- **A duellist leaves**, taps "Watch instead", or is away for 15 s while it is their turn to plead: another
  player who has a thing steps in, the most-called first, and pleads with a full clock. If nobody else has
  one, the other duellist wins without a duel. Once both have pleaded the vote stands, whoever leaves.
- **One voter only** (three players): the voter is the judge. The vote decides and pays the judge nothing.
- **A voter leaves after voting.** A sealed vote that is never opened is not counted. The same holds
  for a voter whose device restarts: the seal's key is gone.
- **The scorekeeper leaves.** The next seat carries on from the board alone, in the middle of any
  phase; votes sealed before and after the change are both counted.
- **Two players left.** The game stops, shows the scores so far, names no winner, and says that it needs three. Whoever had left before the end of a
  game stands below the others, marked as left. Play
  again works as soon as a third person is at the table.
- **A player's device reloads.** It reads the same board again and plays on. In a meeting this can take a minute or longer.
- **The device that shared the game.** If it sleeps for a short while the game goes on when it wakes.
  In a meeting, if that person *leaves or reloads the page*, the game closes for everyone, and somebody
  has to share it again: the first screen tells them to stay.
- **A challenge does not come twice in one night.** The board keeps which challenges were used, and every device
  remembers the ones it has shown (in its own private `save` collection) and tells a new table. A table always keeps
  thirty challenges to draw from: what a device has met is left out only as long as thirty others are free.
- **A tap in the last moment.** An answer, a call or a vote needs up to about half a second to reach the scorekeeper, more in a slow
  meeting. One that comes after its step has closed does not count, and the player who tapped is told so.

## Cameras and the Stage

The game declares no capability but its rows. Cameras and the Stage belong to the meeting, and an app
cannot see or steer them. So:

- **A meeting blurs every face** until it has a password and everyone has the camera on with No blur (or a
  background effect). One person who joins without a camera blurs everybody again. The first screen says what
  to do, and so does the line for somebody who joins late; the game cannot see whether it was done.
- "GOT IT!" is a promise. The seconds of holding up are where the room checks it with its eyes.
- The two duellists are asked to step onto the Stage with the meeting's own button. Where there is no
  Stage, or the host does not allow it, they plead from their own pictures; the game plays the same.
- Somebody without a camera can still take every part: "I will describe one" was made for that.

## How a vote stays sealed

A voter's device makes a random salt and sends only `hash(salt, [round, voter, choice])` to the board. A seal names its voter, so one copied from somebody else does not open. When the board
says the vote is closed, each device sends its choice and salt; the scorekeeper checks them against
the seal, and so does every other copy afterwards. A choice that does not fit its seal is thrown out
and named on the result screen. Nothing that reveals a choice is in any shared row while the vote is
open.

Each copy also checks what the scorekeeper writes, for itself. A finished round stays on the board in full until the next one is
finished, so a copy compares what was written down with what was played even when the result was never shown (`SOS.audit` in
game.js, `Keeper` in secret.js). What it finds is listed below.

## Fair play

One device keeps the score for all: it collects the taps and writes the board. The others check it where they can.

**What no player can do from their own seat**, also with a changed app:

- read a sealed vote while the vote is open;
- change a vote, a call or an answer after it was given, or give two;
- copy somebody else's sealed vote and have it counted;
- vote as one of the two, call oneself, or take part in a round without being dealt in;
- open a vote that does not fit its seal: it is thrown out and the name is shown.

**What the other devices notice.** They show a warning, which stays until a new game starts:

- points that do not follow from the rounds, or a finished round that was not played as it is written down, is changed later, goes missing,
  or was never played;
- a sealed vote that is exchanged, added, left out or taken away after the vote had closed, and the two names changing places;
- answers, calls or votes by somebody who is not in the round, or by a player nobody has seen in the room;
- two going up whom the calls and the turns do not send up, and a win without a duel although others who have a thing are sitting there;
- another challenge in the middle of a round, and a game that jumps to a point the device did not see played. That last line accuses nobody:
  two halves of a meeting that find each other again can cause it too.

Your own device also knows what you tapped. When the board shows something else, or something you did not do, it warns you, and the result screen
names you as someone who objects. When a tap of yours is not on the board, it says that the tap came too late.

**What a modified scorekeeper can still do unnoticed:**

- ignore a tap and claim that it came too late: only the player it belongs to reads that it did not count;
- say that somebody was away, so that another one goes up or steps in;
- pick a challenge it likes, for the challenges are drawn on its device;
- end a phase early, or hold it open for as long as it likes by starting the clock again: the others see the clock, but no warning. The way
  out is to share the game again from another device;
- break the game off and let a new one begin, which everybody sees;
- keep its own vote closed after it has read the others: it is not counted and its name is shown.

Play with people you trust: the device that keeps the score has to be believed for the rest. A line is shown when the scorekeeper changes.

A device that was asleep, was reloaded or came late cannot compare what it did not see, and does not know any more what it sent before the
reload. For a minute after it wakes it takes the board as it finds it.

## What else stays possible

- **Saying you have one when you do not.** The game cannot see your hands. The room can.
- **Agreeing on votes or calls beforehand,** out loud or over another channel. Sealing only stops people from copying a vote they were not told.
- **Seeing the calls come in.** Calls are not sealed. A changed app can read them before it makes its own. A call is worth 1 point, and a
  round's calls 3 at most. Not calling anyone is possible too: the round goes on when the ten seconds are over.
- **Opening last, or not at all.** A voter with a changed app can wait for the others' votes and then not open their own. It is
  then not counted and their name is shown; they cannot change it.
- **Choosing among fewer challenges.** A changed app can claim to have met almost every challenge before a game starts. Thirty stay in the draw, so
  it can pick those thirty, not the six that are played.
- **The device that shared the game** holds the master copy of the rows. It can delay or drop them, so the game stalls or a tap goes missing. It
  can also announce a key of its own under another player's name; the others then read "…'s device restarted" and the real player reads
  "Another device is trying to use your seat". With that key it could play in that person's place in later rounds.
- **Holding back another player's row.** Any changed app can keep writing a player's older row over the new one. Nothing false is
  accepted, but that player's tap can arrive too late.
- **Taking a seat's name before its first key is known,** when changed apps are as many as honest ones. The person's own device
  complains as soon as it is there.

## Limits of the meeting

- **On a phone, a warning about cheating shows only when the game is open in full.** The small strip under the
  faces does not show it.
- **When the person who shared the game leaves the meeting or reloads the page, the game ends for everyone.** Somebody has to share it again.
- **A guest who reloads can take a minute or longer until they are back** in their seat and their first tap is heard. They watch until then;
  no score is lost.
- **The meeting can lose a player's seat for a few seconds** without their doing. That player keeps the buttons, and what they tap counts when the
  seat is back, if the step is still open. The others do not wait for them, and if that player was up in the showdown and had not yet pleaded, somebody else steps in.
- **Everyone reloading at once** loses the game in progress: keys live in memory only.
