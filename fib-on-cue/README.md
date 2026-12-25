# Fib on Cue

A party game for a GifOS meeting. One player sits in the hot seat and answers an open question out loud.
A private card has told them to answer with the **truth** or with a **fib**. Everyone else votes which it
was, and the card is turned over at once. Three questions a seat, then the next player.

The table (who plays, who keeps score, checked rows, secrets) is [party-kit](../party-kit/README.md).

```
index.html     the first screen, a hot seat, the final score
style.css      a small theatre: plum dark, a spotlight, curtain edges, one cream cue card
content.js     the question pack: 205 open questions (English)
game.js        the rules. Pure: the card draw, reduce(), points, awards
secret.js      what each copy does with secrets (commit, add randomness, vote, open, remember, check, count)
app.js         screens only
i18n/*.json    en, de, es, ru, zh-Hans (the interface; the questions stay English)
icon.mjs       the icon animation, drawn in code
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: the card draw, whole games on a simulated table, leavers, restarts and cheats
```

## The rules in numbers

| | |
|---|---|
| players | 3 to 12; more watch |
| a hot seat | 3 questions; everyone sits once or twice (chosen on the first screen) |
| get ready | 20 s, or until the hot seat taps Ready |
| think | 4 s |
| answer | 15 s, or until the hot seat taps Done answering |
| vote | 6 s, or until every voter here has voted; the first tap is final. If another device takes over the score during a vote, at least 3 s more |
| look at the result | 7 s, or until the hot seat taps Next |
| points | voter 1 per right verdict; hot seat 1 per wrong verdict |
| swap | the hot seat may swap the question once per question; the card stays |

Each card is a coin of its own: three truths or three fibs in one seat can happen, and the cards already shown say
nothing about the next one.

## How the card stays secret and fair

1. **The deal.** When a seat opens, the hot seat's device makes three secrets and locks a commitment to
   each (a hash of a salt and a nonce) into the board. Only then does every other player add a random
   value that names the first commitment.
2. **The cards.** Each card follows from one secret and everyone's random values. Only the hot seat's
   device holds the secrets, so the device that keeps score and the device that shared the game cannot work a card
   out. A hot seat that does not keep score cannot steer them, because its commitments were locked before the random
   values existed. A player's device checks that its own value stands in the deal as it sent it.
3. **Votes** are commitments too. While the vote is open, a vote is only a hash on the board. It covers the question and
   the voter as well as the vote, so copying a neighbour's sealed vote gives nothing.
4. **The reveal.** The hot seat's device decides for itself when voting is over: the voters who are here have sent
   signed votes, or the time to answer (or a tap on Done) and the time to vote have gone by on its own clock. A
   board that merely says so does not make it show a card early. Then it opens the one commitment of this
   question and the voters open their votes. Opening one card says nothing about the cards still to come. The
   scorekeeper checks the openings before any point is given. A card that fails the check, or is not opened,
   means nobody scores and the seat ends.
5. **The other devices check again.** A copy that was there re-checks the commitment, recomputes the card, checks the
   opened votes and keeps its own count of the points.
6. **Memory.** A copy remembers, by seat and question and for the whole session, the commitments of the deal, the voters
   and the votes as they stood when voting closed, and the cards already shown, also when the seat, the game or the table
   gets another name in between. It also remembers how far the game had come.

No shared row ever holds a card, its number, a hash of it without a salt, or a value that yields it
before the reveal. `test.js` plays whole games and reads everything any device could read.

## Fair play: what holds, what is noticed, what is not

**What no player can do**, as long as they do not keep the score:

- read a card or a vote before it is opened;
- choose the cards of their own hot seat;
- change a vote or a card after it was locked, vote twice, or score with somebody else's sealed vote;
- give themselves points.

**What the other devices notice and say.** They warn their players when

- points on the board differ from their own count, also when the number of cards was raised with them;
- a vote, a voter, a commitment or a shown card changed after it was sealed, also under another name;
- their own random value was changed, or did not arrive in time; or a value stands there for somebody who is not here;
- a vote stands there in their own name that they did not give, or theirs did not arrive;
- the game went back to an earlier step, or a new game began before the old one ended.

A warning puts nothing right: the points on the board stay. A device that joined late, reloaded or was asleep starts from the board and
cannot vouch for what it missed; for 15 seconds after waking up it judges nothing. One whose network was gone accepts for
a minute that cards were shown without it, with no more points than those cards can give.

**What a modified scorekeeper can still do unnoticed.** For example:

- end a seat early, or say that a player was away;
- choose who sits next, and which question comes;
- change the numbers behind the awards on the final screen;
- right after taking over the score from another device, or for a card whose result it did not send to others, claim the
  points that one card can give, or leave a player's random value out of the deal;
- restart its device, and be taken as new. A line on the screens says that it restarted.

Play with people you trust: the device that keeps the score has to be believed for the rest.

## What else stays possible

- **Talking.** The hot seat can tell a friend the card out loud or another way, and a voter can say what
  they tapped. A wink is part of the game; a private message is not, and nothing here can see it.
- **Your own card.** A modified hot seat device knows all three of its cards from the deal on (the
  screen shows one at a time). It cannot change them.
- **Two players together.** The hot seat and the last player to add randomness can pick the cards
  together. So can a hot seat that also keeps score and leaves a player's value out, claiming they were
  away; that player's device says that its part did not arrive. One honest player whose value is counted makes the
  deal fair.
- **Refusing to open.** A hot seat that never opens its card spoils that question: nobody scores and
  the seat ends. A voter who never opens their vote simply has no vote.
- **Skipping to dodge.** The hot seat may swap a question it dislikes. The card does not change, so a
  swap cannot turn a fib into a truth.
- **The device that shared the game** stores the rows and can drop or delay them: seats stall or end.
  It cannot read a card or a vote before it is opened.
- **Pretending to be someone.** Before a player's first key is seen, or while their device is away,
  another device can claim their seat's key. Everyone sees a line, and the real device complains when it
  is back, but a vote could be faked meanwhile.
- **The answer itself.** Nobody can check that a "truth" was true. The card only says what the player
  was told to do.

## When people come and go

- **Late joiner:** watches the running hot seat ("You vote from the next hot seat"), is dealt in when
  the next seat opens, and gets a hot seat of their own.
- **A voter leaves mid-question:** nothing waits for them; their vote, if not yet opened, does not count.
- **The hot seat leaves, or is away for 15 s:** the seat ends at once and nobody scores the open
  question. Points already given stay.
- **The scorekeeper leaves:** the next player's device keeps score from the board, in the middle of a
  question. Votes already locked still count once.
- **A device restarts:** a voter loses the one vote that was locked and not yet opened. A hot seat's
  device loses its cards, so it gives the seat up: nobody scores the open question.
- **Down to two players:** the running seat finishes with one voter, then the game ends with the score
  so far and says why. Play again needs three. A player who is only away (a locked phone) still counts: the
  others play on, and the game ends only when that person's seat is given up.
- **In a meeting the game closes for everyone when the person who shared it leaves the meeting**, or reloads the
  page. If their device goes silent for about 20 seconds (a locked phone), the game can disappear from the other
  screens until it is back. The first screen asks the sharer to stay. Anyone, the sharer included, can stop playing
  with "Watch instead" and stay.

## Known gaps

- The game is about faces, and the meeting blurs them until it has a password and every person has the camera
  on with No blur (or a background effect). The first screen asks for that; the game cannot see whether it is so.
  Someone who would rather not be seen can turn the camera away and still answer and vote.
- A meeting can lose a person's seat for a few seconds. A voter keeps the buttons and the vote meanwhile. A hot seat ends at
  once, because the game cannot tell this from leaving.
- After a reload in a meeting it can take a minute until a person is back at the table.
- The Stage is the meeting's: a game cannot put a player on it or tell whether they are there. The hot
  seat is asked to step up; without a Stage the game plays the same.
- The questions are in English only; the other four languages say so on the first screen.
- The translations of the interface were not checked by native speakers.
- "Not asked twice in one evening" is kept per device in the file and passed to the table when a game
  starts. A guest's list may not outlive a reload, so after everyone reloads a question can come back.

- If a meeting falls apart into two groups that both play on, and then comes together again, a device can warn
  about points, or about a changed card, although nobody cheated.
- With a mouse, the meeting's own bar slides over the lowest part of the panel. The game keeps every button above
  that part and leaves room to scroll, so a long list of players never hides a button for good.

- On a phone a whole game can be played from the narrow strip above which the faces stay visible: the question, the card,
  Ready, Done, the votes and the result. Swapping a question and the list of scores need the full screen.
- Any player can end the game for everyone from the menu. It asks once before it does.

## Capabilities

`db` (the shared table, and a private `save` collection for the sound switch and the questions already
asked) and `multiplayer`. No camera, no microphone, no network, no wasm: faces and voices are the
meeting's own. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node fib-on-cue/test.js      # the rules
node fib-on-cue/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT. Written for GifOS meetings.
