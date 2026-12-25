# Noise Department

A sound-effects party game for a GifOS meeting. Everyone records one silly noise for a secret order ("A dragon
sneezing"); then the noises are played one by one, the others guess which of four orders each was meant to be, and everyone hears
it once more at the same moment before the answer is stamped.

The table (who plays, who keeps score, checked rows, the private draw) is [party-kit](../party-kit/README.md). The
game is original; it needs no server: the meeting is the room.

```
index.html     the first screen, recording, a noise, the vote, the final score
style.css      an old office that files noises: manila forms, a rubber stamp, brown recording tape; phone first
briefs.js      171 orders in 22 families (window.PARTY_CONTENT)
game.js        the rules. Pure: the draw, the points, reduce()
sound.js       what a clip is: cut, made louder, packed (IMA ADPCM), played with WebAudio
secret.js      what each copy does with secrets (commit, add randomness, hand in, guess, open, check, object)
together.js    the shared replay: measures how far each device's clock is from the scorekeeper's, and says when to start
pictures.js    one small ink drawing for each family of orders
app.js         screens only
i18n/*.json    en, de, es, ru, zh-Hans (the orders themselves are English)
icon.mjs       the icon animation: a brass horn blaring
cover.svg      the store picture, drawn by hand in SVG (screenshot.png is its render)
build.mjs      packs everything with party-kit into one App GIF
test-page.js   node test of the Record button, on a pretended page
test.js        node tests: the orders, the sound, the points, whole games on a simulated table, leavers and cheats
```

## The rules

- 3 to 12 players, best with four or more. One noise each.
- **Recording, 90 s.** Everyone gets a different order from a different family. Record, listen, record again, hand in.
  A take that was not handed in is handed in 3.5 s before the end, unless the player chose to hand nothing in. The game goes on as soon as everyone here has handed in
  or said "Just guess". A player without a microphone guesses and votes like everyone else.
- **One turn per noise, 30 s.** Nothing plays by itself: each player taps to play it on their own device, after being told
  to mute. The four orders can be tapped once the noise was played (or when it has not arrived after 8 s). The first tap
  is final. The maker sees who is listening and who has guessed.
- **All together.** When all have guessed, every device counts 3, 2, 1 and plays the noise at the same moment, everyone still
  muted. Then the answer is stamped, with every guess: right 2 points, the maker 1 for each right guess. Only now does the game
  say "Unmute". For up to 20 s the maker shows on camera how it was done, and may play the noise for everyone once more.
- **The vote.** The noises of everyone still here can be played again, and each player votes for the funniest, not their
  own: 3 points, to each in a tie. It is skipped with fewer than two noises or fewer than three players.
- A late joiner guesses and votes from the next noise. A guesser who leaves is not waited for. If the maker leaves, is
  away for 15 s, or their device restarts in their turn, the turn ends and nobody scores; a noise of someone who
  has already left is not played. If the scorekeeper leaves, the next seat carries on from the board in the middle of a
  turn. A device that restarts while recording has lost its order
  and is dealt another from the same family, once a game; so is a player whose part of the deal came too late. Two players finish the noises that
  are left; one player alone ends the game.
- An order that was on anybody's screen is not used twice in one evening: each device keeps what it has seen for 18 hours
  and tells the next table. When too few are left they start again.

## The sound

A device joins the shared replay by itself only when its player has already played this noise, or made it: a browser allows no
sound before the first tap, and nobody should be surprised by one. Any other device shows the moving bars and a "Tap to hear"
button; tapped late, it plays the noise from the start, and the answer waits for it on that device.

The devices agree on the moment like this: while everyone records, and again while everyone listens, each sends a few tiny rows
to the scorekeeper and gets them back with the scorekeeper's time on them. No row arrives before it was sent, which
limits how far apart the two clocks can be from both sides; the middle counts. The scorekeeper names the start in its own time. A device without a measurement, or one that is given a time
that does not fit the board, counts from the moment the board reached it. Loudspeakers and headphones add their own delay, which
no page can measure (Bluetooth: often 0.1 to 0.3 s).

GifOS records (`gifos.recordAudio`, up to 4 s, behind its own indicator) and gives the game the finished file. Browsers
record in different formats, and not every browser plays every one. So the maker's device decodes it, cuts the silence off, keeps
3 s at most, makes it louder, and packs it as 16 kHz mono with 4 bits a sample: 32 KB of text at most. Every browser can
play that. Each player has one row in the collection `clip`, replaced in the next game.

## How the orders stay secret

1. **The deal.** Each player is given one family, openly. Their device locks a commitment (a hash of a salt and a nonce
   only it knows) into the board. When all are locked, every device adds a random value that names all of them. Every device
   checks that the list a player is dealt from is complete, and that its own random value stands there unchanged.
2. **The order.** A player's order, the three others shown beside it and their places follow from that player's nonce and
   the random values of the others that stand on the board. Only their device can work it out. A player who does not keep the
   score cannot choose it; for the one who does, see "Fair play" below.
3. **The noise.** The board holds the hash of each clip from the moment it is handed in. A clip that does not match is not
   played.
   (An order that got lost while recording is dealt again in the same way: a new commitment first, then fresh random values
   from the others. Each device gives a player one such value a game, so nobody is dealt a third order.)
4. **The turn.** The maker's device puts out the four orders, not which one it is. Each guess leaves its device as a
   commitment to four things: this deal, this turn, this player, this choice. So a commitment copied from a neighbour cannot be
   opened under another name, and scores nothing. When the guesses are in, the maker opens the draw and the guessers open their guesses.
   The maker's device opens only for its own turn, in its place in the game, with the four orders exactly as it put them out,
   and when everyone it sees here has guessed or the time was up (if the two devices do not agree on who is here, after two seconds).
5. **The check.** The other devices check the opened draw and guesses again, add the scores up again from the finished turns, and
   warn their players when the board says something else. A device that sees a guess under its name that it did not make objects:
   that guess is struck. The vote is committed and opened in the same way as a guess.
6. **What I sent.** A device whose random value, noise, guess or vote is not on the board when that step closes tells its
   player so. It cannot tell a slow connection from a scorekeeper that left it out, and says just that.
7. **Memory.** A device keeps what it saw locked (the deal, the clips, the guesses, the votes) and its own list of the turns: who
   had one, the four orders shown, how each ended. It warns when any of that is exchanged, added, erased or goes back, also when the
   game or the table gets another name in between. Each finished turn carries the maker's opened draw, so a turn cannot be
   made up for a player who has not opened theirs.

`test.js` checks that no row any device could read held a nonce or a salt before the reveal.

## Fair play: what holds, what is noticed, what is not

**What no player can do**, as long as they do not keep the score:

- read another player's order, guess or vote on the table before it is opened;
- choose their own order freely (once a game a modified device can claim that it restarted, and swap its order for another of the same
  family);
- change a guess, a vote or a noise after it was locked, guess or vote twice, or score with somebody else's locked guess;
- vote for their own noise, or give themselves points.

**What the other devices notice and say.** They warn their players when

- points on the board differ from their own count;
- a locked guess, vote, noise or part of the deal was exchanged, added or taken away afterwards;
- a finished turn was made up, erased or changed, the four orders changed place, or a turn went back a step;
- something this device sent itself is missing: its random value, its noise, its guess or its vote. Only that player is told. Once can be a slow
  connection. If it happens again on a good one, talk about it.

A warning puts nothing right: the points on the board stay. A device that joined late, reloaded or slept starts from the board and cannot
vouch for what it missed.

**What a modified scorekeeper can still do unnoticed**, or so that it looks like chance. For example:

- leave out random values and so choose among a few orders for itself. The players whose values are missing are told that they do not count, nobody
  else is. For its one new order after a restart it can choose which values count, and nobody is told;
- make up the random value of a player who has just left, or throw the deal away and start a new game until it likes its order. The others see only
  that a new game began;
- choose which family each player gets, call a turn off as if the maker had been away, or skip a noise;
- guess in the name of somebody who has left, which gives the maker a point;
- call the next maker's turn early and hold it for two seconds: that maker's device then opens its order. Going back afterwards is
  reported, but by then the order is known;
- right after taking over the score, play the last turn again or add a guess, because an honest device may have to start from a
  board that is a moment old;
- show different players different boards, if it also shared the game. The devices do not compare them; people who read
  their scores aloud would.

Play with people you trust: the device that keeps the score has to be believed for the rest.

## What else stays possible

- **Telling a friend.** Saying your order aloud, by message, or speaking it into the recording. The game cannot tell a
  noise from a word; the maker's friends would score, and everybody would hear it.
- **Your own secret.** A modified device can read its own four orders while recording and so make a noise that rules out
  the other three. An honest screen shows only the one.
- **Starting the shared replay early or late.** A modified scorekeeper can name a wrong moment, by 2 s at most; and the answer is
  on the table while the noise plays, so a modified device can show it to its own player some seconds early. All guesses are locked by then.
- **Hearing early.** Clips are on the table from the moment they are handed in, so a modified device can play them before
  their turn. Everyone knows which family each player was given if they look for it. The four orders come with the turn, but
  when a family has only four left that nobody has seen tonight, those four are known before (not which one it is). A modified device can
  bring that about by saying it has seen orders that it has not.
- **Not listening.** A modified device can guess without playing the noise.
- **Two players together.** The maker and the last player to add randomness can steer the maker's order.
- **Refusing to reveal.** The maker's device can keep the answer back: nobody scores that noise. A guesser who does not
  open a guess gets nothing for it and costs the maker a point.
- **Objecting without cause.** A modified device can strike its own true guess, and with it the maker's one point.
- **The device that shared the game** stores the rows and can drop or delay them, clips too. A clip that does not arrive is
  announced on the screen, and the player may guess without it.
- **Keeping a clip.** Anyone who can hear a clip can record it. If the person who shared the game saves it to a file, the
  clips on the table are in that file.
- **Pretending to be someone** before their first key is seen, or while their device is away. Everyone sees a line, and the
  real device complains when it is back.

## Known gaps

- **Faces are blurred in a meeting until it has a password and everyone has the camera on with No blur** (or a background effect).
  The first screen, the late joiner's screen and the answer say so. The game cannot see whether faces are clear. Someone who does
  not want to be seen can tell how the noise was made.
- **A maker whose page reloads after the recording time loses their noise.** Its secret lives only in that page: in a meeting
  nothing a guest's page keeps survives a reload, and giving the secret to another device would give the answer away. While
  everyone still records, the player is dealt a new order.
- **A guest who reloads the page can take a minute or longer until they are back in the game.** That is a limit of the meeting; the
  others play on meanwhile.
- A guess or a vote tapped in the last moment can arrive too late. The player is told that it does not count.
- On a busy device the countdown can leave out a number: it shows the time that is left, so that the noise still starts together.
- **In a meeting the game closes for everyone when the person who shared it leaves or reloads the page.** The first
  screen says so. "Watch instead" lets that person stop playing and stay.
- A recording request that is never answered (a permission question left open) frees the Record button after 20 s, and at the
  latest when the recording time ends. If GifOS still waits for the first answer, a second try is refused and the game says so.
- The game cannot mute a microphone or see that one is muted. It asks, before recording and before every noise. Echo
  cancelling and noise removal in the browser may also change what is recorded.
- The orders are English only; the other four languages say so on the first screen.

## Capabilities

`db` (the shared table and clips, and a private `save` collection), `multiplayer`, and `microphone` (only through GifOS's own
recording box). No camera, no network. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node noise-department/test.js      # the rules
node noise-department/test-page.js # the Record button when nobody answers the request
node noise-department/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT.
