#!/usr/bin/env python3
"""Rebuild the quotes in vendor/data.js from public domain books.

    python3 quotes.py <folder>

<folder> holds Project Gutenberg plain-text files named <ebook number>.txt
(https://www.gutenberg.org/ebooks/<number>); a missing one is fetched there.
Every quote is cut out of the book's own text, between the two markers below
or as the paragraph that starts with them, so no wording is typed by hand. All authors died before 1955 and all works
were first published before 1931.
"""
import json
import os
import re
import sys
import time
import urllib.request

# ebook number: (author, year of death, work)
BOOKS = {
    11: ('Lewis Carroll', 1898, "Alice's Adventures in Wonderland"),
    12: ('Lewis Carroll', 1898, 'Through the Looking-Glass'),
    16: ('J. M. Barrie', 1937, 'Peter Pan'),
    23: ('Frederick Douglass', 1895, 'Narrative of the Life of Frederick Douglass'),
    33: ('Nathaniel Hawthorne', 1864, 'The Scarlet Letter'),
    35: ('H. G. Wells', 1946, 'The Time Machine'),
    36: ('H. G. Wells', 1946, 'The War of the Worlds'),
    43: ('Robert Louis Stevenson', 1894, 'Strange Case of Dr Jekyll and Mr Hyde'),
    45: ('L. M. Montgomery', 1942, 'Anne of Green Gables'),
    46: ('Charles Dickens', 1870, 'A Christmas Carol'),
    55: ('L. Frank Baum', 1919, 'The Wonderful Wizard of Oz'),
    74: ('Mark Twain', 1910, 'The Adventures of Tom Sawyer'),
    76: ('Mark Twain', 1910, 'Adventures of Huckleberry Finn'),
    84: ('Mary Shelley', 1851, 'Frankenstein'),
    98: ('Charles Dickens', 1870, 'A Tale of Two Cities'),
    105: ('Jane Austen', 1817, 'Persuasion'),
    113: ('Frances Hodgson Burnett', 1924, 'The Secret Garden'),
    120: ('Robert Louis Stevenson', 1894, 'Treasure Island'),
    145: ('George Eliot', 1880, 'Middlemarch'),
    158: ('Jane Austen', 1817, 'Emma'),
    174: ('Oscar Wilde', 1900, 'The Picture of Dorian Gray'),
    205: ('Henry David Thoreau', 1862, 'Walden'),
    215: ('Jack London', 1916, 'The Call of the Wild'),
    219: ('Joseph Conrad', 1924, 'Heart of Darkness'),
    236: ('Rudyard Kipling', 1936, 'The Jungle Book'),
    289: ('Kenneth Grahame', 1932, 'The Wind in the Willows'),
    308: ('Jerome K. Jerome', 1927, 'Three Men in a Boat'),
    514: ('Louisa May Alcott', 1888, 'Little Women'),
    730: ('Charles Dickens', 1870, 'Oliver Twist'),
    766: ('Charles Dickens', 1870, 'David Copperfield'),
    768: ('Emily Bronte', 1848, 'Wuthering Heights'),
    844: ('Oscar Wilde', 1900, 'The Importance of Being Earnest'),
    1260: ('Charlotte Bronte', 1855, 'Jane Eyre'),
    1342: ('Jane Austen', 1817, 'Pride and Prejudice'),
    1400: ('Charles Dickens', 1870, 'Great Expectations'),
    1661: ('Arthur Conan Doyle', 1930, 'The Adventures of Sherlock Holmes'),
    2701: ('Herman Melville', 1891, 'Moby-Dick'),
}

# (ebook, first words, last words). Same first and last words: one sentence.
CUTS = [
    (1342, 'It is a truth universally acknowledged', 'in want of a wife.'),
    (1342, 'Vanity and pride are different things', 'used synonymously.'),
    (1342, 'I could easily forgive', 'mortified _mine_.'),
    (1342, 'For what do we live', 'in our turn?'),
    (1342, 'There is a stubbornness about me', 'to intimidate me.'),
    (98, 'It was the best of times', 'we had nothing before us'),
    (98, 'A wonderful fact to reflect upon', 'mystery to every other.'),
    (46, 'I wear the chain I forged in life', 'I wore it.'),
    (46, 'I will honour Christmas in my heart', 'all the year.'),
    (46, 'External heat and cold had little influence', 'less open to entreaty.'),
    (730, 'Please, sir, I want some more.', 'I want some more.'),
    (766, 'Whether I shall turn out to be the hero', 'these pages must show.'),
    (766, 'Annual income twenty pounds, annual expenditure nineteen', 'result misery.'),
    (1400, 'Heaven knows we need never be ashamed', 'our hard hearts.'),
    (1400, 'Take nothing on its looks', "no better rule."),
    (2701, 'Better sleep with a sober cannibal', 'drunken Christian.'),
    (2701, 'I know not all that may be coming', 'go to it laughing.'),
    (2701, 'It is not down in any map', 'never are.'),
    (76, 'You don\'t know about me without you have read', 'ain\'t no matter.'),
    (74, 'Work consists of whatever a body is', 'not obliged to do.'),
    (11, 'Alice was beginning to get very tired', 'pictures or conversations?'),
    (11, 'Curiouser and curiouser!', 'Curiouser and curiouser!'),
    (11, 'I\'m mad. You\'re mad.', 'You\'re mad.'),
    (11, 'Begin at the beginning', 'then stop.'),
    (12, 'Now, _here_, you see, it takes all the running', 'twice as fast as that!'),
    (12, 'sometimes I\'ve believed as many as six impossible', 'before breakfast.'),
    (205, 'The mass of men lead lives', 'quiet desperation.'),
    (205, 'I went to the woods because I wished', 'I had not lived.'),
    (205, 'Our life is frittered away by detail.', 'frittered away by detail.'),
    (205, 'If a man does not keep pace', 'measured or far away.'),
    (205, 'Time is but the stream I go a-fishing in.', 'how shallow it is.'),
    (205, 'I learned this, at least, by my experiment', 'common hours.'),
    (1260, 'There was no possibility of taking a walk', 'that day.'),
    (1260, 'Do you think, because I am poor', 'soulless and heartless?'),
    (1260, 'Reader, I married him.', 'Reader, I married him.'),
    (768, 'Whatever our souls are made of', 'are the same'),
    (768, 'I lingered round them, under that benign sky', 'quiet earth.'),
    (84, 'Nothing is so painful to the human mind', 'sudden change.'),
    (84, 'Life, although it may only be an accumulation of anguish', 'I will defend it.'),
    (174, 'The only way to get rid of a temptation', 'yield to it.'),
    (174, 'there is only one thing in the world worse', 'not being talked about.'),
    (174, 'Nowadays people know the price of everything', 'value of nothing.'),
    (174, 'The studio was filled with the rich odour of roses', 'flowering thorn.'),
    (174, 'Experience was of no ethical value.', 'gave to their mistakes.'),
    (844, 'The truth is rarely pure and never simple.', 'and never simple.'),
    (844, 'I never travel without my diary.', 'in the train.'),
    (844, 'To lose one parent', 'looks like carelessness.'),
    (43, 'I incline to Cain', 'his own way.'),
    (43, 'man is not truly one, but truly two.', 'truly two.'),
    (1661, 'To Sherlock Holmes she is always _the_ woman.', 'any other name.'),
    (1661, 'It is a capital mistake to theorise', 'to suit facts.'),
    (1661, 'You see, but you do not observe.', 'distinction is clear.'),
    (1661, 'My dear fellow,', 'mind of man could invent.'),
    (1661, 'It has long been an axiom of mine', 'most important.'),
    (1661, 'There is nothing more deceptive than an obvious fact', 'obvious fact'),
    (55, 'There is no place like home.', 'no place like home.'),
    (55, 'No matter how dreary and gray our homes are', 'no place like home.'),
    (55, 'A baby has brains, but it', 'you are sure to get.'),
    (16, 'All children, except one, grow up.', 'grow up.'),
    (16, 'when the first baby laughed for the first time', 'beginning of fairies.'),
    (16, 'To die will be', 'big adventure.'),
    (289, 'The Mole had been working very hard all the morning', 'his little home.'),
    (113, 'When Mary Lennox was sent to Misselthwaite Manor', 'ever seen.'),
    (113, 'Where you tend a rose', 'cannot grow.'),
    (113, 'One of the strange things about living in the world', 'ever and ever.'),
    (45, 'I\'m so glad I live in a world where there are Octobers', 'Octobers.'),
    (45, 'tomorrow is a new day with no mistakes', 'mistakes in it'),
    (215, 'Buck did not read the newspapers', 'to San Diego.'),
    (215, 'There is an ecstasy that marks the summit of life', 'that one is alive.'),
    (36, 'No one would have believed in the last years of the nineteenth century', 'as mortal as his own'),
    (35, 'The Time Traveller (for so it will be convenient', 'flushed and animated.'),
    (514, 'Christmas won\'t be Christmas without any presents', 'lying on the rug.'),
    (145, 'If we had a keen vision and feeling', 'other side of silence.'),
    (145, 'for the growing good of the world', 'unvisited tombs.'),
    (158, 'Emma Woodhouse, handsome, clever, and rich', 'distress or vex her.'),
    (105, 'You pierce my soul.', 'half hope.'),
    (105, 'All the privilege I claim for my own sex', 'when hope is gone.'),
    (308, 'It is a most extraordinary thing, but I never read a patent', 'virulent form.'),
    (308, 'I like work: it fascinates me.', 'for hours.'),
    (23, 'You have seen how a man was made a slave', 'slave was made a man.'),
    (98, 'I see a beautiful city and a brilliant people', 'wearing out.'),
    (84, 'It was on a dreary night of November', 'at my feet.'),
]

# (ebook, first words): one whole paragraph.
PARAGRAPHS = [
    (1342, 'Mr. Bennet was so odd'),
    (74, 'Saturday morning was come'),
    (45, '"Oh, Marilla, looking forward'),
    (84, 'I am by birth'),
    (730, 'Among other public buildings'),
    (16, 'Of all delectable'),
    (514, "Jo's ambition"),
    (219, 'The sea-reach'),
    (1661, '"My dear fellow, there lies'),
    (308, 'George said that in that case'),
    (46, 'Oh! But he was a tight-fisted'),
    (205, 'Why should we be in such'),
    (55, 'When Dorothy stood'),
    (33, 'This rose-bush'),
    (1400, 'Ours was the marsh'),
    (16, 'Mrs. Darling first heard'),
    (11, 'There was nothing so very remarkable'),
]

# Markers may match either way in the book; both sides are compared like this.
PLAIN = {'\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"'}
SIZES = {'short': (35, 1, 100), 'medium': (28, 101, 300), 'long': (12, 301, 600), 'thicc': (7, 601, 1100)}


def plain(s):
    for a, b in PLAIN.items():
        s = s.replace(a, b)
    return re.sub(r'\s+', ' ', s)


def book(folder, number):
    path = os.path.join(folder, '%d.txt' % number)
    if not os.path.exists(path):
        url = 'https://www.gutenberg.org/cache/epub/%d/pg%d.txt' % (number, number)
        req = urllib.request.Request(url, headers={'User-Agent': 'generic-client'})
        with urllib.request.urlopen(req, timeout=60) as r, open(path, 'wb') as f:
            f.write(r.read())
        time.sleep(1)
    with open(path, encoding='utf-8-sig') as f:
        text = f.read()
    start = re.search(r'\*\*\* ?START OF.*?\*\*\*', text, re.S)
    end = re.search(r'\*\*\* ?END OF', text)
    return text[start.end():end.start()].replace('\r', '')


def paragraph(text, first):
    for p in re.split(r'\n\s*\n', text):
        p = plain(p).strip().replace('_', '')
        if p.startswith(plain(first).replace('_', '')):
            return p
    return None


def cut(text, first, last):
    """The shortest stretch that starts with `first` and ends with `last`."""
    first, last = plain(first), plain(last)
    best = None
    at = text.find(first)
    while at >= 0:
        end = text.find(last, at if first != last else at)
        if end >= 0:
            piece = text[at:end + len(last)]
            if best is None or len(piece) < len(best):
                best = piece
        at = text.find(first, at + 1)
    return best


def tidy(piece):
    """Drop italics marks, close speech marks that the cut left open."""
    piece = piece.replace('_', '').strip()
    opens = [i == 0 or piece[i - 1] in ' (' for i, c in enumerate(piece) if c == '"']
    if opens and not opens[0]:
        piece = '"' + piece
    if opens and opens[-1] and piece.count('"') % 2:
        piece += '"'
    if piece[-1].isalnum():
        piece += '.'
    return piece


def main():
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    texts, found, problems = {}, [], []
    flat = {}
    for number, first, last in CUTS + [(n, f, None) for n, f in PARAGRAPHS]:
        if number not in texts:
            texts[number] = book(folder, number)
            flat[number] = plain(texts[number])
        piece = paragraph(texts[number], first) if last is None else cut(flat[number], first, last)
        if piece is None or len(piece) > 1100:
            problems.append((number, first, 'not found'))
            continue
        piece = tidy(piece)
        if not all(32 <= ord(c) < 127 for c in piece) or '--' in piece or '[' in piece:
            problems.append((number, first, 'has dashes, accents or notes'))
            continue
        author, _died, work = BOOKS[number]
        found.append({'text': piece, 'source': '%s, %s' % (work, author), 'length': len(piece),
                      'author': author, 'work': work,
                      'link': 'https://www.gutenberg.org/ebooks/%d' % number})

    quotes = []
    for name, (want, low, high) in SIZES.items():
        group = [q for q in found if low <= q['length'] <= high]
        print(name, len(group), 'found,', min(want, len(group)), 'kept')
        quotes += group[:want]
    quotes = [dict([('id', i + 1)] + list(q.items())) for i, q in enumerate(sorted(quotes, key=lambda q: q['length']))]
    for p in problems:
        print('left out:', *p)

    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'vendor', 'data.js')
    with open(path, encoding='utf-8') as f:
        js = f.read()
    js, n = re.subn(r'(\n\s*"?quotes"?: )\[.*?\}\](?=\s*\n)',
                    lambda m: m.group(1) + json.dumps(quotes, separators=(',', ':')), js, flags=re.S)
    assert n == 1, 'quotes list not found in vendor/data.js'
    with open(path, 'w', encoding='utf-8') as f:
        f.write(js)
    print(len(quotes), 'quotes written')


if __name__ == '__main__':
    main()
