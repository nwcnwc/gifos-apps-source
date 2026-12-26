# The Missing Word

A talking party game for a GifOS meeting. One player talks about a topic for 45 seconds without saying the missing
word. At 30 and at 15 seconds another word goes missing. Everyone else listens and presses **Caught!** when one slips out.

The table (who plays, who keeps score, checked rows) is [party-kit](../party-kit/README.md). The game is original; it
needs no server: the meeting is the room.

```
index.html     the first screen, a turn, the final score
style.css      a loud poster: yellow, fat black type, one word blacked out, one red button; phone first
topics.js      199 topics, each with its three missing words and the forms of them that count too (window.PARTY_CONTENT)
game.js        the rules. Pure: turns, calls, votes, points, reduce()
secret.js      what each copy does with votes (commit, open) and what it checks for its player
app.js         screens
i18n/*.json    en, de, es, ru, zh-Hans (the topics themselves are English)
icon.mjs       the icon animation: a line of talk is blacked out and crossed
cover.svg      the store picture, drawn by hand in SVG (screenshot.png is its render)
build.mjs      packs everything with party-kit into one App GIF
test.js        node tests: the topics, the points, whole games on a simulated table, leavers and cheats
```

## The rules

- 3 to 12 players. Three speak twice each, more speak once (the table can choose 1 or 2).
- A turn is one speaker, one topic and one missing word, seen by all. With 30 s left a second word goes missing, with
  15 s left a third; all three count from then on. In a player's second turn the third word is "and".
- The speaker taps **Start talking** (after 30 s the clock starts by itself) and talks for up to 45 s.
- Any listener may call the word, or "That's not talking!": silence, or nonsense that fills the time. The first call
  counts and the talking clock stops. "That's not talking!" can be called only when 3 s of talking time have passed since the start or the last call.
- The speaker agrees or contests (8 s; no answer counts as contesting). Contested: the others vote for 6 s, not the
  caller and not the speaker. A tie, or no vote, favours the speaker.
- Upheld: a strike, 2 points off the speaker's turn (3 if the speaker denied it), and 2 points for the caller. Voted
  down: the caller loses 1 point and their buttons are off for 10 s of talking time; after the second one in a turn,
  until the next speaker.
- Contested and nobody voted: no strike, and the caller keeps the button, because nobody found the call wrong. From the
  second such call by the same person in one turn their buttons rest for 10 s, so that nobody can stop the clock for ever.
- Three strikes or 45 s end the turn. The speaker gets 1 point for every full 5 s, 2 in the last 15 s, less 2 for every
  strike, 3 for a denied one: 12 at most, never less than 0.
- Level on points at the end: more catches come first, then fewer strikes. Still level: they share the place.
- Any player can end the game for everyone from the menu, after one more question. The last screen names who did it and
  says who was in front; a game that stopped early has no winner.
- A late joiner listens to the turn that is on and plays from the next one. A listener who leaves is not waited for,
  and a call they made still stands. If the speaker leaves, or is away for 15 s, the turn ends: no points for the
  talking, the catches stay. A page that reloads plays on from where the table is. If the scorekeeper leaves, the next seat
  carries on from the board in mid-turn. With two players left the turn is finished, then the game ends with the
  scores so far and says it needs three.
- A table does not deal a topic twice until all have been had; then they start again. Each device also keeps the topics
  it has had (for 18 hours) and tells the next table, which leaves those out as long as 40 others remain. With fewer than
  that the lists are set aside, because whoever reports nearly everything would otherwise choose the topic.

## What is secret

Only the votes, and only until everyone has voted. A vote leaves a device as a commitment: a hash of a salt, the call,
the voter and the answer. When all have voted or the time is up the voters open theirs, and the devices check each one
and the count. Because the voter's name is part of it, a copied commitment opens for nobody else.

When the vote closes, every device remembers the commitments before it opens its own, so that an exchange afterwards is
seen. Only players at the table vote, once each, and neither the caller nor the speaker.

## Fair play: what holds, what is noticed, what is not

One player's device keeps the score and writes the board. It cannot sign for anybody else: every device signs what its
player pressed (calls, admissions, sealed votes), and the others compare the board with that and with what they saw.

**What no player can do**, as long as they do not keep the score:

- read a vote before it is opened, change it after it was sealed, vote twice, or use a copy of somebody else's vote;
- vote on their own call or on their own turn;
- give themselves points, or call while their button is off or before the 3 seconds are over;
- press for another player who is connected;
- choose the topic.

**What the other devices notice and say:**

- a catch that stands without the word of its caller, or without the word of the speaker who admitted it or of a player who
  voted; a call that was voted down without the word of its caller and of a voter; a vote its voter did not sign. The word may arrive up to 8 seconds late. Only when a player's own device has just
  restarted, or its key is not known yet, is that player's missing word not held against anybody. The player who keeps
  the score gets no such excuse;
- a vote by somebody who may not vote, or a count that does not follow from the votes;
- a sealed vote that was exchanged, added or taken away after the vote closed;
- a finished turn that was added, changed, repeated or taken away; somebody who speaks more often than agreed; points
  that do not add up;
- a new game, or another table, that takes the place of a game before it has ended;
- only on the device of the player it happens to: a call, an admission or a vote in their name that they did not give, and
  their own vote missing from the count (it came too late, or it was left out; the device cannot tell which).

A warning puts nothing right: the board stays as it is, and the people decide what to do. It stays on the screen until
the game has ended and the next one starts. A device that slept, was reloaded, joined late or had no news for 15 seconds
takes what it missed as it is. If the meeting splits in two and comes together again, the players whose table is given up
can see a warning as well.

**What a modified scorekeeper can still do unnoticed.** For example:

- prefer one caller over another, lose or delay a call, an admission or the opening of a vote;
- write down another talking time, or end a turn or the game early, or say that a speaker was away;
- pick the topics and the order of the speakers;
- let a friend at the table confirm a catch that never was;
- use the moment in which another player's device has just restarted, or in which the scorekeeper changes: the new
  one may finish the last turn a second time;
- drop a sealed vote before the vote closes: only its voter is told.

Every device shows "Scores are now kept on X's device" when the scorekeeper changes, and the menu says who keeps score.
A modified device that follows the take-over steps can make itself scorekeeper.

**Play with people you trust: the device that keeps the score has to be believed for the rest.**

Some things need no scorekeeper, and some no change to the game at all:

- **Nobody listens but people.** The game cannot hear. If the speaker says the word and nobody presses, it was not said.
  A group can also vote against what everyone heard.
- **Sound that drops out.** A gap in the connection sounds like silence. That is why a call can be contested and a tie
  favours the speaker.
- **Drifting off the topic.** There is no button for it. The missing words follow the topic, so a speaker who talks about
  something else is safer, and the group has to laugh them back.
- **Reading ahead.** The words that go missing later are in the game's own files. A modified device can show them early.
- **Teaming up.** Two players can always call and vote for each other, or a speaker can admit slips that were none, to
  give a friend 2 points each. The calls and the way each was decided are shown to everyone. Voters can talk to each other.
- **A modified device** can press faster than a person, or call without having heard anything. A wrong call still costs
  it a point and its buttons.
- **Refusing to open a vote.** It counts as no vote. A modified device can wait for the other openings first and then
  decide to keep its own back.
- **Narrowing the topics.** Any player's modified device can claim to have had most of the topics tonight. It cannot
  choose one: 40 at least always remain. It can know in advance which 40.
- **A false alarm.** A modified device can press and then hide what it signed, so that the others warn about an honest
  scorekeeper. A warning is a reason to look and ask, not a proof.
- **The device that shared the game** stores the rows and can drop or delay them: calls come late or turns stall.
- **Pretending to be someone.** Before a player's first key is seen, or while their device is away, another device can
  claim their seat. Everyone sees a line, and the real device complains when it is back.

## Known gaps

- **On a phone, a warning about cheating shows only when the game is open in full.** The small strip under the
  faces does not show it.
- **In a meeting the game closes for everyone when the person who shared it leaves the meeting or reloads the page.**
  That is a limit of the meeting too. The first screen says so to the sharer. Anyone, the sharer included, can stop playing with "Watch instead" and stay;
  if that person kept score, the next player takes over at once.
- **A guest who reloads the page can take a minute or longer until they are back at the table.** That is a limit of the
  meeting. The game goes on meanwhile; a speaker who is away for 15 s loses the rest of the turn.
- A word counts from the moment it goes missing. Two devices can show that moment a few tenths of a second apart; when in
  doubt the vote decides.
- The topics and the missing words are English only. The other four languages say so on the first screen.
- The game does not ask the meeting to put the speaker on the Stage: the question and the picture window that come with
  it lie over the game on a phone. It says whose picture to look for.

## Capabilities

`db` (the shared table, and a private `save` collection for the sound switch and the topics had tonight), `multiplayer`.
No camera, no microphone, no
network. `minBuild` 5861 (`gifos.room`).

## Building and testing

```bash
node missing-word/test.js      # the rules
node missing-word/build.mjs    # checks, tests, and writes the App GIF into the site checkout
```

## Licence

MIT.
