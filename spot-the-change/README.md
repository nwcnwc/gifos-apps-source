# Spot the Change

A party game for a GifOS meeting. One player, the Changer, is studied for 12 seconds. The Changer
ducks out of the picture, changes two things on themselves, in their hands or right behind them, and comes back. Then
everyone taps where: hair and head, face, top, hands and arms, or behind the head.

**Faces have to be visible.** A meeting blurs videos until it has a password and everyone has the camera
on with "No blur". The game cannot see the videos, so it says this to everyone before Start, again while
people get ready, and to whoever joins late.

Written for GifOS meetings. The table (who plays, who keeps score, checked rows, secrets) is
[party-kit](../party-kit/README.md).

```
index.html     the table, a turn (get ready, look, out of sight, find it, show it, points), the final score
style.css      a night-time viewfinder; phone-first, two columns when wide
content.js     the five zones, 71 ideas for the Changer, five tips
game.js        the rules. Pure: ideas, reduce(), the points of a turn, the reveal check
secret.js      what each copy does with secrets (pick, commit, answer taps, open, check, object)
app.js         screens only
i18n/*.json    en, de, es, ru, zh-Hans (the ideas are English only; the first screen says so)
icon.mjs       the icon animation
cover.svg      the store picture; screenshot.png is made from it
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: ideas, points, looking against guessing, whole games on a simulated table, leavers, cheats, a scorekeeper that rewrites the game, honest games that must stay quiet
```

## The rules, with the numbers

| | |
|---|---|
| GET READY | 5 s, 9 s on the first turn. Find the Changer's picture. The Changer comes close and already reads three ideas |
| LOOK | 12 s. Everyone studies the Changer's video |
| OUT OF SIGHT | 25 s at most. The Changer ducks out of the picture, changes two things, comes back, picks their two zones and taps "I'm back"; everyone else is asked what they remember. 3 s later the hunt opens. No zone when the time is up: 6 s more, once. One zone is allowed, and everyone is told it is one |
| FIND IT | 25 s. One tap more than there are changes. A wrong tap costs a point and locks you for 5 s. Ends early when nobody has anything left to tap |
| SHOW IT | 12 s. The zones are opened with what was changed in each (the place, and the idea when the Changer tapped one) and who found it. The Changer shows the changes, the others say whether it was really so: "Yes" or "No". Ends early when everyone has answered |
| Points | 1 for each change found, 1 back for each wrong tap (a turn is never below 0), 1 more for the first to find all without a wrong tap; the Changer 1 for each player who did not find all; the Changer gets nothing when everybody found everything, or when more than half say "No"; then wrong taps cost nothing either |
| Turns | everyone is the Changer once; twice at a table of three; or as set before the start |
| Players | 3 to start, 8 at most, the rest watch |

Looking has to beat guessing. `test.js` plays 100 games of 20 turns with random zones: tapping zones in a
fixed order without looking is worth about half a point a turn, one tap that is right 1, seeing both
changes 2.9.

## How a turn keeps the zones secret

1. **The pick.** While the Changer is out of the picture, the Changer's device publishes only a salted commitment to
   the two zones and what was changed in them (a hash of a fresh 128-bit salt and both), and how many they are. The
   pick can change until Done; each change is a new commitment with a new salt. No commitment, no looking: the turn is
   void.
2. **Taps** travel boxed to the Changer's key, padded to one length. The Changer's device answers each
   with "found" or "not there" and nothing else, so the others see that a tap was wrong, not
   where it was. A zone counts once, and a tap too many is not answered.
3. **The lock.** After "not there" a device waits 5 s. The Changer's device does not answer a tap that
   comes sooner, and the scorekeeper drops an answer to one.
4. **The reveal.** When the looking is over the Changer's device opens the commitment, with one signed message that
   also says who found which change, how many wrong taps each player made and in which order players were done. The
   scorekeeper and the other devices check that the salt and the zones give the commitment. A reveal that fails, or
   never comes, means nobody scores that turn, and everyone is told.

The three ideas are drawn on the Changer's own device. They are suggestions, not a deal: the Changer may
do anything, so there is nothing to prove about them. They are published when the zones are opened, so
that no idea is shown twice in one night.

No shared row is meant to hold a zone, its number or an unsalted hash of it before the reveal. `test.js` plays
whole games and searches the rows for zones and ideas.

## Fair play: what holds, what is noticed, what is not

One device keeps the score. The others check what they can see, and warn their own player. A warning stands
on the full page in words; in a phone's small view it is one line. It does not put the points right: the table decides.

**What no player can do from their own device, unless it keeps the score**

- Write the points, or answer, commit or open for somebody else. Such messages are ignored.
- Read the zones, or another player's taps, from the shared rows before the reveal.
- Change the zones once the hunt is on. Another answer does not fit the commitment, and the turn scores nothing.
- Get more answers than there are taps, or an answer during the 5 s lock, from an unmodified Changer's device. It
  answers nothing at all once the zones are open.

**What the other devices notice and say**, if they were there and awake for it

- *The locked-in answer* is another one than when the hunt began, or does not fit what was opened.
- *The hunt.* The finds, the wrong taps or the order on the board are not what the Changer's device said when it
  opened the zones. So a scorekeeper that gives itself or a friend a find, or drops its own wrong tap, is noticed.
- *The points* of a turn do not follow from its finds, taps and votes, a turn in the list was added, dropped,
  repeated or changed, or the scores are not the sum of the list.
- *The deal.* The Changer is not the player whose turn it was, or the players of a turn change while it is on.
- *The order of the game.* A turn goes back a step, a running turn gets another number, or another game takes its place.
- Only the player concerned can know these, so only their device warns: a find of theirs was struck out or a wrong tap
  added; their vote is missing or turned round; they were here but not dealt in or not counted; their own turn as the
  Changer was called void without a reason; the game ended while they still had a turn to come. If a right tap was
  answered "not there", or a find is listed that they never made, their device tells the whole table.

**What a modified scorekeeper can still do unnoticed**

- End a step early or late, so that a hunt is shorter for everybody.
- Say that somebody was away for a moment who was, or leave out a vote that came in the last seconds.
- Write the awards and "Best hidden" on the final screen as it likes. They carry no points.
- Use a change of scorekeeper: the new one may play the turn that was on once more, and the others allow it.
- When it is the Changer too: call a player first who was not, name the wrong change for somebody who found one of two,
  or list a find for a friend whose device keeps quiet.
- Anything a device could not see because it joined later, reloaded, slept or lost its connection.

Play with people you trust: the device that keeps the score has to be believed for the rest.

## What else stays possible

- **Seeing it happen.** The change is hidden because the Changer ducks out of the picture. One who stays in it shows the
  change to whoever is watching. The game cannot check that.
- **Telling someone.** The Changer, or anyone who has found it, can say the zones out loud or send it
  another way.
- **Guessing.** Two zones of five are right, so one blind pair of taps in ten finds both. Over a game it
  does not pay (see above), but a single lucky turn can.
- **The Changer judging.** The Changer's device answers the taps. A modified one can answer a right tap with "not
  there": the table is told at the reveal, but the points are not given back, also not the one a wrong tap costs. It can
  list a find for a friend, say which of two a player found, and say who was first.
- **The change itself.** The game never sees a camera. What the cards say is what the Changer tapped, not
  what the camera saw. A Changer can pick a zone and change nothing, or something tiny. The vote "Was it really so?" is the
  only check, and a majority can also use it unfairly against an honest Changer.
- **Spoiling a turn.** A modified Changer can refuse to open the commitment, or say that its device restarted, also
  after others have found the changes: nobody scores that turn. The table is told that the turn was void, but not that
  it was on purpose. It can also close the hunt with a false list; then the others read that the board and the Changer's
  device do not agree, and cannot tell which of the two is wrong.
- **Holding back messages.** The device that shared the game stores the rows and can drop or delay them. Any other player's
  modified device can do much the same: it can keep writing another player's older message back over the new one.
  For as long as it does, a tap can go unanswered, or a reveal may not arrive and the turn ends void. Nobody is warned.
  It cannot read a zone or a tap that way, and it cannot change a message.
- **Pretending to be someone.** Before a player's first key is seen, or while their device is away,
  another device can claim their seat's key. Everyone sees a line, and the real device complains when it is back.

## Known gaps

- **After a break in the connection** a device can warn in an honest game: "The board jumped", because it did not see a
  turn end, or that you were not counted, because the scorekeeper did not see you for a moment. Both are meant
  literally. The table decides what to make of it.
- **In a meeting the game closes for everyone when the person who shared it leaves the meeting.** The
  game says so on the sharer's first screen. Anyone, the sharer included, can stop playing with "Watch
  instead" and stay; if that person kept score, the next player takes over at once.
- **A reload by the person who shared the game** ends it for everyone in a meeting, just as leaving does.
  Anyone else can reload and carry on.
- **The sharer's phone asleep for 20 seconds** does not end the game: it carries on when the phone wakes.
  Sometimes one other person's meeting connection to the sharer does not recover by itself, and the game
  goes blank for that person.
- **On a phone** the full-screen game covers the videos. A whole turn is played in the small view under
  them: the ideas, the questions, the zones, the hunt and the vote. The points and the final score are shown there
  too. Starting a game needs full screen.
- **Blurred videos.** The game cannot know whether the videos are clear. One person with the camera off,
  also a late joiner, blurs everybody again.
- **After a reload** in a real meeting it can take a minute or longer until a guest is back in the game, longer
  the longer that person had been in the meeting. The others play on meanwhile.
- **Small pictures.** The game cannot make a picture large, and a meeting cuts every picture to a square. So it asks the
  Changer to come close, and all five places are on the person or right behind the head.
- **A restarted device** (a reload in the middle of a game) gives up its own turns as the Changer until
  the next game: the others seal nothing for its new key. It still looks and taps.
- The ideas are in English only. The translations of the interface were not checked by native speakers.

## Capabilities

`db` (the shared table and taps, and a private `save` collection for the sound switch and tonight's
ideas) and `multiplayer`. No camera, no microphone, no network. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node spot-the-change/test.js      # the rules
node spot-the-change/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT.
