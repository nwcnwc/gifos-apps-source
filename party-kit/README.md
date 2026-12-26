# party-kit

The shared layer for party games in a GifOS meeting. A game brings its rules and its screens; the kit
brings the table: who plays, who keeps score, checked rows, secrets, the clock, teams, turns, and a few
building blocks for the screen. It is packed into each game's App GIF by the build helper, so a game
loads nothing from outside.

```
nacl-fast.js  TweetNaCl 1.0.3 (public domain), verbatim: Ed25519, X25519 box, SHA-512
core.js       Party.util (hash, base64, random) and Party.secrets (sign, box, commit, private fair draw)
table.js      Party.Table: one copy's view of the table. Pure, runs under node.
play.js       Party.teams, Party.rounds, Party.scores: pure helpers on plain objects
room.js       Party.start(): joins a Table to gifos.room and gifos.db; Party.t(), window.__party
ui.js         Party.ui: toast, sheet, timer ring, player chips, mute button, the strip
fx.js         Party.sound (WebAudio, no files) and Party.confetti
party.css     looks for the above, themed by CSS variables
i18n/         the kit's own lines in en, de, es, ru, zh-Hans (merged into the game's catalogs)
build.mjs     buildGame(): checks a game folder and packs it with the kit into one GIF
node.js       loads the pure part under node and adds Party.sim(), a simulated table for tests
test.js       node tests that attack the kit
```

## The model, in six sentences

Players come only from `gifos.room`. Each player writes only their own rows. One copy, the
**scorekeeper**, is the only writer of the **board**; it turns everyone's **intents** into the next
board with the game's pure `reduce(board, event, ctx)`. The scorekeeper knows nothing the board does
not say, so when it leaves, the next copy carries on in the middle of a round. Every row is checked
before it is read: signed rows by signature, fast rows by a tag made for each reader. Secrets never
ride in a shared row: a secret for one person is boxed to their key, and a secret draw is made so that
only its holder can work it out and everybody can check it afterwards.

## A whole game

`game.js` (pure: no page, no gifos, no clock):

```js
(function (root) {
  var Party = root.Party;
  root.HiLo = {
    id: 'hi-lo',                                   // the app id; part of every signature
    init: function () { return { phase: 'lobby', scores: {}, n: 0 }; },
    // who holds a secret right now: if one of them is away for 15 s the kit sends { t: '@away', id }
    holders: function (b) { return []; },
    reduce: function (b, ev, ctx) {                // return the next board (you may change b: it is a copy)
      if (ev.t === 'start' && b.phase === 'lobby' && ctx.players.filter(function (p) { return p.here; }).length >= 2) {
        b.phase = 'play'; b.n = 0; b.clock = { id: 'round1', ms: 20000 };     // a clock: the kit sends '@time' when it runs out
      }
      if (ev.t === 'tap' && b.phase === 'play') { b.n += 1; Party.scores.add(b.scores, ev.from, 1); }
      if (ev.t === '@time') { b.phase = 'over'; delete b.clock; }
      if (ev.t === '@people') { /* someone came, left, went away or came back: skip what you waited for */ }
      return b;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

`app.js` (the screens):

```js
var party = Party.start({ game: HiLo, onChange: render });      // that is the whole set-up
function render() {
  var v = party.view();           // { ready, me, seated, players, watchers, scorekeeper, amScorekeeper, term, rev, board, msLeft, clockMs }
  if (!party.ok) return say(Party.t('party.needsNewer'));       // an older GifOS without gifos.room
  if (!v.board) return say(Party.t('party.setting'));
  // draw v.board; never keep game state anywhere else
}
button.onclick = function () { party.send({ t: 'tap' }); };      // an intent; reduce() gets { t: 'tap', from: <my id> } once
```

`index.html` loads `party-kit.css`, then `party-kit.js`, then the game's scripts. `manifest.json` needs
`minBuild` 5861 or higher, `room: { seats, min, turns: "free", moves: [] }`, and every shared collection
under `data` as `read-write` (`table` is the kit's main collection). `build.mjs`:

```js
import { buildGame } from '../party-kit/build.mjs';
await buildGame({ dir: import.meta.dirname, scripts: ['game.js', 'app.js'], icon: myIconFrames() });
```

`test.js` (node):

```js
const Party = require('../party-kit/node.js'); require('./game.js');
const sim = Party.sim(globalThis.HiLo, ['a', 'b', 'c']);        // three copies, one shared store, a clock you move
sim.run(3000);                                                   // ms; rows cross the store after sim.lag
sim.p('b').send({ t: 'start' }); sim.run(1000);
console.log(sim.board('c').phase);                               // 'play' on every copy
sim.leave('a'); sim.freeze('b'); sim.thaw('b'); sim.reload('c'); sim.join('d');
sim.raw('table', anyRow);                                        // a write by a modified client, unchecked
```

## The API

### Party.start(options) -> party

| option | |
|---|---|
| `game` | `{ id, init(ctx), reduce(board, event, ctx), holders(board) }` |
| `onChange(view)` | called when anything you draw from changed (at most once a frame) |
| `main` | the kit's collection: keys, intents, the board. Default `'table'` |
| `side` | more shared collections for the game's own rows, e.g. `['ink']` |
| `mine()` | this copy's own secrets, for `window.__party.state().mine` (tests) |
| `onLine(line)` | a kit line is about to be shown (`{ t: 'sk' | 'restart' | 'impostor' | 'foreign', id, name }`); return false to show it yourself |

| party | |
|---|---|
| `party.ok` | false on a GifOS without `gifos.room`: show `party.needsNewer` and stop |
| `party.view()` | `{ ready, me, name, seated, players: [{ id, name, here, me }], watchers, scorekeeper, amScorekeeper, term, rev, board, msLeft, clockMs }` |
| `party.send(event)` | an intent `{ t: 'kind', ... }`. Reaches `reduce` exactly once as `{ ..., from }`, whoever keeps score by then. Kinds that start with `@` are the kit's |
| `party.msLeft()` | the running clock on this device, in ms |
| `party.put(col, id, data, { fast })` | write one of MY rows. `id` is `party.rowId(kind, part)`, i.e. `'<kind>:<my id>[:<part>]'` |
| `party.get(col, id)` | a row's data, checked; `null` if missing, forged, replayed or from an unknown key |
| `party.list(col, prefix)` | every checked row whose id starts with `prefix`: `[{ id, from, data }]` |
| `party.del(col, id)` | delete one of my rows (a signed "nothing" stays in its place, so an older version cannot come back) |
| `party.seal(toId, object, pad)` / `party.open(fromId, sealed)` | a secret for one person (`null` if their key is not known yet). Give every secret of a kind the same `pad` |
| `party.recent(id)` | the intents in a player's row right now, folded in or not: for an answer one player wants to see before the board says it |
| `party.pending(id)` | only those not folded in yet |
| `party.hasKey(id)`, `party.keyEpoch(id)` | is this person's key known; how often it changed (see "A restarted device") |
| `party.trusted(id)`, `party.trust(id)` | after a key change `seal()` gives that person nothing. Call `trust()` (everyone) when a new game starts, or `trust(id)` after a confirm on screen |
| `party.watch()`, `party.sit()` | "Watch instead": give up my seat and keep seeing the game; sit down again. `Party.ui.seatButton(button, party)` is the ready-made button |
| `party.sharerLine()` | the line for the first screen: "Stay in the meeting: the game runs from your device." for the person who shared the game, '' for the others |

### reduce(board, event, ctx)

Only the scorekeeper's copy runs it. It must be pure: same input, same output, no clock, no page.
`ctx` is `{ players: [{ id, name, here }], here(id), seated(id), name(id), msLeft, rand(), scorekeeper }`.
`ctx.rand()` is the scorekeeper's own randomness: fine for a shuffle everyone may see, never for a secret.

Events the kit sends:

| event | when |
|---|---|
| `{ t: '@people' }` | the people changed: someone sat down, left, went away or came back. Also once after every take-over. Read `ctx.players` |
| `{ t: '@away', id }` | a holder (from `game.holders(board)`) has been away 15 s. Treat it like a leaver. Sent again while it stays true, so make the turn end |
| `{ t: '@time' }` | the board's clock ran out |

The clock: set `board.clock = { id, ms }`. A new `id` starts a new countdown; remove it to stop. The
board carries the ms left when it was written and every device counts from when it saw that, so no
device ever reads another device's time. If `reduce` leaves the same clock in place on `@time`, the kit
clears it.

### Party.teams, Party.rounds, Party.scores

```js
teams = Party.teams.assign(teams, ids, 2)          // everyone gets a team; newcomers join the smallest
teams = Party.teams.move(teams, id, 1, 2)          // a player moves themselves
Party.teams.balanced(teams, 2, ids)                // may the game start?
r = Party.teams.rebalance(teams, idsStillHere, 2)  // { teams, moved: [ids] } after leaves
next = Party.rounds.next(held, idsHere, lastHolder)           // held least, then next in seat order
next = Party.rounds.nextInTeams(held, idsHere, teams, 2, lastTeam, lastHolder)
Party.rounds.catchUp(held, ids, lateId)            // a late joiner starts level with the least
Party.scores.add(scores, id, pts)
Party.scores.rank(scores, idsInSeatOrder)          // [{ id, pts, rank }], ties share a rank
Party.scores.teams(scores, teams, 2)               // [{ team, members, pts, rank }], pts = average per player
```

### Party.secrets (pure)

```js
// PRIVATE FAIR DRAW ("the word"). Never a shared seed: with one, any client works out the card.
var c = Party.secrets.commit();                    // holder: { c, salt, nonce }; publish c, keep salt and nonce
// ... the commitment is on the board BEFORE the others publish their random contributions ...
var pub = Party.secrets.publicValue({ idB: rB, idC: rC });        // everyone can compute this
var cards = Party.secrets.draw(c.nonce, pub, deckSize, 3, used);  // only the holder can: it needs the nonce
// at the reveal the holder publishes salt and nonce; every copy runs:
Party.secrets.checkCommit(c.c, salt, nonce) && Party.secrets.draw(nonce, pub, deckSize, 3, used)

// SIMULTANEOUS ANSWERS: commit first, reveal when all committed or time is up
var a = Party.secrets.commitValue(answer);         // publish a.c, keep a.salt
Party.secrets.checkValue(a.c, salt, answer)
```

Order matters in the fair draw: lock the holder's commitment in the board first, then let the others
contribute values that name that commitment, then let the holder draw. Otherwise the holder could
commit again and again until the cards suit them. A holder who also keeps score, or who has a friend
at the table, is discussed under "What stays possible".

### Party.ui, Party.sound, Party.confetti, Party.t

```js
Party.ui.toast('Ada joined', 'good' | 'bad' | '')
Party.ui.sheet({ title, body: element, actions: [{ label, primary, onTap }] })   // returns { el, body, close }
var ring = Party.ui.ring(element); ring.set(msLeft, msTotal)                     // call a few times a second
Party.ui.chips(element, [{ id, name, me, here, pts, mark: 'good' | 'holder', team }])
Party.ui.muteButton(button, function (muted) { /* save the choice in gifos.db */ })
Party.ui.top('vote' + turn.key, [scroller])                                    // on every render: a new step begins at its top
Party.ui.strip({ who, todo, msLeft, msTotal, choice: [{ label, onTap }, { label, onTap }], open: false /* no line about full screen */ })
Party.sound.play('tap' | 'pop' | 'good' | 'bad' | 'close' | 'tick' | 'start' | 'reveal' | 'win')
Party.confetti({ colors, count })                  // nothing when the person asked for reduced motion
Party.t('key', { name: 'Ada' })                    // the game's catalogs (the kit's lines are merged in)
Party.applyI18n(document)                          // fills [data-i18n], [data-i18n-placeholder], [data-i18n-label]
```

Theme with CSS variables on `:root`: `--pk-ink`, `--pk-paper`, `--pk-line`, `--pk-accent`,
`--pk-on-accent`, `--pk-good`, `--pk-bad`, `--pk-radius`, `--pk-shadow`. The kit gives behaviour, not a
look: a game draws its own screens.

**A press survives a redraw.** A game redraws whenever anyone does anything. If a redraw rebuilds a button
while a player is pressing it, a browser makes no click with a mouse, and with a finger it may click whatever
stands there now. The kit looks after both, with no call to make: the same button in its place (tag, id,
`data-` attributes, label and words all equal, and enabled) gets one click, any other button gets none. So
give each choice its own id or `data-` value, and do not change a button's words while it can be pressed.

**The strip.** In a meeting on a phone a shared app first shows as a strip about 137 px high (390x137),
until the person taps Full screen. Nothing can be played in that. Call `Party.ui.strip(...)` on every
render and the kit covers the strip with one summary: whose turn, the time left, the one thing this
player must do, and "Open full screen to play". The game stays underneath untouched, so typed text, a
drawing and the clock survive the change. One two-button choice may be offered in the strip.

### The build helper

`buildGame({ dir, scripts, icon, side, main, extra, check, out })` refuses to pack a game that would
not run or would break a rule: a module script, a remote file, `fetch`/`WebSocket`/`eval`/`localStorage`,
a missing language, a catalog key that is used but missing, a `game.js` that touches the page, the
platform or the clock, a manifest without the room block or with a shared collection that is not
`read-write`, a missing `help.md` or `test.js`, an Invite button. It runs `test.js`, then writes
`<site>/apps/<appId>/<appId>.gif`. Catalog keys that start with `party.` are the kit's.

## The rules the kit enforces

**Scorekeeper (fixed rule).** The scorekeeper stays while the room shows them here. When the room lets
them go, or a copy has seen them away for 8 s on its own clock, the next one is the first person here
in seat order who holds the current board. A take-over raises the board's `term`. A board with a lower
term, or an older `rev` in the same term, is ignored. More precisely:

- *Judged by its work.* A page can be shown "here" and still be stopped (a phone in a pocket). If a
  copy's own intent has waited, or the clock has been over, for 8 s and no new board came, that copy
  passes the scorekeeper over.
- *A copy that was asleep* (no tick for 3 s) reads the table for a moment before it acts, and takes a
  live board even over its own.
- *A scorekeeper that never slept* does not hand the table to whoever writes a higher term. It stands
  down only if another player here already follows the new term, or if nobody has followed its own
  board for 8 s. If players do follow it, it answers with a higher term and they settle at once.
- *Two copies that take over at once* write the same term: the earlier seat wins, for the first 8 s of
  a term only, and never the previous scorekeeper.
- *Two copies that see different people here* do not pass the board back and forth: after taking a
  scorekeeper's board a copy waits 8 s before it may take over from them, and a copy that lost such a
  contest does not challenge the same scorekeeper again for five minutes on "away" alone.
- *A new scorekeeper's own key row must carry the term it signed.* A board dropped in by a copy that
  does not follow the steps is not taken, and the real one is put back.
- *A copy that nobody has heard sets up nothing.* All waiting counts from the moment it has a seat and the
  store shows its key row, however long that takes. After that it still waits 8 s for the board it finds, and
  up to 30 s while somebody seated has not answered it yet.
- *Every table has a name*, given when it is set up and kept through every take-over. A board with another name
  knows nothing of the running game, so a copy that plays, is awake and has a seat does not follow it. Of two
  tables the older one stays (the one that began at the lower term); the others come over to it. A copy that
  slept, or that has no seat, follows what the others play by now.
- *A new table starts above every term any row has named*, so it is never mistaken for an older one.
  A copy that finds a board it cannot check waits for it: for 8 s if somebody else wrote it, and, if
  its own earlier copy wrote it (the device restarted), for as long as a seated player whose key it
  does not have yet may hold it.

**Intents.** `in:<id>` holds a player's recent intents with a counter. The counters already folded in
are on the board, so a successor neither loses nor repeats one. An applied intent stays in the row for
10 s for exactly that case. Only seated players' intents reach `reduce`.

**Identity.** Each copy makes an Ed25519 signing key and an X25519 box key when it starts and keeps
them in memory only. It announces them in a self-signed `key:<id>` row that echoes the session value of
every other copy in the room and lists the keys it has pinned. A key is pinned for a person only when
its row echoes *this* copy's session value: whoever holds that key is here now. So rows left in a
saved file by an earlier sitting are never taken for a person. A first key is held for 1.2 s. It is
pinned if no copy already at the table vouches for a different key under that name, or if more vouch
for it than for any other. Otherwise neither is pinned and the player is told ("Two devices claim to
be Bob"): a newcomer cannot be talked into a wrong key by one modified client while honest players
outnumber it.

**Signed rows.** The signature covers the app id, the collection, the row id, the author, a counter
and the exact data text. A row is ignored when it is unsigned, signed by another key, moved under
another id, or older than one *this reader* has already seen from that key. (A reader that never saw
the newer version cannot know an older one is old: see "What stays possible".) The author sees its own
row replaced and puts it back at once, then about once a second. A check that failed is remembered by
signature and not made again.

**Fast rows** (`{ fast: true }`). Signing and checking cost time (see "Cost"), too much for a row that
changes several times a second (live ink). A fast row carries one short tag per reader, made from the
two box keys, so each reader can check it and nobody else can make it. When a new person's key is
pinned the kit tags the author's fast rows again, so a late joiner can read them. Because the tags are
per reader, a modified author can show different readers different content: use fast rows for what is
only displayed, never for what is scored.

**A restarted device.** A reload makes a new key. The others wait 3 s: if the old key speaks up, the
new one is refused and everyone is told ("Another device claimed to be Bob"); if not, it is taken with
a line to all ("Bob's device restarted"), `keyEpoch(id)` goes up, and from then on `seal()` gives that
person **nothing** until the game calls `trust()`: at the start of the next game, or after a confirm
on screen. A copy that sees another key under its *own* id says so loudly and announces again.

**A seat.** Opening the game is asking to play. While a person wants to play and the room shows them as a
watcher, the kit asks for a seat again: one request at a time, 3 s apart. So a player whose page was
reloaded is back at the table even when the room lets the earlier connection go, and the seat with it, a
moment later. With every seat taken the room keeps a line, the person reads "The table is full", and the
first free seat is theirs. "Watch instead" ends the wanting until the person sits down again (a reload
forgets that choice). So does a host who turns the person down.

**Leavers, watchers and late joiners.** The kit tells `reduce` with `@people`; the game skips whatever
it was waiting for from a leaver in that same pass. "Watch instead" gives up a seat without leaving:
for the game that is a leaver who can come back. A late joiner gets the whole board at once and plays
from the next round (`party.nextRound` is the line for it). Until the room has given a newcomer a seat
(`view().seating`, 10 s at most), `Party.t('party.youWatch')` also reads "You play from the next round.":
"You are watching. Sit down again to play." is only for people who chose to watch or found no seat.

**The clock** is one that never goes back (`performance.now`), and a clock that is set back anyway is
carried over.

## Cost

Signing and checking are pure JavaScript (TweetNaCl); the browser's own Ed25519 needs a secure context
and is not used. Measured inside a game's frame in desktop Chromium, one 3 KB row: about **5 ms to sign
and 11 ms to check**; with the processor slowed four times (a modest phone): about **19 ms to sign and
36 ms to check**. Under node on a busy machine: 12 ms and 26 ms. So:

- the kit checks each row once, and remembers a failed check by its signature;
- sign only what changes rarely (keys, intents, the board, finished work) and stream with fast rows;
- intents sent in one go leave as one signed row;
- keep the board small and change it as seldom as the game allows: every change is one signature on
  the scorekeeper's device and one check on every other device. Ten board changes a second would take
  a third of a slow phone's processor.

## What stays possible

Write this section into each game's README, in the game's own terms. What the kit cannot stop:

- **Talking.** Telling a friend the answer out loud or over another channel.
- **Your own secret.** A modified client can read the secrets meant for it early, and its own draw.
- **Two players together.** In the fair draw, the holder plus the last contributor (or a holder who is
  also the scorekeeper and claims a contributor was away) can steer the cards. One honest contributor
  whose value is counted is enough to make the draw fair.
- **A modified scorekeeper** writes the board, so it can write wrong scores. Every copy shows a line
  when the scorekeeper changes, and a game should let each copy re-check what it can (a reveal, its own
  points) and say so when the board disagrees. A modified client can still make itself scorekeeper when
  the real one is away or gone, or in the first seconds of a term from an earlier seat.
- **In a meeting, the game closes for everyone when the person who shared it leaves the meeting.** No
  game can prevent that. Show `party.sharerLine()` on the first screen and offer "Watch instead".
- **The device that shared the app** holds the master copy of the rows and can drop, delay or replace
  any of them. The game stalls or skips turns. It can also keep a player's key rows away from the
  others and announce a key of its own under that player's name: the others then see "Bob's device
  restarted", and the kit seals nothing for that name until the game trusts it again (the next game),
  so **later** secrets for that player would go to the sharer's device. Earlier ones stay closed. The
  real player's device says "Another device is trying to use your seat".
- **Any client can hold back another player's row** by writing that player's own older, validly signed
  row over the new one again and again. Readers that saw the new one ignore the old; the author puts
  the new one back at once; but the scorekeeper may never get to see it, so that player's intents can
  be delayed for as long as the attacker keeps at it. Nothing false is accepted.
- **An older version of a row** can be shown to a reader that never saw the newer one, until the
  author puts the newer one back (about a second).
- **Fast rows can differ per reader** (see above): a modified author can show two players two pictures.
- **Everyone reloading at once** loses the game: keys live in memory only, so no copy is left that can
  check the board, and a new table is set up. One copy that stays is enough to keep it.
- **A modified client can claim an older table** when the running one was set up after an earlier table was
  left behind (everyone reloaded, or a saved file). It becomes scorekeeper that way; everybody sees the line
  "Scores are now kept on X's device". The first table of a meeting cannot be claimed like this.
- **Impersonation before a first key is pinned** when modified clients are as many as the honest
  witnesses, or of a person whose device is away. The person's own copy complains when it is back.
- **Refusing to reveal.** A holder who never opens the commitment: the turn must score nothing.

## Lessons for the next game

- Put the rules in `reduce` and nothing else. The first version of every bug here was state kept in a
  screen. If the scorekeeper's copy vanished right now, could another copy finish the round from the
  board alone? If not, something is missing from the board.
- Secret-keeping steps (commit, contribute, judge, reveal) belong in a small file without page code,
  driven by `party.view()`. Then `Party.sim` can play whole games in `test.js`, with leavers and cheats.
- The store hands every reader a whole collection whenever one row in it changes. Keep rows small, keep
  what changes often (`ink`) apart from what changes rarely (`art`, `deck`), and never put pictures on
  the board.
- A copy that keeps score sees its own intents folded at once; the others see each step a batch later.
  A test that waits for a short phase "on some copy" can miss it. Wait on the board's lasting facts.
- Signing is slow (see "Cost"). Sign what must be checkable by everyone later (board, intents,
  finished work); use fast rows for anything streamed and only displayed.
- A watcher's intents never reach `reduce`, and a player can turn into a watcher in the middle of a
  round. Check `ctx.seated(ev.from)` wherever a person who is merely in the room must not act.
- A hit, a vote or an answer that one device reports about another player should be confirmable by
  that player's own copy. Let the copy object ("I sent no such guess") and make the turn score nothing.
- A row signed by a person who has since left can only be checked by copies that knew their key.
  Whoever still holds something the table needs (a word list) should put it on the table again.
- An answer to a secret (a guess) goes boxed to the holder; the holder publishes the verdict. A right
  guess in the clear would hand the word to every listening device.
- Give every phase a clock and an `@people` rule, including the phases that "cannot" stall: the deal,
  the pick, the reveal. A holder who restarts has lost the secret: let that copy give the turn up.
- Late joiners need every key before they can check anything. Expect about a second of "Setting the
  table" and design the first screen for it.
- Plan the 390x137 strip and the 466x575 desktop panel from the start, not after.

## Tests

`node party-kit/test.js`: forged rows (unsigned, a stranger's key, another player's key, moved under
another id, a forged board), replays (intents, board, side rows), a swapped key, a real restart, rows
from a saved file, bad reveals, the fairness of the draw, boxes, the scorekeeper leaving in every
phase with an intent in flight, an away scorekeeper coming back, two scorekeepers in one term, a board
dropped in by a non-scorekeeper, an away holder, a late joiner's clock, fast rows, teams, rotation and
scores.

It also keeps one test for every fault an outside review of the kit showed: a stopped scorekeeper still
shown here, a clock set back, a sleeper with an old board, a reload beside a sleeping player, copies that
disagree about who is here, watcher intents, failed checks, a newcomer shown a wrong key, key rows from
outside the room, a claimed board that never comes, a deleted row written back, and secrets after a key
change.
