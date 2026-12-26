#!/usr/bin/env python3
"""Make the word lists from SCOWL: python3 make-words.py

SCOWL (http://wordlist.aspell.net/) by Kevin Atkinson is free to use and share
with its notice, which is written beside the lists. Secret words are the common
ones (size 35 and below); any size up to 80 is accepted as a guess. American
and shared English spellings, lower case only, five letters.
"""
import codecs
import hashlib
import io
import os
import re
import tarfile
import urllib.request

URL = 'https://downloads.sourceforge.net/wordlist/scowl-2020.12.07.tar.gz'
SHA256 = '5587667caa20c4891390c2d42dbb4d5c4c3f41bee77af1457ece3ba23fb859cc'
ANSWER_SIZE, GUESS_SIZE = 35, 80
# Rude words may be guessed but are never the secret (rot13, so nobody has to read them here).
NOT_SECRET = {codecs.decode(w, 'rot13') for w in '''
nffrf ovgpu obbol puvax pbpxf ubeal bcvhz cravf chffl dhrre encrq encrf
frzra fyhgf juber
'''.split()}


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    data = urllib.request.urlopen(URL).read()
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise SystemExit('the download is not the pinned SCOWL release')
    answers, guesses = set(), set()
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for member in tar.getmembers():
            parts = member.name.split('/')
            text = lambda: tar.extractfile(member).read().decode('latin-1')
            if parts[1:] == ['Copyright']:
                notice = text()
            if len(parts) != 3 or parts[1] != 'final':
                continue
            category, size = parts[2].rsplit('.', 1)
            if category not in ('english-words', 'american-words'):
                continue
            found = {w for w in text().split() if re.fullmatch('[a-z]{5}', w)}
            if int(size) <= ANSWER_SIZE:
                answers |= found
            if int(size) <= GUESS_SIZE:
                guesses |= found

    def write(name, body):
        with open(os.path.join(here, 'vendor', name), 'w', encoding='utf-8') as f:
            f.write(body)

    write('answers.txt', ''.join(w + '\n' for w in sorted(answers - NOT_SECRET)))
    write('words.txt', ''.join(w + '\n' for w in sorted(guesses)))
    write('COPYING-word-lists.txt', notice)
    print(len(answers - NOT_SECRET), 'secret words,', len(guesses), 'guesses')


if __name__ == '__main__':
    main()
