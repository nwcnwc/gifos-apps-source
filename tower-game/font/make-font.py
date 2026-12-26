# Cuts the game font down to the characters the game draws with it.
# Source: https://github.com/google/fonts/tree/main/ofl/fredoka (SIL OFL 1.1, see OFL.txt)
# Needs fontTools:  python3 make-font.py 'Fredoka[wdth,wght].ttf' tower-font.woff
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset
CHARS = "0123456789%Error"
f = TTFont(sys.argv[1])
f = instancer.instantiateVariableFont(f, {"wght": 700, "wdth": 100}, updateFontNames=True)
o = subset.Options()
o.flavor = "woff"
o.name_IDs = ["*"]
o.layout_features = ["kern", "tnum"]
s = subset.Subsetter(o)
s.populate(text=CHARS)
s.subset(f)
f.flavor = "woff"
f.save(sys.argv[2])
g = TTFont(sys.argv[2])
cmap = g.getBestCmap()
print("missing:", [c for c in CHARS if ord(c) not in cmap])
for r in g["name"].names:
    if r.nameID in (0, 1, 2, 4, 13, 14) and r.platformID == 3: print(r.nameID, r.toUnicode())
