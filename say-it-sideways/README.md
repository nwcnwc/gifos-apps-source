# Say It Sideways

A party game for a GifOS meeting. Everyone says the same dull line ("The soup is ready."), each in a
secret manner ("talking to a kitten", "a ship's captain in a storm"). Straight after each speaker the
others tap the manner they heard, and the card is turned over while the laugh is fresh. After each heat
everyone votes for the best performance, and the winner gives an encore.

Three to eight players. Written for GifOS; the table (who plays, who keeps score, checked rows) is
[party-kit](../party-kit/README.md). The game asks for no camera and no microphone of its own: voices
and faces come through the meeting, so everybody needs the meeting's microphone on; the first screen and
the speaker's card say so. Faces are blurred in a meeting until it has a password and everyone has the camera
on with No blur or a background effect. The game cannot read that, so it only says what to do, and it can be
played by voice alone.

```
index.html     the first screen, a turn, the final score
style.css      a small night stage with cream cue cards; phone first, two columns when wide
content.js     64 lines and 129 manners in 13 families (how a manner sounds), English
game.js        the rules. Pure: heats, boards, the deal, reduce(), the points, the awards, the vote for
               the best performance
secret.js      what each copy does with secrets (commit, add randomness, pick, open, check)
app.js         screens only
i18n/*.json    en, de, es, ru, zh-Hans (the screens; lines and manners stay English)
icon.mjs       the icon animation, drawn in code
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: content, boards, whole games on a simulated table, leavers and cheats
```

## The rules

- A **heat** is one line, a board of manners and up to four speakers. The board has two more manners
  than speakers and never two of one family, so every manner on it sounds clearly different. A manner that
  was shown leaves the board and a new one takes its place, so the last speaker is as hard to read as the first.
- Three or four players: one heat a round. Five: four speak and one listens, in turn. Six to eight:
  two heats a round (3+3, 4+3, 4+4), each with its own line and board.
- A **turn**: the speaker is dealt a manner (about a second), gets ready (6 s, 9 s for the first of a
  heat, or a tap), says the line (8 s, or a tap on Done), and the listeners pick one manner (12 s; the
  first tap is final; the scorekeeper waits 2 s more, so a pick made in the last moment on a slow
  connection still counts; the turn moves on as soon as everyone here has picked). Then the card is shown
  for 7 s with who picked what.
- **Who said it best?** After the last speaker of a heat everyone who heard it votes for one of the speakers
  (10 s, plus the same 2 s; sealed until all are in; never for themselves). The most votes get 2 points and an
  **encore**: up to 11 s to say the line again in any manner, with nothing to guess. A tie
  shares both; when every speaker has the same number of votes there are no points, only one encore for all. With no votes, or fewer than two speakers whose turn counted, the game goes on without it.
- "Done" takes no tap in the first 1.5 s, because it stands where "I am ready" stood.
- A listener who was right gets 1, the first one who was right gets 1 more. The speaker gets 1 for every listener who was right.
- A game is 2, 4 or 6 rounds. No line comes twice in one night and no manner while a fresh one is left
  in its family: the board remembers, and each device remembers for 18 hours in its own saved file.

Someone who sits down during a turn listens from the next speaker and speaks from the next round. A
listener who leaves is not waited for. A speaker who leaves, or whose device is away for 15 seconds,
ends the turn and nobody scores it. If the device keeping score leaves, the next one carries on from
the board in the middle of the turn. With two players left the game waits for a third, or the two
finish with the scores as they are. In a meeting the game runs from the device
of the person who shared it: when that person leaves the meeting **or reloads the page, the game
closes for everyone** and has to be shared again. That person can stop playing with "Watch instead"
and stay. A locked phone is not a reload. While the sharer's device sleeps, the meeting may
take the game off everyone's screen; when it wakes the game comes back with the same table and the
same score, and the turn that was running may score nothing.
Anyone else can reload: their new copy reads the table again, which can take a minute or longer in a meeting. A reload in the middle of their own turn
as the speaker gives that turn up.

## How a turn keeps the manner secret

1. **Before the turn** every player keeps a commitment on the board: a hash of a salt and a nonce
   that only their device knows.
2. **The deal.** When a turn opens, the speaker's commitment is locked into it. Only then does every
   listener add a random value that names that commitment.
3. **The manner** follows from the speaker's nonce and all those values, among the manners still on
   the board. Only the speaker's device has the nonce, so only it can work the manner out; the speaker
   cannot steer it alone, because the commitment was locked before the random values existed. Nobody deals:
   no device ever knows a manner that is not its own.
4. **The picks.** A listener's tap goes out as a salted commitment that names the turn and the listener. Another
   player who sends a copy of it cannot open it, and neither can anybody use it in another turn. When all picks are
   in (or the time is up) the listeners open theirs and the speaker opens the commitment.
5. **The check.** The scorekeeper and the other devices work the manner out again from the opened
   nonce, check every opened pick against its commitment, and add up the points. A reveal that does
   not hold, or never comes, means nobody scores that turn, and everyone is told.
6. **The best performance** is voted the same way: salted commitments that name the voter, opened together, counted
   again by each device. A vote for oneself is refused by the scorekeeper and left out by the other devices.
7. **Used cards.** The board lists the speakers' commitments that were opened. The scorekeeper quietly refuses one
   that comes back, and anything that does not have the form of a commitment, so a player who sends one spoils only
   their own turn.
8. **The score** is the sum of a log of turns and a log of best performances that sit on the board.

No shared row holds the manner, its number, its place on the board, an unsalted hash of it, or a value
that yields it before the reveal. This game seals nothing to anyone: there is no secret that a second
device needs to know.

## What no player can do

This holds as long as the device that keeps the score runs the game as it is written here.

- Read another player's manner, pick or vote from the shared rows before it is opened.
- Choose their own manner alone, as long as the random value of one honest listener counts.
- Change a pick or a vote, pick twice, pick after the time, pick when they were not dealt in, or vote for themselves.
- Get points with a copy of somebody else's sealed pick or vote, or with one from an earlier turn.
- Write points, or send something in another player's name while that player is here.

## What the other devices notice and say

The device that keeps the score writes the board. Each other device that is awake and was there compares the board
with what it saw itself, and shows its player a warning when

- the score does not follow from the log, or the log says something else about a turn it saw, has a turn it did not
  see and cannot have missed, or has one turn twice;
- a pick or a vote is changed, added or removed after choosing closed;
- a turn changes after it began (speaker, listeners, manners, commitment, random values), goes back from the opening to
  the picking, or is left before it is over; or an opened card is dealt again;
- a turn is not one the rules can deal from the board: another speaker than the next one, other manners than those left,
  somebody twice in the list, a card in the vote for somebody who did not score as a speaker in this heat;
- the opened card does not give the manner on the table, or it holds and the turn is said to have failed;
- its own player's random value or pick is not the one it sent, or was dealt with and left out while there was still time.

Most of these warnings name the person whose device keeps the score. A warning shows the cheat; it does not undo it, and
the points stay on the table. That person can be asked to tap "Watch instead", or the game can be shared again.

## What a modified scorekeeper can still do unnoticed

**Play with people you trust: the device that keeps the score has to be believed for the rest.** For example, it can

- say that its own pick, or a friend's, came first, which is worth one point a turn;
- choose the line, the manners on the board and who speaks when. Everybody sees them, but nobody can tell a choice from
  a draw;
- end the picking early, and so learn a manner while others are still thinking, or hold back what somebody sent until the
  time is over. That player then reads that they did not pick, or that the turn failed;
- hold the game up by starting the clock again and again, or break it off and begin another. As long as it keeps writing the
  board, no other device takes over;
- put in picks for somebody who has left, and so points for itself as the speaker;
- fall silent for several seconds and then add a turn in which only itself and somebody who has left take part, or count its
  own pick as right in a turn whose result it never shows. A device cannot tell a turn it missed from one that was made up,
  unless the turn names its own player;
- tell a device that has just joined, reloaded or woken up anything about the time before.

This list is not complete. A modified device can also make itself scorekeeper when the real one is away or gone; the others
show a line when the scorekeeper changes. Two modified devices that hand the scorekeeping to each other have more room than one.

## What stays possible for anyone

- **Saying it.** The speaker can tell a friend the manner out loud or another way before the others
  pick. Anyone can say their guess aloud. The game cannot hear that.
- **Speaking badly on purpose.** A speaker who mumbles loses their own points; one who mouths the
  manner's own words gives it away. The game relies on people wanting the laugh.
- **Two players together.** The speaker plus the last listener to add a random value can try values until
  the manner suits them. So can a speaker who also keeps score and leaves the honest listeners' values out;
  their devices warn them.
- **Friends voting for friends.** Two players can always vote for each other. Two points a heat is all it gives.
- **Refusing to open.** A speaker whose device does not open the commitment spoils their own turn:
  nobody scores it. A listener who does not open a pick just has no pick.
- **Ending the game.** Each player who was dealt in can end the game for everyone from the menu.
- **The device that shared the game** stores the rows and can drop or delay them: turns stall and end
  on their clocks, or score nothing. It cannot read a manner or a pick from them, or change one.
- **Pretending to be someone.** Before a player's first key is seen, or while their device is away,
  another device can claim their seat. Everyone sees a line and the real device complains when it is
  back; meanwhile that seat's picks could be faked.

## Limits

- **On a phone, a warning about cheating shows only when the game is open in full.** The small strip under the
  faces does not show it.
- The game cannot hear whether a microphone is on, or see whether a face is blurred. It asks, and that is all.
- A guest who reloads the page can take a minute or longer until they are back at the table. That is a limit of the meeting.
- The game ends for everyone when the person who shared it leaves the meeting or reloads the page. That is a limit of the meeting too.
- Everyone reloading at once loses the game: keys live in memory only.
- The game cannot put a speaker on the meeting's Stage or mute anyone: an app has no such control. It
  tells the speaker to come close to the camera and to step onto the Stage themselves.
- The lines and manners are English only. In other languages the first screen says so.
- With five players and four rounds one player speaks in every round and four speak in three.
