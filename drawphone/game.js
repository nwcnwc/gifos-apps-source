// Drawphone rules. Pure: no page, no platform, no clock. The scorekeeper's copy runs reduce(); every copy
// uses the same helpers to judge, to check a reveal and to draw the words, so they all agree.
//
//   Draw & guess  one draws, the rest race to guess. The word is a PRIVATE FAIR DRAW (party-kit): the drawer
//                 commits first, the others add randomness, and only the drawer can work out the three words
//                 on offer. Guesses travel boxed to the drawer, who judges them. At the end of the turn the
//                 drawer opens the commitment and every copy checks the word, its shape and its hints.
//   Telephone     word -> drawing -> guess -> drawing ... (chain rules after Drawphone by Tanner Krewson, MIT).
(function (root) {
  'use strict';
  var DP = root.DP || (root.DP = {});
  var Party = root.Party, S = Party.secrets, U = Party.util;
  var GG = DP.GG = {};
  DP.MIN = 2;
  DP.MAX_TURNS = 6;

  GG.MIN = 2; GG.MAX = 12;
  GG.TIMES = [20000, 45000, 60000, 80000];
  GG.DEAL_MS = 6000; GG.PICK_MS = 15000; GG.REVEAL_WAIT_MS = 9000; GG.SHOW_MS = 8000; GG.VOID_MS = 4000;
  GG.SLIDES_MS = 40000; GG.SLIDE_MIN = 3500; GG.SLIDE_MAX = 6000; GG.SLIDES = 10;
  GG.TEAM_NAMES = 2;
  GG.LAST_MS = 15000;       // only one player is left who does not have it: the clock goes down to this
  GG.GRACE_MS = 6000;       // a seat that is lost may come back: nobody is given up before this
  GG.PICTURES = ['\uD83E\uDD29', '\uD83E\uDD2F', '\uD83E\uDD14', '\uD83D\uDE1C'];      // reactions: none of them pictures a word of the pack
  GG.PACE = [3, 3000];      // guesses judged for one player: three at once, then one more every 3 s

  // ---------------------------------------------------------------- the judge ----
  var SMALL = {};
  ('a an the of in on at to and with for your my his her its ' +
   'der die das den dem des ein eine einen einem einer und im am auf mit von zu zum zur ' +
   'el la los las un una unos unas de del y en con al su ' +
   'и в на с из у к по за от').split(' ').forEach(function (w) { SMALL[w] = 1; });
  // Lower case, accents off (é -> e, ñ -> n, ё -> е, й -> и), ß -> ss.
  GG.fold = function (s) {
    s = String(s == null ? '' : s).toLowerCase();
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
    return s.replace(/ß/g, 'ss');
  };
  // The content words of a phrase: split at spaces, hyphens and punctuation; articles and small words dropped.
  GG.words = function (s) {
    var all = GG.fold(s).split(/[\s\-_\/.,!?;:'"()\[\]{}\u3000\u3001\u3002\uff01\uff1f\uff0c]+/).filter(Boolean);
    var content = all.filter(function (w) { return !SMALL[w]; });
    return content.length ? content : all;
  };
  GG.key = function (s) { return GG.words(s).join(''); };
  function latin(w) { return /^[a-z]+$/.test(w); }
  // English plural: cat/cats, box/boxes, cherry/cherries, and back.
  function plural(a, b) {
    if (!latin(a) || !latin(b)) return false;
    if (a.length > b.length) { var t = a; a = b; b = t; }
    return b === a + 's' || b === a + 'es' || (a.slice(-1) === 'y' && b === a.slice(0, -1) + 'ies');
  }
  // Typing slips: how many single edits (a letter added, dropped, changed, or two swapped) apart.
  GG.slips = function (a, b) {
    var n = a.length, m = b.length, i, j, d = [], cost;
    if (Math.abs(n - m) > 2) return 3;
    for (i = 0; i <= n; i++) { d[i] = [i]; }
    for (j = 1; j <= m; j++) d[0][j] = j;
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
      cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[n][m];
  }
  function near(a, b) {
    var len = Math.max(a.length, b.length);
    if (/[^\u0000-\u024f\u0400-\u04ff]/.test(a + b)) return false;      // no "nearly" for Chinese: one sign off is another word
    return len >= 4 && Math.abs(a.length - b.length) <= 2 && GG.slips(a, b) <= (len >= 8 ? 2 : 1);
  }
  // Words around an answer: "It is a rocket!", "I think it's ...". They never count for or against a guess.
  var FILLER = {};
  ('i it its s m is this that thats im think thinks guess maybe looks look like could be must probably definitely my your some kind ' +
   'ich glaube denke es ist das sieht aus wie vielleicht meine rate ' +
   'es creo que yo pienso parece esto eso quiza tal vez sera ' +
   'это я думаю кажется наверное может быть похоже как ' +
   '是 这是 我觉得 我猜 好像').split(' ').forEach(function (w) { FILLER[GG.fold(w)] = 1; });
  // One word beside a right answer is fine when it only describes: a colour, a size, a number, who is in the picture ("red
  // rocket", "two cats", "man sleeping"). Any other word makes it another thing ("soap opera"), a second answer ("cat dog")
  // or a no ("no handshake").
  var DESCRIBES = {}, NEGATES = {};
  function say5(list, ends, into) { list.split(' ').forEach(function (w) { ends.split(',').forEach(function (e) { (into || DESCRIBES)[GG.fold(w + e)] = 1; }); }); }
  say5('red blue green yellow orange purple violet pink brown black white grey gray golden silver colorful colourful big bigger huge giant large little small tiny long short tall round old new young pretty beautiful cute funny silly happy sad angry nice great one two three four five six seven eight nine ten many several another 1 2 3 4 5 6 7 8 9 10 man men woman women boy girl person people guy kid kids child children someone somebody', '');
  say5('rot blau grün gelb braun schwarz weiß grau groß riesig klein winzig lang kurz rund alt neu jung schön hübsch lustig süß fröhlich traurig wütend viel', ',e,er,es,en,em');
  say5('rosa lila orange bunt bunte bunter buntes zwei drei vier fünf mann männer frau frauen junge mädchen person leute kind kinder jemand', '');
  say5('roj amarill negr blanc morad dorad pequeñ larg cort alt redond viej nuev bonit much divertid content enojad', 'o,a,os,as');
  say5('azul verde gris marrón rosa grande gran enorme gigante triste feliz dos tres cuatro cinco hombre mujer niño niña persona gente alguien', ',s,es');
  say5('красн син зелен желт черн бел сер розов оранжев фиолетов коричнев больш маленьк огромн длинн коротк кругл стар нов молод красив смешн весел грустн зл', 'ый,ий,ой,ая,яя,ое,ее,ые,ие');
  say5('два две три четыре пять много человек мужчина женщина мальчик девочка люди кто-то', '');
  say5('no not non never without nicht kein keine keinen nie ohne nunca sin не нет без ни никогда', '', NEGATES);
  var known = null;      // every answer of the word pack, by its key
  function isKnown(w) {
    if (!known) { known = {}; (DP.PACK || []).forEach(function (p) { p.slice(0, 5).forEach(function (x) { if (typeof x === 'string') known[GG.key(x)] = 1; }); }); }
    return !!(known[w] || (/[a-z]s$/.test(w) && known[w.slice(0, -1)]));
  }
  // may word `at` of the guess stand beside the answer? (a colour that is itself an answer only in front: "orange cat")
  function describes(G, at) { return !!DESCRIBES[G[at]] && (at === 0 || !isKnown(G[at])); }
  // 2: the same word (or its English plural, when allowed), 1: a slip away, 0: different.
  function wordFit(a, g, en) { return a === g || (en && plural(a, g)) ? 2 : near(a, g) ? 1 : 0; }
  // the content words of an answer, worked out once
  var partsOf = {}, partsN = 0;
  function parts(answer) { var k = 'w' + answer; if (!partsOf[k]) { if (partsN++ > 9000) { partsOf = {}; partsN = 0; } partsOf[k] = GG.words(answer); } return partsOf[k]; }
  // One answer against a guess: 'hit', 'close' or 'no'.
  function judgeOne(answer, G, en) {
    var A = parts(answer), aj = A.join(''), gj = G.join(''), i, j, fit, best, at = 0, used = {}, exact = 0, some = 0;
    if (!gj || !aj) return 'no';
    if (aj === gj || (en && plural(aj, gj))) return 'hit';
    if (A.length === 1) {
      if (G.length === 2) for (i = 0; i < 2; i++) if (wordFit(aj, G[i], en) === 2) return describes(G, 1 - i) ? 'hit' : 'beside';
      return near(aj, gj) ? 'close' : 'no';
    }
    // several words: every content word must be there, in any order; a few extra words do no harm
    for (i = 0; i < A.length; i++) {
      best = 0;
      for (j = 0; j < G.length; j++) { if (used[j]) continue; fit = wordFit(A[i], G[j], en); if (fit > best) { best = fit; at = j; } }
      if (best) { used[at] = 1; some++; if (best === 2) exact++; }
    }
    if (exact === A.length && G.length <= A.length + 2) {
      for (j = 0; j < G.length; j++) if (!used[j] && (NEGATES[G[j]] || (isKnown(G[j]) && !describes(G, j)))) return 'close';
      return 'hit';
    }
    if (some > 0 || near(aj, gj)) return 'close';
    return 'no';
  }
  // How a guess stands to ONE word. answers: { all: [every right spelling, any language], en: [the English ones] }.
  // 'hit', 'close' (a slip away, a part of it, or the word stands inside the guess) or 'no'. What a player is told is
  // GG.verdict: this alone would tell too much.
  GG.judge = function (answers, guess) { return judgeAll(answers, reading(guess)); };
  // a guess, read once: all its words, those that count, and everything joined up
  function reading(guess) {
    guess = String(guess == null ? '' : guess).replace(/^(我觉得|我猜|这是|那是|这|是|好像|一[个只辆把条棵朵艘])+(?=[\u4e00-\u9fff])/, '').replace(/([\u4e00-\u9fff])[吧吗]$/, '$1');
    var G = GG.words(guess);
    return { G: G, bare: bareOf(G), flat: G.join('') };
  }
  function judgeAll(answers, g) {
    var out = 'no', i, r, a, en;
    for (i = 0; i < answers.all.length; i++) {
      a = answers.all[i]; en = !!answers.en && answers.en.indexOf(a) >= 0;
      r = judgeOne(a, g.bare, en);
      if (r !== 'hit' && g.bare.length !== g.G.length) r = judgeOne(a, g.G, en) === 'hit' ? 'hit' : r;
      if (r === 'hit') return 'hit';
      if (r !== 'no') out = 'close';
    }
    if (out === 'no') for (i = 0; i < answers.all.length; i++) if (inside(parts(answers.all[i]).join(''), g.flat, g.G)) return 'close';
    return out;
  }
  function bareOf(G) { var b = G.filter(function (w) { return !FILLER[w]; }); return b.length ? b : G; }
  // the word stands inside the guess ("rocketship"); two letters only count as a word of their own
  function inside(a, flat, G) { return !!a && flat.indexOf(a) >= 0 && (a.length >= 3 || !latin(a) || G.indexOf(a) >= 0); }
  // How many answers of the deck stand in the guess, one after the other, spaces or not: the longest first.
  function held(deck, flat) {
    var sp = deck.spell || (deck.spell = {}), i, n = 0, l, k, top = deck.longest | 0;
    if (!top) { for (i = 0; i < deck.n; i++) deck.answers(i).all.forEach(function (a) { k = GG.key(a); if (k.length >= 3 || !latin(k)) { sp[k] = 1; top = Math.max(top, k.length); } }); deck.longest = top; }
    for (i = 0; i < flat.length;) { for (l = Math.min(top, flat.length - i); l > 0; l--) if (sp[flat.substr(i, l)] === 1) break; if (l > 0) { n++; i += l; } else i++; }
    return n;
  }
  // WHAT A GUESS TELLS. Every device can work out which words fit the clue, so an answer that is different for many of them
  // is a question about all of them at once. Here one guess is a question about ONE word: when it is right for or close to
  // more than one word that fits the clue, "close" is not said at all, and the reply is the same whatever the word is.
  //   'hit' | 'close' (only to the sender) | 'many' (several answers in one guess) | 'again' (could mean several words) | 'no'
  // `group`: the words that fit the clue (GG.group). { hit: [...], close: [...], other: the reply for every other word }
  GG.WORDS = 6;
  GG.reply = function (deck, group, guess) {
    var out = { hit: [], close: [], other: 'no' }, g = reading(guess), exact = false, risky = false, part = false;
    group.forEach(function (i) {
      var a = deck.answers(i), r = judgeAll(a, g);
      if (r === 'no') return;
      out[r].push(i);
      a.all.forEach(function (x) { var w = parts(x), k = w.join(''); if (g.bare.every(function (y) { return w.indexOf(y) >= 0; })) part = true;      // (some words of one long answer: "seagull fries")
        if (k === g.flat || k === g.bare.join('')) exact = true; if (r === 'close' && inside(k, g.flat, g.G)) risky = true; });
    });
    if (out.hit.length > 1 && !exact) { out.hit = []; out.close = []; out.other = 'many'; }      // right for two words at once, and exactly none of them
    else if (g.bare.length > GG.WORDS || (!part && !isKnown(g.flat) && held(deck, g.flat) > 1)) { out.other = 'many'; out.close = []; }
    else if (out.close.length && out.close.length + out.hit.length > 1) { out.other = exact && !risky ? 'no' : 'again'; out.close = []; }
    return out;
  };
  var said = null;      // the last reply: asked again for each word in the tests
  GG.verdict = function (deck, group, i, guess) {
    var r = said && said.deck === deck && said.group === group && said.guess === guess ? said.r : GG.reply(deck, group, guess);
    said = { deck: deck, group: group, guess: guess, r: r };
    return r.hit.indexOf(i) >= 0 ? 'hit' : r.close.indexOf(i) >= 0 ? 'close' : r.other;
  };

  // ---------------------------------------------------------------- decks ----
  // Words that look alike on paper are never offered together and never both used in one game.
  var ALIKE = ['boat sailboat', 'lamp|light bulb|street lamp|magic lamp', 'clock|alarm clock|wristwatch|watch', 'snow snowflake', 'cup coffee',
    'fire campfire', 'hat cap', 'glasses sunglasses', 'bear|teddy bear|polar bear', 'sleeping|snoring|dream|daydream|counting sheep',
    'balloon|lost balloon', 'wheel|square wheel|flat tire'];
  var alike = null;
  function alikeMap() {
    if (alike) return alike;
    alike = {};
    ALIKE.forEach(function (line, gi) {
      (line.indexOf('|') >= 0 ? line.split('|') : line.split(' ')).forEach(function (w) { alike[GG.key(w)] = gi + 1; });
    });
    return alike;
  }
  DP.decks = DP.decks || {};   // custom lists this copy holds, by hash (the app puts them here)
  GG.listHash = function (words) { return U.hashId('drawphone list v1', JSON.stringify(words)); };
  // The deck a game draws from: { n, text(i, lang), answers(i), group(i), custom }.
  GG.deck = function (cfg) {
    var m = alikeMap();
    if (cfg && cfg.deck) {
      var list = DP.decks[cfg.deck.hash];
      if (!list) return null;
      return {
        custom: true, n: list.length,
        text: function (i) { return list[i] || ''; },
        answers: function (i) { return { all: [list[i]], en: [list[i]] }; },
        group: function (i) { return m[GG.key(list[i])] || 0; }
      };
    }
    var pack = DP.PACK || [], level = (cfg && cfg.level) | 0;
    var idx = level ? pack.map(function (w, i) { return i; }).filter(function (i) { return DP.LEVEL ? DP.LEVEL[i] === level : (pack[i][5] | 0) === level; }) : null;
    if (idx && idx.length < 20) idx = null;
    var at = function (i) { return idx ? idx[i] : i; };
    return {
      custom: false, n: idx ? idx.length : pack.length,
      id: at,
      text: function (i, lang) { var w = pack[at(i)] || [], k = (DP.LANGS || ['en']).indexOf(lang); return w[k < 0 ? 0 : k] || w[0] || ''; },
      answers: function (i) {
        var w = pack[at(i)] || [];
        return DP.answers ? { all: DP.answers(at(i)), en: DP.answers(at(i), 'en') } : { all: w.slice(0, 5), en: [w[0]] };
      },
      group: function (i) { return m[GG.key((pack[at(i)] || [])[0])] || 0; }
    };
  };
  GG.langs = function (deck) { return deck.custom ? ['x'] : (DP.LANGS || ['en']); };
  // The words that are out of play. In a long game a short list of our own runs dry: then those used longest ago come back,
  // so that six are always left.
  GG.spent = function (deck, used) {
    var out = [], seen = {}, i;
    for (i = (used || []).length - 1; i >= 0 && out.length < deck.n - 6; i--) if (!seen[used[i]]) { seen[used[i]] = 1; out.push(used[i]); }
    return out;
  };
  // Six cards for a turn: the first three are offered, the next three are the "other words". Skips used words and
  // look-alikes. Everyone gets the same six from (nonce, pub), so the reveal can be checked.
  GG.candidates = function (deck, nonce, pub, used, usedGroups) {
    var gone = GG.spent(deck, used), stream = S.draw(nonce, pub, deck.n, Math.min(deck.n - gone.length, 60), gone), out = [], groups = {}, i, g;
    (usedGroups || []).forEach(function (x) { groups[x] = 1; });
    for (i = 0; i < stream.length && out.length < 6; i++) {
      g = deck.group(stream[i]);
      if (g && groups[g]) continue;
      if (g) groups[g] = 1;
      out.push(stream[i]);
    }
    for (i = 0; i < stream.length && out.length < 6; i++) if (out.indexOf(stream[i]) < 0) out.push(stream[i]);
    return out;
  };
  // The shape of a word: letters as _, spaces and hyphens kept.
  GG.mask = function (word) {
    return Array.from(String(word || '')).map(function (c) { return /\s/.test(c) ? ' ' : c === '-' ? '-' : '_'; }).join('');
  };
  // What everyone may know about the word before the end: its CLUE, in the one language the table plays in. Two languages
  // together would name the word, and so does the exact shape of most long answers. So the words left in the deck are
  // sorted into groups of at least GG.CROWD, and the clue names only the group:
  //   '___-__ ___'  the exact shape, when enough words share it
  //   '~3'          three words, no lengths
  //   '~'           nothing but "a word"
  // Every copy gets the same groups from the deck and the words already used.
  GG.CROWD = 20;
  GG.roomLang = function (deck, cfg) { return deck.custom ? 'x' : GG.langs(deck).indexOf(cfg && cfg.lang) >= 0 ? cfg.lang : GG.langs(deck)[0]; };
  GG.groups = function (deck, lang, used) {
    var out = {}, pool = {}, rest = [], gone = {}, i, k, m, keys;
    GG.spent(deck, used).forEach(function (x) { gone[x] = 1; });
    for (i = 0; i < deck.n; i++) if (!gone[i]) { m = GG.mask(deck.text(i, lang)); (out[m] || (out[m] = [])).push(i); }
    Object.keys(out).forEach(function (m) {
      if (out[m].length >= GG.CROWD) return;
      k = '~' + m.split(' ').length; pool[k] = (pool[k] || []).concat(out[m]); delete out[m];
    });
    for (k in pool) if (pool[k].length >= GG.CROWD) out[k] = pool[k]; else rest = rest.concat(pool[k]);
    while (rest.length && rest.length < GG.CROWD) {      // too few left over: the smallest group joins them
      keys = Object.keys(out).sort(function (a, b) { return out[a].length - out[b].length || (a < b ? -1 : 1); });
      if (!keys.length) break;
      rest = rest.concat(out[keys[0]]); delete out[keys[0]];
    }
    if (rest.length) out['~'] = rest;
    return out;
  };
  GG.shapes = function (deck, i, lang, used) {
    var g, k, out = {}; lang = lang || GG.langs(deck)[0]; g = GG.groups(deck, lang, used);
    for (k in g) if (g[k].indexOf(i) >= 0) out[lang] = k;
    return out;
  };
  // The words that fit the clue.
  GG.group = function (deck, shapes, used) { var lang = Object.keys(shapes || {})[0]; return GG.groups(deck, lang, used)[shapes[lang]] || []; };
  // The words that fit the clue and the open letters.
  GG.fits = function (deck, shapes, hints, used) {
    var lang = Object.keys(shapes || {})[0], open = (hints && hints[lang]) || [];
    return GG.group(deck, shapes, used).filter(function (i) { var c = Array.from(deck.text(i, lang)); return open.every(function (h) { return c[h[0]] === h[1]; }); });
  };
  // HINTS. No letter at half time tells something too: a curious device knows for which words there would have been one. So
  // the hint is no choice of the drawer's. The words still possible are split by one rule, the same on every device, into
  // parts of at least 8 at half time and at least 4 the second time: one part for each letter at one place, and one part for
  // which nothing opens. Whatever is seen, or not seen, a whole part stays possible.
  // Words under five letters get no letter, no word more than a third of its letters, and a clue without a shape only its first.
  GG.FIT = [8, 4];
  GG.split = function (deck, list, shape, lang, step, taken) {
    var vague = shape.charAt(0) === '~', texts = {}, best = null, places = [], p, len;
    list.forEach(function (i) { texts[i] = Array.from(deck.text(i, lang)); });
    function letters(i) { return texts[i].filter(function (c) { return !/[\s-]/.test(c); }).length; }
    if (vague) { if (!step) places = [0]; } else for (p = 0, len = Array.from(shape).length; p < len; p++) if (shape.charAt(p) === '_' && taken.indexOf(p) < 0) places.push(p);
    places.forEach(function (p) {
      var by = {}, quiet = [], keys, said = 0;
      list.forEach(function (i) { var n = letters(i); if (n < 5 || taken.length >= Math.floor(n / 3)) quiet.push(i); else (by[texts[i][p]] || (by[texts[i][p]] = [])).push(i); });
      Object.keys(by).forEach(function (c) { if (by[c].length < GG.FIT[step]) { quiet = quiet.concat(by[c]); delete by[c]; } });
      // too few for whom nothing opens: that would name them, so the smallest part joins them
      while (quiet.length && quiet.length < GG.FIT[step] && (keys = Object.keys(by)).length) {
        keys.sort(function (a, b) { return by[a].length - by[b].length || (a < b ? -1 : 1); }); quiet = quiet.concat(by[keys[0]]); delete by[keys[0]];
      }
      for (var c in by) said += by[c].length;
      if (said && (!best || said > best.said)) best = { at: p, by: by, quiet: quiet, said: said };
    });
    return best;
  };
  // Both hints for word i: [[position, letter] or null, the same again]; `left` gets the words that stay possible.
  GG.hintPlan = function (deck, i, shapes, used, left) {
    var lang = Object.keys(shapes || {})[0], list = GG.group(deck, shapes, used), out = [], taken = [], step, s, c;
    for (step = 0; step < 2; step++) {
      s = GG.split(deck, list, String(shapes[lang]), lang, step, taken); c = null;
      if (s) { c = Array.from(deck.text(i, lang))[s.at]; if (s.by[c] && s.by[c].indexOf(i) >= 0) { list = s.by[c]; taken.push(s.at); out.push([s.at, c]); } else { list = s.quiet; out.push(null); } }
      else out.push(null);
      if (left) left.push(list);
    }
    return out;
  };
  // What a guesser sees: the shape with the open letters filled in.
  GG.shown = function (shape, open) {
    var chars = Array.from(String(shape || ''));
    (open || []).forEach(function (h) { if (chars[h[0]] === '_') chars[h[0]] = h[1]; });
    return chars.join('');
  };

  // A custom list from pasted text: one word or short phrase per line (commas and semicolons split too).
  // Returns { words, dups: [dropped as doubles], bad: [dropped as unusable], ok } and never throws.
  GG.LIST_MIN = 10; GG.LIST_MAX = 300;
  GG.parseList = function (text) {
    var seen = {}, words = [], dups = [], bad = [];
    String(text || '').split(/[\n\r,;]+/).forEach(function (raw) {
      var w = raw.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      if (!w) return;
      var k = GG.key(w);
      if (Array.from(w).length > 30 || w.split(' ').length > 5 || !k || /^[\d\s\W]+$/.test(GG.fold(w)) && !/[^\u0000-\u007f]/.test(w)) { bad.push(w.slice(0, 40)); return; }
      if (seen[k]) { dups.push(w); return; }
      if (words.length >= GG.LIST_MAX) { bad.push(w); return; }
      seen[k] = 1; words.push(w);
    });
    return { words: words, dups: dups, bad: bad, ok: words.length >= GG.LIST_MIN };
  };

  // Points. A right guess: 50 to 100 by the time left, and the first two get 20 and 10 on top.
  // The drawer: 30 for each player who got it, at most 120.
  GG.guessPts = function (rank, left, total) {
    var f = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
    return 50 + Math.round(f * 10) * 5 + (rank === 0 ? 20 : rank === 1 ? 10 : 0);
  };
  GG.drawerPts = function (hits) { return Math.min(120, 30 * hits); };

  // Ink travels as text: every coordinate 0..999 is two characters.
  var A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  GG.packPts = function (p) {
    var out = '', i, v;
    for (i = 0; i < p.length; i++) { v = Math.max(0, Math.min(999, p[i] | 0)); out += A64.charAt(v >> 6) + A64.charAt(v & 63); }
    return out;
  };
  GG.unpackPts = function (s) {
    var out = [], i;
    s = String(s || '');
    for (i = 0; i + 1 < s.length; i += 2) out.push(Math.min(999, (A64.indexOf(s.charAt(i)) << 6) | A64.indexOf(s.charAt(i + 1))));
    return out;
  };
  GG.packStrokes = function (strokes, maxPts) {
    var out = [], total = 0, i, s, step, p, j, q;
    for (i = 0; i < (strokes || []).length; i++) if (strokes[i] && strokes[i].p) total += strokes[i].p.length / 2;
    step = maxPts && total > maxPts ? Math.ceil(total / maxPts) : 1;
    for (i = 0; i < (strokes || []).length && out.length < 400; i++) {
      s = strokes[i]; if (!s || !s.p || s.p.length < 2) continue;
      p = s.p;
      if (step > 1 && p.length > 8) { q = []; for (j = 0; j + 1 < p.length; j += 2 * step) q.push(p[j], p[j + 1]); q.push(p[p.length - 2], p[p.length - 1]); p = q; }
      out.push({ c: String(s.c || '#111111').slice(0, 9), w: Math.min(40, Math.max(1, s.w | 0)), p: GG.packPts(p) });
    }
    return out;
  };
  GG.unpackStrokes = function (list) {
    return (list || []).filter(function (s) { return s && typeof s.p === 'string'; }).slice(0, 400).map(function (s) {
      return { c: /^#[0-9a-f]{3,8}$/i.test(s.c) ? s.c : '#111111', w: Math.min(40, Math.max(1, s.w | 0)), p: GG.unpackPts(s.p.slice(0, 24000)) };
    });
  };

  // ---------------------------------------------------------------- the board ----
  GG.init = function () {
    return { v: 2, phase: 'lobby', gid: 0, cfg: { game: 'guess', mode: 'ffa', ms: 60000, laps: 1, level: 0, lang: 'en', deck: null }, teams: {}, names: {}, commits: {} };
  };
  GG.holders = function (b) {
    if (!b || b.cfg.game !== 'guess' || !b.turn) return [];
    if (b.phase === 'deal' || b.phase === 'pick' || b.phase === 'draw' || (b.phase === 'reveal' && !b.turn.done)) return [b.turn.drawer];
    return [];
  };
  function hereIds(ctx) { return ctx.players.filter(function (p) { return p.here; }).map(function (p) { return p.id; }); }
  function seatedIds(ctx) { return ctx.players.map(function (p) { return p.id; }); }
  function dealtHere(b, ctx) { var h = hereIds(ctx); return (b.players || []).filter(function (id) { return h.indexOf(id) >= 0; }); }
  function guessers(b, ctx) { return dealtHere(b, ctx).filter(function (id) { return id !== b.turn.drawer; }); }
  function names(b, ctx) { ctx.players.forEach(function (p) { if (p.name) b.names[p.id] = p.name; }); }
  // A step's clock. `cut`: how much time is taken off its end for now; `gone`: who is missing, and since when (in ms left).
  function clock(b, id, ms) { b.clock = { id: id, ms: ms }; b.cut = 0; b.gone = {}; b.ck = 0; delete b.hold; }
  // How much of the step's own time is left, whatever the clock shows.
  function realLeft(b, ctx) { return ctx.msLeft + (b.cut | 0); }
  // Let the clock run out when `end` ms of the step's own time are left (0: the ordinary end). It can go back up again.
  function runTo(b, ctx, end) {
    var r = realLeft(b, ctx);
    if (!b.clock || end === (b.cut | 0)) return b;
    b.cut = end; b.ck = (b.ck | 0) + 1;
    b.clock = { id: b.clock.id.split('~')[0] + '~' + b.ck, ms: Math.max(1, r - end) };
    return b;
  }
  // THE ROOM CAN LOSE A SEAT FOR A FEW SECONDS. Of the people still to act: who is here, and who has been missing for less
  // than GRACE_MS (`back`: when the wait for the last of them ends, in ms left).
  function missing(b, ctx, ids) {
    var r = realLeft(b, ctx), h = hereIds(ctx), out = { here: [], fresh: [], back: 1e9 };
    b.gone = b.gone || {};
    ids.forEach(function (id) {
      if (h.indexOf(id) >= 0) { delete b.gone[id]; out.here.push(id); return; }
      if (b.gone[id] == null) b.gone[id] = r;
      if (b.gone[id] - r < GG.GRACE_MS) { out.fresh.push(id); out.back = Math.min(out.back, b.gone[id] - GG.GRACE_MS); }
    });
    return out;
  }
  // At the start of a step: whoever is not here now left earlier and is not waited for.
  function missed(b, ctx, ids) { var h = hereIds(ctx); ids.forEach(function (id) { if (h.indexOf(id) < 0) b.gone[id] = 1e9; }); }
  function say(b, line) { b.turn.feed.push(line); if (b.turn.feed.length > 14) b.turn.feed = b.turn.feed.slice(-14); }

  function startGuess(b, ctx) {
    var ids = hereIds(ctx).slice(0, GG.MAX);
    if (ids.length < GG.MIN) return b;
    if (b.cfg.mode === 'teams') {
      if (ids.length < 4) return b;
      b.teams = Party.teams.rebalance(b.teams, ids, 2).teams;
    }
    b.gid = (b.gid | 0) + 1;
    b.players = ids; b.scores = {}; b.held = {}; b.used = []; b.usedGroups = []; b.gallery = []; b.no = 0; b.note = null; b.took = {}; b.favs = {}; delete b.slide;
    ids.forEach(function (id) { b.scores[id] = 0; b.held[id] = 0; });
    names(b, ctx);
    delete b.chain; delete b.sub;
    return openTurn(b, ctx);
  }
  // How many turns are still to come (the one now included): everyone here draws `laps` times.
  GG.turnsLeft = function (b, here) {
    var n = 0;
    (b.players || []).forEach(function (id) { if (!here || here.indexOf(id) >= 0) n += Math.max(0, b.cfg.laps - (b.held[id] | 0)); });
    return n;
  };
  function openTurn(b, ctx) {
    var here = hereIds(ctx), lastTurn = b.turn, drawer, can;
    // late joiners are dealt in now, level with whoever drew least
    seatedIds(ctx).forEach(function (id) {
      if (b.players.indexOf(id) >= 0 || b.players.length >= GG.MAX || here.indexOf(id) < 0) return;
      b.players.push(id); b.scores[id] = 0; Party.rounds.catchUp(b.held, b.players, id);
      if (b.cfg.mode === 'teams') b.teams = Party.teams.assign(b.teams, b.players, 2);
    });
    names(b, ctx);
    var live = dealtHere(b, ctx);
    can = live.filter(function (id) { return (b.held[id] | 0) < b.cfg.laps; });
    if (live.length < GG.MIN || !can.length) { return live.length < GG.MIN ? over(b, 'few') : slides(b); }
    if (b.cfg.mode === 'teams') {      // (only for a turn that is really played: after the last one the teams stay)
      var rb = Party.teams.rebalance(b.teams, live, 2);
      b.teams = Object.assign({}, b.teams, rb.teams); b.moved = rb.moved;
    }
    drawer = b.cfg.mode === 'teams'
      ? (Party.rounds.nextInTeams(b.held, can, b.teams, 2, lastTurn ? b.teams[lastTurn.drawer] : null, lastTurn ? lastTurn.drawer : null) || can[0])
      : Party.rounds.next(b.held, can, lastTurn ? lastTurn.drawer : null);
    b.no = (b.no | 0) + 1;
    b.turn = { no: b.no, key: b.gid + '.' + b.no, drawer: drawer, commit: b.commits[drawer] || null, seeds: {}, hits: [], struck: [], feed: [], rewords: 0, ink: 0 };
    delete b.commits[drawer];
    live.forEach(function (id) { b.took[id] = 1; });
    b.phase = 'deal';
    clock(b, 'deal' + b.turn.key, GG.DEAL_MS);
    return b;
  }
  function over(b, note) {
    b.phase = 'over'; b.note = note || null; b.turn = null; delete b.clock;
    return b;
  }
  // Before the final score every drawing gets its moment: one after another, the same on every screen, and one tap picks a
  // favourite. All of it takes 40 s at most: with many drawings the best guessed ones of each player come first.
  GG.slideList = function (gallery) {
    var per = {}, list = (gallery || []).filter(function (g) { return !g.blank; }).map(function (g) { return { no: g.no, by: g.drawer, hits: g.hits.length }; });
    if (list.length > GG.SLIDES) {
      list.sort(function (x, y) { return y.hits - x.hits || x.no - y.no; });
      list.forEach(function (g) { g.turn = per[g.by] = (per[g.by] | 0) + 1; });
      list.sort(function (x, y) { return x.turn - y.turn || y.hits - x.hits || x.no - y.no; });
      list = list.slice(0, GG.SLIDES);
    }
    return list.map(function (g) { return g.no; }).sort(function (x, y) { return x - y; });
  };
  function slides(b) {
    var list = GG.slideList(b.gallery);
    if (!list.length) return over(b, null);
    b.phase = 'slides'; b.turn = null; b.favs = {};
    b.slide = { list: list, at: 0 };
    b.slide.ms = Math.max(GG.SLIDE_MIN, Math.min(GG.SLIDE_MAX, Math.floor(GG.SLIDES_MS / list.length)));
    clock(b, 'slide' + b.gid + '.0', b.slide.ms);
    return b;
  }
  function slideReduce(b, ev, ctx) {
    if (ev.t === '@time') {
      b.slide.at += 1;
      if (b.slide.at >= b.slide.list.length) return over(b, null);
      clock(b, 'slide' + b.gid + '.' + b.slide.at, b.slide.ms);
    } else if (ev.t === 'fav' && ctx.seated(ev.from)) {
      var g = b.gallery.filter(function (x) { return x.no === ev.no; })[0];
      if (g && g.drawer !== ev.from && b.slide.list.indexOf(g.no) >= 0 && b.slide.list.indexOf(g.no) <= b.slide.at) b.favs[ev.from] = g.no;
    }
    return b;
  }
  function atTable(b, id) { return !b.players || b.players.indexOf(id) >= 0 || !!(b.names && b.names[id]); }
  // The drawing of the game: most hearts (from people at the table, never for their own), then most right guesses, then the earlier one. Without a single heart the one
  // most people got. { g, votes } or null.
  GG.crown = function (b) {
    var n = {}, id, best = null;
    for (id in b.favs || {}) if (atTable(b, id) && !(b.gallery || []).some(function (g) { return g.no === b.favs[id] && g.drawer === id; })) n[b.favs[id]] = (n[b.favs[id]] | 0) + 1;
    (b.gallery || []).forEach(function (g) {
      if (g.blank) return;
      var v = n[g.no] | 0;
      if (!best || v > best.votes || (v === best.votes && g.hits.length > best.g.hits.length)) best = { g: g, votes: v };
    });
    return best && (best.votes || best.g.hits.length) ? best : null;
  };
  // The wrong guess worth reading out: a word everyone knows rather than a slip of the keyboard. Always the same one on
  // every device.
  GG.bestWrong = function (feed, key) {
    var all = (feed || []).filter(function (f) { return f.k === 'no' && f.t && Array.from(f.t).length > 1; });
    var good = all.filter(function (f) { return isKnown(GG.key(f.t)); }), list = good.length ? good : all, h = 0, i;
    if (!list.length) return null;
    for (i = 0; i < String(key).length; i++) h = (h * 31 + String(key).charCodeAt(i)) >>> 0;
    var f = list[h % list.length]; return { id: f.id, t: f.t };
  };
  // A reaction in somebody's row: the number of one of the four pictures, or -1. Nothing else in the row is looked at.
  GG.reaction = function (row, key) { return row && row.k === key && GG.PICTURES[row.e] && typeof row.e === 'number' && typeof row.n === 'number' ? row.e : -1; };
  function nextTurn(b, ctx) {
    b.held[b.turn.drawer] = (b.held[b.turn.drawer] | 0) + 1;
    return openTurn(b, ctx);
  }
  function toPick(b) {
    b.turn.pub = S.publicValue(b.turn.seeds);
    b.phase = 'pick';
    clock(b, 'pick' + b.turn.key, GG.PICK_MS);
    return b;
  }
  function dealDone(b, ctx) {
    var t = b.turn;
    return !!t.commit && guessers(b, ctx).every(function (id) { return t.seeds[id]; }) && Object.keys(t.seeds).length > 0;
  }
  // The turn is over without a word: the drawer left, gave up or did not pick. Nobody scores.
  function voidTurn(b, why) {
    b.turn.end = why; b.turn.done = true; b.turn.hits = [];
    b.phase = 'reveal';
    clock(b, 'void' + b.turn.key, GG.VOID_MS);
    return b;
  }
  function endTurn(b, why) {
    b.turn.end = why;
    b.phase = 'reveal';
    clock(b, 'rev' + b.turn.key, GG.REVEAL_WAIT_MS);
    return b;
  }
  // Check a reveal against what the board holds. Every copy can run this.
  GG.checkReveal = function (b, rv) {
    var t = b.turn, deck = GG.deck(b.cfg), cand, i, word, hints, h, plan;
    if (!rv || !S.checkCommit(t.commit, rv.salt, rv.nonce)) return { ok: false, why: 'commit' };
    if (!deck) return { ok: true, unchecked: true, i: -1, word: '' };
    cand = GG.candidates(deck, rv.nonce, t.pub, b.used, b.usedGroups);
    i = cand[rv.k | 0];
    if (i == null || (rv.k | 0) < 0 || (rv.k | 0) > 5 || t.lock !== GG.lock(rv.nonce, rv.k)) return { ok: false, why: 'card' };
    word = GG.roomLang(deck, b.cfg);
    if (!t.shapes || Object.keys(t.shapes).join() !== word || t.shapes[word] !== GG.shapes(deck, i, word, b.used)[word]) return { ok: false, why: 'shape' };
    hints = (t.hints && t.hints[word]) || []; plan = GG.hintPlan(deck, i, t.shapes, b.used).filter(Boolean);
    for (h = 0; h < hints.length; h++) if (!plan[h] || plan[h][0] !== hints[h][0] || plan[h][1] !== hints[h][1]) return { ok: false, why: 'hint' };
    return { ok: true, i: i, id: deck.id ? deck.id(i) : -1, word: deck.custom ? deck.text(i) : '', group: deck.group(i) };
  };
  // Which of the six words was taken, sealed: published with the shape, opened by the reveal (the nonce is secret until then).
  GG.lock = function (nonce, k) { return U.hashId('drawphone pick v1', String(nonce), String(k | 0)); };
  // One clue, in the language of the table: a second language would tell too much.
  function cleanShapes(sh, cfg) {
    var deck = GG.deck(cfg), k = sh && typeof sh === 'object' ? Object.keys(sh) : [], out = {};
    if (k.length !== 1 || !/^[a-z]{1,3}$/.test(k[0]) || (deck && k[0] !== GG.roomLang(deck, cfg)) || !/^(~\d{0,2}|[_ \-]{1,60})$/.test(sh[k[0]])) return null;
    out[k[0]] = sh[k[0]];
    return out;
  }
  function hasHit(t, id) { return t.hits.some(function (h) { return h.id === id; }); }
  function struck(t, id) { return (t.struck || []).filter(function (x) { return x === id; }).length; }
  function unhit(b) { return b.players.filter(function (id) { return id !== b.turn.drawer && !hasHit(b.turn, id) && struck(b.turn, id) < 2; }); }
  // The drawer's seat is gone: the turn waits a few seconds for it. The time counts on as if nothing had happened.
  function holdDrawer(b, ctx, end) {
    if (!ctx.seated(b.turn.drawer)) {
      if (b.hold == null) { b.hold = Math.max(end, realLeft(b, ctx) - GG.GRACE_MS); runTo(b, ctx, b.hold); }
      return true;
    }
    if (b.hold != null) { delete b.hold; runTo(b, ctx, end); }
    return false;
  }
  // Somebody got it, came or went: is the turn over, and if not, when does it end?
  function retime(b, ctx) {
    var t = b.turn, w, r = realLeft(b, ctx), end;
    if (holdDrawer(b, ctx, t.stop | 0)) return b;
    w = missing(b, ctx, unhit(b));
    if (!w.here.length && !w.fresh.length) return t.hits.length || guessers(b, ctx).length ? endTurn(b, 'all') : voidTurn(b, 'alone');
    // one player is left who does not have it, and all the others only wait
    if (w.here.length + w.fresh.length === 1 && t.hits.length && t.last == null && r > GG.LAST_MS) { t.last = w.here[0] || w.fresh[0]; t.stop = r - GG.LAST_MS; }
    end = t.stop | 0;
    if (!w.here.length) end = Math.max(end, w.back);
    return runTo(b, ctx, end);
  }

  // "That's writing!": the players who guess say that the drawer wrote the word instead of drawing it. When more than half of
  // those here say so, nobody scores this turn. In the drawing time the turn just ends. Once the word is shown, the turn stays
  // in the list with its word, without points and without a place among the drawings.
  GG.writingNeeds = function (n) { return Math.floor(n / 2) + 1; };
  function calledOff(b) {
    var t = b.turn, g;
    if (b.phase === 'draw') return voidTurn(b, 'writing');
    t.wrote = true;
    if (t.ok) {
      g = b.gallery[b.gallery.length - 1];
      t.hits.forEach(function (x) { Party.scores.add(b.scores, x.id, -x.pts); });
      Party.scores.add(b.scores, t.drawer, -(t.drawerPts | 0));
      t.drawerPts = 0; g.hits = []; g.got = []; g.pts = 0; g.blank = true; g.writ = t.writ.slice();
      clock(b, 'show' + t.key + 'w', GG.VOID_MS);
    }
    t.hits = [];
    return b;
  }
  // A standing commitment for a player's next turn as the drawer. It is locked when that turn opens, before
  // anyone adds randomness; while a player is drawing, a new one is not taken.
  function commitReduce(b, ev, ctx) {
    var t = b.turn, from = ev.from, mine = t && t.drawer === from && b.cfg.game === 'guess';
    if (typeof ev.c !== 'string' || ev.c.length < 20 || ev.c.length > 64 || !ctx.seated(from)) return b;
    if (mine && b.phase === 'deal' && !t.commit) { t.commit = ev.c; t.seeds = {}; }
    else if (!mine || b.phase === 'reveal' || b.phase === 'over' || b.phase === 'lobby') b.commits[from] = ev.c;
    return b;
  }
  function guessReduce(b, ev, ctx) {
    var t = b.turn, from = ev.from, w;
    if (!t) return b;
    if (ev.t === '@people' || ev.t === '@away') {
      names(b, ctx);
      if (ev.t === '@away' && ev.id === t.drawer && (b.phase !== 'reveal' || !t.done)) return voidTurn(b, 'left');
      if (b.phase === 'deal') return !ctx.seated(t.drawer) ? voidTurn(b, 'left') : dealDone(b, ctx) ? toPick(b) : b;
      if (b.phase === 'pick') { holdDrawer(b, ctx, 0); return b; }
      return b.phase === 'draw' ? retime(b, ctx) : b;
    }
    if (ev.key !== undefined && ev.key !== t.key) return b;
    switch (ev.t) {
      case 'seed':
        if (b.phase !== 'deal' || !t.commit || ev.c !== t.commit || from === t.drawer || b.players.indexOf(from) < 0) return b;
        if (typeof ev.r !== 'string' || ev.r.length < 20 || ev.r.length > 64 || t.seeds[from]) return b;
        t.seeds[from] = ev.r;
        if (dealDone(b, ctx)) toPick(b);
        return b;
      case 'chose':
        if (from !== t.drawer) return b;
        var sh = cleanShapes(ev.shapes, b.cfg); if (!sh || typeof ev.lock !== 'string' || ev.lock.length < 20 || ev.lock.length > 64) return b;
        if (b.phase === 'pick') { /* first word */ }
        else if (b.phase === 'draw' && t.rewords < 1 && !t.hits.length && !t.struck.length) { t.rewords += 1; t.feed = []; }
        else return b;
        delete t.writ;
        t.shapes = sh; t.lock = ev.lock; t.hints = {}; t.ink = (t.ink | 0) + 1;
        b.phase = 'draw';
        clock(b, 'draw' + t.key + '.' + t.rewords, b.cfg.ms);
        missed(b, ctx, b.players); t.stop = 0; delete t.last;
        return b;
      case 'hint':
        if (from !== t.drawer || b.phase !== 'draw' || !ev.open || typeof ev.open !== 'object') return b;
        for (var l in t.shapes) {
          var h = ev.open[l];
          if (!h || !(h[0] >= 0) || h[0] > 60 || typeof h[1] !== 'string' || Array.from(h[1]).length !== 1) continue;
          var cur = (t.hints[l] || (t.hints[l] = []));
          if (cur.length < 4 && !cur.some(function (x) { return x[0] === h[0]; })) cur.push([h[0] | 0, h[1]]);
        }
        return b;
      case 'v':
        if (from !== t.drawer || b.phase !== 'draw' || ev.to === t.drawer || b.players.indexOf(ev.to) < 0) return b;
        if (hasHit(t, ev.to) || struck(t, ev.to) > 1) return b;
        if (ev.r === 'hit') {
          var pts = GG.guessPts(t.hits.length, realLeft(b, ctx), b.cfg.ms);
          t.hits.push({ id: ev.to, pts: pts });
          say(b, { k: 'hit', id: ev.to, pts: pts });
          retime(b, ctx);
        } else if (ev.r === 'no' && typeof ev.text === 'string') say(b, { k: 'no', id: ev.to, t: ev.text.slice(0, 40) });
        return b;
      case 'writing':
        if ((b.phase !== 'draw' && b.phase !== 'reveal') || (t.done && !t.ok) || t.wrote || ev.w !== (t.rewords | 0) || !ctx.seated(from) || from === t.drawer || b.players.indexOf(from) < 0) return b;
        if (!t.writ) t.writ = [];
        if (t.writ.indexOf(from) >= 0) return b;
        t.writ.push(from); say(b, { k: 'writ', id: from });
        w = guessers(b, ctx);
        return t.writ.filter(function (id) { return w.indexOf(id) >= 0; }).length >= GG.writingNeeds(w.length) ? calledOff(b) : b;
      case 'forfeit':
        if (from !== t.drawer || t.done) return b;
        return voidTurn(b, 'forfeit');
      case 'reveal':
        if (from !== t.drawer || b.phase !== 'reveal' || t.done) return b;
        var res = GG.checkReveal(b, ev);
        t.done = true;
        if (!res.ok) { t.foul = res.why; t.hits = []; say(b, { k: 'foul' }); }
        else {
          t.rv = { salt: String(ev.salt), nonce: String(ev.nonce), k: ev.k | 0 };
          t.ok = true; t.unchecked = !!res.unchecked;
          t.hits.forEach(function (x) { Party.scores.add(b.scores, x.id, x.pts); });
          t.drawerPts = GG.drawerPts(t.hits.length);
          Party.scores.add(b.scores, t.drawer, t.drawerPts);
          if (res.i >= 0) { b.used.push(res.i); if (res.group) b.usedGroups.push(res.group); }
          t.word = res.i; t.wrong = GG.bestWrong(t.feed, t.key);
          b.gallery.push({ no: t.no, drawer: t.drawer, i: res.i, id: res.id, word: res.word, hits: t.hits.map(function (x) { return x.id; }), got: t.hits.map(function (x) { return x.pts; }), pts: t.drawerPts, out: t.struck.slice(), blank: ev.n === 0 || !!t.wrote, wrong: t.wrong || null });
          if (t.wrote) b.gallery[b.gallery.length - 1].writ = t.writ.slice();
          if (b.gallery.length > 40) b.gallery.shift();
        }
        clock(b, 'show' + t.key, GG.SHOW_MS);
        return b;
      case 'protest':
        // "I am listed as having guessed it, but I sent no such guess." Only that one hit goes, with the drawer's points for
        // it. Nobody else can check the claim, so it must not cost anybody else: a false one costs the player who makes it.
        if (ev.ghost) {
          if (!hasHit(t, from) || (b.phase !== 'draw' && b.phase !== 'reveal')) return b;
          var hit = t.hits.filter(function (x) { return x.id === from; })[0], g1 = b.gallery[b.gallery.length - 1], was = t.drawerPts | 0;
          t.hits.splice(t.hits.indexOf(hit), 1); t.struck.push(from);
          if (t.ok) {
            t.drawerPts = GG.drawerPts(t.hits.length);
            Party.scores.add(b.scores, from, -hit.pts); Party.scores.add(b.scores, t.drawer, t.drawerPts - was);
            g1.hits = t.hits.map(function (x) { return x.id; }); g1.got = t.hits.map(function (x) { return x.pts; }); g1.pts = t.drawerPts; g1.out = t.struck.slice();
          }
          say(b, { k: 'out', id: from });
          return b.phase === 'draw' ? retime(b, ctx) : b;
        }
        if (b.phase !== 'reveal' || !t.ok || b.players.indexOf(from) < 0 || from === t.drawer) return b;
        if (t.wrote || t.feed.some(function (x) { return x.k === 'protest' && x.id === from; }) || t.hits.some(function (x) { return x.id === from; })) return b;
        say(b, { k: 'protest', id: from });
        return b;
      case '@time':
        if (b.phase === 'deal') {
          if (t.commit && Object.keys(t.seeds).length) return toPick(b);
          return voidTurn(b, 'nodeal');
        }
        if (b.phase === 'pick') return voidTurn(b, b.hold != null ? 'left' : 'nopick');
        if (b.phase === 'draw') {
          if (b.hold != null) return voidTurn(b, 'left');
          if (unhit(b).length && !missing(b, ctx, unhit(b)).here.length) return t.hits.length ? endTurn(b, 'all') : voidTurn(b, 'alone');
          return endTurn(b, 'time');
        }
        if (b.phase === 'reveal') {
          if (!t.done && !ctx.seated(t.drawer)) return voidTurn(b, 'left');
          if (!t.done) { t.done = true; t.foul = 'noreveal'; t.hits = []; say(b, { k: 'foul' }); clock(b, 'void' + t.key, GG.VOID_MS); return b; }
          return nextTurn(b, ctx);
        }
        return b;
    }
    return b;
  }

  // ---------------------------------------------------------------- Telephone ----
  function seedLink(rnd) {
    var n = (DP.PACK || []).length, wi = n ? Math.floor(rnd() * n) % n : -1;
    return { type: 'word', by: null, word: wi >= 0 ? DP.PACK[wi][0] : 'cat', wi: wi, seed: true };
  }
  DP.turnsWanted = function (n, wordFirst) {
    var T = Math.min(n | 0, DP.MAX_TURNS);
    if (T < 1) T = 1;
    if (wordFirst) { if (T % 2 === 0) T++; if (T < 3) T = 3; } else { if (T % 2 === 1) T += T > 3 ? -1 : 1; if (T < 2) T = 2; }      // (five people: four steps, so nobody gets their own chain back)
    return T;
  };
  DP.expectedKind = function (b) {
    if (!b) return 'word';
    if (b.wordFirst) return (b.turn % 2 === 0) ? 'word' : 'draw';
    return (b.turn % 2 === 0) ? 'draw' : 'word';
  };
  DP.actorOn = function (b, chainIndex) {
    if (!b || !b.order || !b.chains || !b.chains[chainIndex]) return null;
    var n = b.order.length, idx = b.order.indexOf(b.chains[chainIndex].owner);
    if (idx < 0) return null;
    return b.order[(idx + (b.turn | 0)) % n];
  };
  DP.actors = function (b) {
    var seen = {}, out = [], i, id;
    if (!b || !b.chains) return out;
    for (i = 0; i < b.chains.length; i++) { id = DP.actorOn(b, i); if (id && !seen[id]) { seen[id] = 1; out.push(id); } }
    return out;
  };
  DP.promptFor = function (b, playerId) {
    if (!b || b.phase !== 'play') return null;
    for (var i = 0; i < b.chains.length; i++) {
      if (DP.actorOn(b, i) !== playerId) continue;
      var links = b.chains[i].links;
      return { chain: i, kind: DP.expectedKind(b), last: links.length ? links[links.length - 1] : null, turn: b.turn, turns: b.turns };
    }
    return null;
  };
  DP.start = function (people, opts) {
    opts = opts || {};
    var rnd = opts.rng || Math.random, ids = [], nm = {}, i, j, t;
    people.forEach(function (p) { if (p && p.id) { ids.push(p.id); nm[p.id] = p.name || 'Player'; } });
    for (i = ids.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    return {
      phase: 'play', wordFirst: !!opts.wordFirst, turn: 0, turns: DP.turnsWanted(ids.length, !!opts.wordFirst), seq: 1, order: ids,
      chains: ids.map(function (id, k) { return { id: k, owner: id, links: opts.wordFirst ? [] : [seedLink(rnd)] }; }), names: nm
    };
  };
  // Everyone's turn for this step: { id: { kind: 'word', word } | { kind: 'draw', ref } | { skip: true } }.
  // Returns the next board once every actor is in, else null.
  DP.applyIntents = function (board, byId) {
    if (!board || board.phase !== 'play') return null;
    var need = DP.actors(board), kind = DP.expectedKind(board), i, it;
    if (!need.length) return null;
    for (i = 0; i < need.length; i++) {
      it = byId[need[i]];
      if (!it) return null;
      if (it.skip) continue;
      if (it.kind !== kind) return null;
      if (kind === 'word' ? !String(it.word || '').replace(/^\s+|\s+$/g, '') : !(it.ref || (it.strokes && it.strokes.length))) return null;
    }
    var next = U.clone(board);
    for (i = 0; i < next.chains.length; i++) {
      var id = DP.actorOn(board, i), link = { type: kind, by: id };
      it = byId[id];
      if (it.skip) link.skip = true;
      else if (kind === 'word') link.word = String(it.word).replace(/^\s+|\s+$/g, '').slice(0, 80);
      else if (it.ref) link.ref = it.ref; else link.strokes = it.strokes;
      next.chains[i].links.push(link);
    }
    next.turn += 1; next.seq += 1;
    if (next.turn >= next.turns) next.phase = 'results';
    return next;
  };
  DP.firstWord = function (chain) {
    var L = (chain && chain.links) || [], i;
    for (i = 0; i < L.length; i++) if (L[i] && L[i].type === 'word' && L[i].word) return L[i].word;
    return '';
  };
  DP.lastWord = function (chain) {
    var L = (chain && chain.links) || [], i;
    for (i = L.length - 1; i >= 0; i--) if (L[i] && L[i].type === 'word' && L[i].word) return L[i].word;
    return '';
  };
  GG.chainMs = function (b) { return DP.expectedKind(b.chain) === 'draw' ? b.cfg.ms : Math.max(20000, Math.round(b.cfg.ms / 2)); };
  function chainStep(b, ctx, timeUp) {
    var c = b.chain, here = hereIds(ctx), by = {}, id;
    for (id in b.sub) by[id] = b.sub[id];
    var todo = DP.actors(c).filter(function (a) { return !by[a]; }), w = missing(b, ctx, todo);
    if (!timeUp && todo.length && !w.here.length && w.fresh.length) return runTo(b, ctx, Math.max(0, w.back));      // a lost seat may come back
    if (!timeUp && w.here.length) runTo(b, ctx, 0);
    todo.forEach(function (a) { if (timeUp || here.indexOf(a) < 0) by[a] = { skip: true }; });
    var next = DP.applyIntents(c, by);
    if (!next) return b;
    b.chain = next; b.sub = {};
    if (next.phase === 'results') { b.phase = 'results'; b.show = { c: 0, s: 0, m: 0 }; delete b.clock; }
    else clock(b, 'tel' + b.gid + '.' + next.seq, GG.chainMs(b) + 1500);
    missed(b, ctx, DP.actors(next));
    return b;
  }
  function chainReduce(b, ev, ctx) {
    var c = b.chain;
    if (!c || b.phase !== 'play') return b;
    if (ev.t === '@people') return chainStep(b, ctx, false);
    if (ev.t === '@time') return chainStep(b, ctx, true);
    if ((ev.t === 'tw' || ev.t === 'td') && ev.seq === c.seq && DP.actors(c).indexOf(ev.from) >= 0 && !b.sub[ev.from]) {
      var kind = DP.expectedKind(c);
      if (ev.t === 'tw' && kind === 'word' && typeof ev.word === 'string' && ev.word.replace(/\s+/g, '')) b.sub[ev.from] = { kind: 'word', word: ev.word.slice(0, 80) };
      else if (ev.t === 'td' && kind === 'draw') b.sub[ev.from] = { kind: 'draw', ref: b.gid + '.' + c.seq };
      else return b;
      return chainStep(b, ctx, false);
    }
    return b;
  }
  function startChain(b, ctx) {
    var ids = hereIds(ctx).slice(0, 16);
    if (ids.length < DP.MIN) return b;
    b.gid = (b.gid | 0) + 1;
    names(b, ctx);
    b.chain = DP.start(ids.map(function (id) { return { id: id, name: ctx.name(id) }; }), { rng: ctx.rand });
    b.chain.at = b.gid;
    delete b.show; delete b.slide;
    delete b.scores; delete b.gallery; delete b.used; delete b.usedGroups; delete b.favs;      // Telephone has no points: nothing of an earlier game is left to compare
    b.sub = {}; b.phase = 'play'; b.turn = null; b.players = ids; b.note = null;
    clock(b, 'tel' + b.gid + '.1', GG.chainMs(b) + 1500);
    return b;
  }

  // ---------------------------------------------------------------- reduce ----
  GG.reduce = function (b, ev, ctx) {
    var from = ev.from, idle = b.phase === 'lobby' || b.phase === 'over' || b.phase === 'results';
    switch (ev.t) {
      case 'cfg':
        if (!idle || !ctx.seated(from) || (b.phase === 'over' && (ev.k === 'mode' || ev.k === 'game'))) return b;      // a final score stays as it is
        if (ev.k === 'game' && (ev.v === 'guess' || ev.v === 'chain')) b.cfg.game = ev.v;
        else if (ev.k === 'mode' && (ev.v === 'ffa' || ev.v === 'teams')) { b.cfg.mode = ev.v; if (ev.v === 'teams') b.teams = Party.teams.assign(b.teams, hereIds(ctx), 2); }
        else if (ev.k === 'ms' && GG.TIMES.indexOf(ev.v) >= 0) b.cfg.ms = ev.v;
        else if (ev.k === 'laps' && (ev.v === 1 || ev.v === 2 || ev.v === 3)) b.cfg.laps = ev.v;
        else if (ev.k === 'level' && ev.v >= 0 && ev.v <= 3) { b.cfg.level = ev.v | 0; b.cfg.deck = null; }
        else if (ev.k === 'deck') {
          var d = ev.v;
          if (d === null) b.cfg.deck = null;
          else if (d && typeof d.hash === 'string' && d.hash.length < 64 && d.n >= GG.LIST_MIN && d.n <= GG.LIST_MAX) b.cfg.deck = { hash: d.hash, n: d.n | 0, name: String(d.name || '').slice(0, 30), by: from };
        }
        return b;
      case 'team':
        if (!ctx.seated(from) || (ev.team !== 0 && ev.team !== 1)) return b;
        if ((!idle || b.phase === 'over') && b.cfg.game === 'guess') return b;
        b.teams = Party.teams.move(b.teams, from, ev.team, 2);
        return b;
      case 'commit':
        return commitReduce(b, ev, ctx);
      case 'start':
        if (!idle || !ctx.seated(from) || (b.phase === 'results' && !ev.sure && !GG.allShown(b))) return b;      // (a late tap must not end the telling)
        if (ev.game === 'guess' || ev.game === 'chain') b.cfg.game = ev.game;
        if ((DP.LANGS || ['en']).indexOf(ev.lang) >= 0) b.cfg.lang = ev.lang;      // the clue is in the language of the person who starts
        return b.cfg.game === 'chain' ? startChain(b, ctx) : startGuess(b, ctx);
      case 'next':      // Telephone: one step further on every screen. c and s are what the person saw: two taps at once are one step.
        if (b.phase !== 'results' || !b.show || !ctx.seated(from) || ev.c !== b.show.c || ev.s !== b.show.s) return b;
        var len = b.chain.chains[b.show.c].links.length;
        if (b.show.s < len) b.show.s += 1;
        else if (b.show.c < b.chain.chains.length - 1) { b.show.c += 1; b.show.s = b.show.c < b.show.m ? b.chain.chains[b.show.c].links.length : 0; b.show.m = Math.max(b.show.m, b.show.c); }
        return b;
      case 'goto':      // back to a chain everyone has seen, on every screen
        if (b.phase !== 'results' || !b.show || !ctx.seated(from) || !(ev.c >= 0) || ev.c > b.show.m || ev.c === b.show.c) return b;
        if (b.show.c === b.show.m) b.show.ms = b.show.s;
        b.show.c = ev.c | 0; b.show.s = b.show.c < b.show.m ? b.chain.chains[b.show.c].links.length : (b.show.ms | 0);
        return b;
      case 'lobby':
        if ((b.phase !== 'over' && b.phase !== 'results') || !ctx.seated(from) || (b.phase === 'results' && !ev.sure && !GG.allShown(b))) return b;
        b.phase = 'lobby'; b.turn = null; delete b.clock;
        return b;
      case 'end':
        if (idle || (b.players || []).indexOf(from) < 0 || !ctx.seated(from)) return b;
        if (b.cfg.game === 'chain') { b.phase = 'lobby'; delete b.chain; delete b.clock; return b; }
        return over(b, 'ended');
      case '@people':
        if (b.phase === 'lobby' && b.cfg.mode === 'teams') b.teams = Party.teams.assign(b.teams, hereIds(ctx), 2);
        break;
    }
    if (idle) return b;
    if (b.phase === 'slides') return slideReduce(b, ev, ctx);
    return b.cfg.game === 'chain' ? chainReduce(b, ev, ctx) : guessReduce(b, ev, ctx);
  };
  // ---------------------------------------------------------------- what every device checks ----
  // The scorekeeper writes the board. Every other device remembers what it saw and compares, with two memories (one object
  // each per device): `book` for the points of counted turns, `kept` for everything else that is settled.
  // `o` says what this device knows besides the board:
  //   quiet      ms without any new board before this one: how much can have happened unseen
  //   same       the scorekeeper is the one of the last look (a new one may be one step behind)
  //   objected   (key, id) -> true / false / 'wait': did that player object to being listed as right? Read from the player.
  //   wrote      (key, ids, drawer) -> true / false / 'wait': did these players say that it was writing, and are they more than half?
  //   ended      a player asked to end the game
  //   asleep     this device was not running for a while
  //   here       ids of the players this device sees here; unsure: ids whose presence is in doubt or changed just now
  //
  // Do the points add up? Returns '' or 'sum' | 'turn' | 'changed' | 'used'. `book.wait` is set while an objection is awaited.
  GG.scoreFault = function (b, book, o) {
    var sum = {}, drew = {}, fault = '', t = b.turn, i, k, g, old, gone, unseen = 0, last = 0, mid, deck, first = book.gid === undefined, quiet;
    o = o || {};
    if (!b.scores || !b.gallery || !b.gid) return '';
    if (book.gid !== b.gid) { book.gid = b.gid; book.turns = {}; book.no = 0; book.closed = {}; book.hits = null; book.laps = 0; }
    // a new scorekeeper may be one step behind and count the turn on the table once more
    if (o.same === false && t) { delete book.turns[t.no]; delete book.closed[t.no]; }
    // the last turn I saw before I slept may have reached nobody else (I kept score, and the new one never got it)
    if (o.same === false && o.asleep) { delete book.turns[book.no]; delete book.closed[book.no]; }
    book.wait = false; quiet = (o.quiet || 0) + (book.held || 0);
    mid = b.phase === 'deal' || b.phase === 'pick' || b.phase === 'draw' || b.phase === 'reveal';
    if (mid && b.cfg) book.laps = b.cfg.laps;
    function objected(no, id) { var r = o.objected ? o.objected(b.gid + '.' + no, id) : true; if (r === 'wait') book.wait = true; return r; }
    // every hit of `was` ([id, points]) is still there, or that player objected, or most said that it was writing
    function keeps(g, was) {
      if (g.writ && was.length) { var r = o.wrote ? o.wrote(b.gid + '.' + g.no, g.writ, g.drawer) : true; if (r === 'wait') book.wait = true; return !!r; }
      return was.every(function (h) {
        var at = g.hits.indexOf(h[0]);
        return (at >= 0 && g.got[at] === h[1]) || ((g.out || []).indexOf(h[0]) >= 0 && objected(g.no, h[0]));
      });
    }
    for (i = 0; i < b.gallery.length; i++) {
      g = b.gallery[i]; old = book.turns[g.no]; gone = (g.out || []).length;
      // one entry for each turn, in order, and never more turns than have been opened
      if (!(g.no > last) || g.no > (b.no | 0) || (t && g.no === t.no && !t.ok)) fault = fault || 'turn';
      last = g.no;
      if (g.hits.length !== (g.got || []).length || g.hits.indexOf(g.drawer) >= 0 || g.pts !== GG.drawerPts(g.hits.length)) fault = fault || 'turn';
      for (k = 0; k < g.hits.length; k++) {
        if (g.hits.indexOf(g.hits[k]) !== k || !(g.got[k] >= GG.guessPts(k + gone, 0, 1) && g.got[k] <= GG.guessPts(k, 1, 1))) fault = fault || 'turn';
        sum[g.hits[k]] = (sum[g.hits[k]] || 0) + g.got[k];
      }
      sum[g.drawer] = (sum[g.drawer] || 0) + g.pts;
      drew[g.drawer] = (drew[g.drawer] | 0) + 1;
      if (book.laps && drew[g.drawer] > book.laps) fault = fault || 'turn';
      if (old) {
        if (old.drawer !== g.drawer || old.i !== g.i || g.hits.some(function (id) { return !old.hits.some(function (h) { return h[0] === id; }); }) || !keeps(g, old.hits)) fault = fault || 'changed';
      } else if (!first || book.no) {
        // a turn this device had not seen counted: the one it was watching, or the one now on the table, or it had time to miss it
        if ((g.no < book.no && !(o.same === false && t && g.no === t.no)) || (o.same !== false && book.closed[g.no])) fault = fault || 'turn';
        else if (g.no > book.no && !(t && g.no === t.no)) unseen++;
        if (o.same !== false && book.hits && book.hits.no === g.no && !keeps(g, book.hits.list)) fault = fault || 'changed';
      }
    }
    if (unseen > Math.floor(quiet / GG.SHOW_MS)) fault = fault || 'turn';
    for (k in book.turns) if (!b.gallery.some(function (x) { return String(x.no) === k; })) fault = fault || 'changed';
    // the turn just counted is the turn everyone watched
    if (t && t.ok) {
      g = b.gallery[b.gallery.length - 1];
      if (!g || g.no !== t.no || g.drawer !== t.drawer || g.i !== t.word || g.pts !== t.drawerPts || t.hits.length !== g.hits.length ||
          t.hits.some(function (h, x) { return g.hits[x] !== h.id || g.got[x] !== h.pts; })) fault = fault || 'turn';
    }
    // the used words are the words of the counted turns
    if (mid && b.used) {
      k = b.gallery.filter(function (x) { return x.i >= 0; }).map(function (x) { return x.i; });
      deck = b.cfg ? GG.deck(b.cfg) : null;
      if (JSON.stringify(k) !== JSON.stringify(b.used) || (deck && JSON.stringify(k.map(deck.group).filter(Boolean)) !== JSON.stringify(b.usedGroups || []))) fault = fault || 'used';
    }
    (b.players || []).concat(Object.keys(b.scores)).forEach(function (id) { if ((b.scores[id] || 0) !== (sum[id] || 0)) fault = fault || 'sum'; });
    book.held = book.wait ? quiet : 0;
    if (book.wait) return fault;      // looked at again shortly, against the same memory
    b.gallery.forEach(function (g) { book.turns[g.no] = { drawer: g.drawer, i: g.i, hits: g.hits.map(function (id, x) { return [id, g.got[x]]; }) }; });
    if (t && t.done && !t.ok) book.closed[t.no] = 1;
    book.hits = t && !(t.done && !t.ok) ? { no: t.no, list: t.hits.map(function (h) { return [h.id, h.pts]; }) } : null;
    book.no = b.no | 0;
    return fault;
  };
  // Could these teams come from the ones before, by the rule for leavers and late joiners alone? Who was here is not seen
  // alike on every device, so everyone in doubt is tried both ways.
  GG.teamsFit = function (was, b, here, unsure) {
    var ids = b.players || [], base = Party.teams.assign(was, ids, 2), fresh = ids.filter(function (id) { return was[id] == null; });
    var doubt = ids.filter(function (id) { return unsure.indexOf(id) >= 0 && fresh.indexOf(id) < 0; }).slice(0, 10), n, live, r;
    for (n = 0; n < 1 << doubt.length; n++) {
      live = ids.filter(function (id) { var d = doubt.indexOf(id); return fresh.indexOf(id) >= 0 || (d >= 0 ? n >> d & 1 : here.indexOf(id) >= 0); });
      r = Object.assign({}, base, Party.teams.rebalance(base, live, 2).teams);
      if (ids.every(function (id) { return r[id] === b.teams[id]; })) return true;
    }
    return false;
  };
  // What was settled stays settled, and a game only goes forward. Returns '' or what was wrong: 'commit' | 'seed' | 'word' |
  // 'hits' | 'team' (changed), 'order' (a turn went back, or turns were left out), 'cfg' (settings changed in mid-game),
  // 'players' (someone vanished from the table), 'game' (a game was dropped without an end).
  var RANK = { deal: 1, pick: 2, draw: 3, reveal: 4, slides: 1, over: 2 };
  GG.sealFault = function (b, kept, holder, mine, o) {
    var t = b.turn, k, w, fault = '', same = kept.holder === holder, guess = b.cfg.game === 'guess' && b.phase !== 'lobby', pos, n;
    o = o || {};
    // a new game number, the first screen or the other game: only after the end of this one
    if (kept.mid && same && !o.ended && !o.asleep && (!guess || kept.gid !== b.gid)) fault = 'game';
    if (kept.gid > b.gid && same) fault = fault || 'game';
    if (!guess) { kept.key = null; kept.teams = null; kept.mid = false; kept.pos = null; kept.gid = b.gid; kept.holder = holder; return fault; }
    if (kept.gid !== b.gid) { kept.gid = b.gid; kept.key = null; kept.teams = null; kept.pos = null; kept.cfg = null; kept.players = null; kept.no = 0; kept.drawers = {}; }
    kept.mid = !!t;
    pos = [t ? t.no : 1e9, t && b.phase === 'reveal' && t.done ? 5 : RANK[b.phase] | 0, t ? t.rewords | 0 : b.slide && b.phase === 'slides' ? b.slide.at : 0];
    if (kept.pos && same) {
      n = pos[0] - kept.pos[0] || pos[1] - kept.pos[1] || pos[2] - kept.pos[2];
      if (n < 0 || (t && (t.no - kept.pos[0] - 1) * GG.VOID_MS > (o.quiet || 0))) fault = fault || 'order';
    }
    if (t) {
      // nobody draws more often than was agreed (turns seen before a new scorekeeper came, or before this device slept, may
      // have been dealt again)
      if (!same || o.asleep) kept.drawers = {};
      kept.drawers[t.no] = t.drawer;
      if (Object.keys(kept.drawers).filter(function (x) { return kept.drawers[x] === t.drawer; }).length > b.cfg.laps) fault = fault || 'order';
      w = JSON.stringify([b.cfg.mode, b.cfg.ms, b.cfg.laps, b.cfg.level, b.cfg.lang, b.cfg.deck && b.cfg.deck.hash]);
      if (kept.cfg && kept.cfg !== w && !o.asleep && (same || t.no > 1)) fault = fault || 'cfg';
      kept.cfg = w;
    }
    if (kept.players && same && kept.players.some(function (id) { return b.players.indexOf(id) < 0; })) fault = fault || 'players';
    kept.players = (b.players || []).slice();
    if (b.cfg.mode === 'teams') {
      if (kept.teams && same) for (k in kept.teams) if (b.teams[k] !== kept.teams[k]) {
        // players move only between two turns, by the balancing rule
        if ((b.no | 0) <= kept.no || !((b.no | 0) > kept.no + 1 || GG.teamsFit(kept.teams, b, o.here || [], o.unsure || []))) fault = fault || 'team';
        break;
      }
      kept.teams = U.clone(b.teams);
    }
    kept.no = b.no | 0;
    if (t) {
      if (kept.key !== t.key) { kept.key = t.key; kept.commit = null; kept.pub = null; kept.seeds = ''; kept.words = {}; kept.hits = null; kept.struck = 0; }
      if (kept.commit && t.commit !== kept.commit && (same || b.phase !== 'deal')) fault = fault || 'commit';
      kept.commit = t.commit || null;
      if (t.pub) {
        var seeds = JSON.stringify(t.seeds);
        if (mine && mine.c === t.commit && t.seeds[mine.id] && t.seeds[mine.id] !== mine.r) fault = fault || 'seed';
        // randomness comes from the other players at the table and from nobody else
        if (Object.keys(t.seeds).some(function (id) { return id === t.drawer || (b.players && b.players.indexOf(id) < 0); })) fault = fault || 'seed';
        if (kept.pub === t.pub ? kept.seeds !== seeds : S.publicValue(t.seeds) !== t.pub || (kept.pub && same)) fault = fault || 'seed';
        kept.pub = t.pub; kept.seeds = seeds;
      } else if (kept.pub && same) fault = fault || 'seed'; else kept.pub = null;
      if (t.shapes) {
        w = JSON.stringify([t.lock, t.shapes]);
        if (t.rewords > 1 || (kept.words[t.rewords] && kept.words[t.rewords] !== w)) fault = fault || 'word';
        kept.words[t.rewords] = w;
      }
      w = (t.end === 'writing' || t.wrote) && o.wrote ? o.wrote(t.key, t.writ || [], t.drawer) : true;
      if (!w) fault = fault || 'hits';
      if (w === 'wait') { /* the votes are on their way: looked at again */ }
      else if (t.wrote) { kept.hits = []; kept.struck = (t.struck || []).length; kept.ids = []; }
      else if (t.done && !t.ok) kept.hits = null;      // the turn does not count: nobody keeps a hit
      else {
        w = t.hits.map(function (h) { return h.id + ':' + h.pts; });
        if (kept.hits && same) {
          // a hit goes only when that player says it was not theirs
          var out = (t.struck || []).slice(kept.struck), waits = false;
          k = kept.hits.filter(function (h) {
            var id = h.slice(0, h.lastIndexOf(':')), r;
            if (out.indexOf(id) < 0) return true;
            r = o.objected ? o.objected(t.key, id) : true;
            if (r === 'wait') waits = true;
            return !r;
          });
          if (k.some(function (h, i) { return w[i] !== h; }) || (kept.pos && kept.pos[0] === t.no && kept.pos[1] >= 4 && t.hits.some(function (h) { return kept.ids.indexOf(h.id) < 0; }))) fault = fault || 'hits';
          if (!waits) { kept.hits = w; kept.struck = (t.struck || []).length; }
        } else { kept.hits = w; kept.struck = (t.struck || []).length; }
        kept.ids = t.hits.map(function (h) { return h.id; });
      }
    }
    kept.pos = pos;
    kept.holder = holder;
    return fault;
  };
  // Telephone: has every chain been shown to its end?
  GG.allShown = function (b) {
    var n = b.chain && b.chain.chains ? b.chain.chains.length : 0;
    return !b.show || (b.show.m >= n - 1 && (b.show.c < b.show.m || b.show.s >= b.chain.chains[n - 1].links.length));
  };
  // Final standing of a finished game: players best first, and the teams when there are any.
  GG.standing = function (b) {
    // someone who came too late for even one turn has no place in the table
    var ids = (b.players || []).filter(function (id) { return !b.took || b.took[id]; });
    var out = { players: Party.scores.rank(b.scores || {}, ids) };
    if (b.cfg.mode === 'teams') {
      var tm = {}; ids.forEach(function (id) { if (b.teams[id] != null) tm[id] = b.teams[id]; });
      out.teams = Party.scores.teams(b.scores || {}, tm, 2);
    }
    return out;
  };
  DP.game = { id: 'drawphone', init: GG.init, reduce: GG.reduce, holders: GG.holders };
})(typeof window !== 'undefined' ? window : globalThis);
