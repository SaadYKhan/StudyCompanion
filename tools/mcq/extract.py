# Crop each Section A multiple choice question from an official Pearson question paper, exactly as printed,
# and read the answer from its mark scheme (the answer letter only: nothing else from the mark scheme is kept).
# Usage: extract.py <que.pdf> <rms.pdf> <slug> <outdir>
# Writes <slug>-q<N>[part].png (and a -stem.png shared by a question's parts) and <slug>.json:
# [{q, img: [files], w, h: [heights], key, text}] where text is the question's words, for the tutor.
import sys, re, json, os
import pymupdf as fitz
from PIL import Image
que, rms, key, out = sys.argv[1:5]
os.makedirs(out, exist_ok=True)
d = fitz.open(que)
X0, X1, TOP, BOT = 37, 556, 48, 792          # content box (pt): leaves out the side margins (and their rules) and the page footer
ZOOM = 3                                      # 216 dpi
FULL = round((556 - 37) * ZOOM)               # the paper's content width in px: the page shows each image at w/FULL of its width

def lines(pn):
    out = []
    for b in d[pn].get_text('dict')['blocks']:
        if b.get('type') != 0: continue
        for l in b['lines']:
            t = re.sub(r'[\u00a0\u2009\u202f]', ' ', ''.join(s['text'] for s in l['spans'])).strip()
            if t: out.append((l['bbox'], t))
    return out

# 1. find question starts, part starts and totals across the Section A pages
marks, end_sec = [], None
for pn in range(1, d.page_count):
    for (x0, y0, x1, y1), t in lines(pn):
        if 'TOTAL FOR SECTION A' in t.upper(): end_sec = (pn, y0); break
        m = re.match(r'^(\d{1,2})\t', t)
        if m and x0 < 48: marks.append(('q', int(m.group(1)), pn, y0)); continue
        m = re.match(r'^\(([a-z])\)\t', t)
        if m and 52 < x0 < 72: marks.append(('p', m.group(1), pn, y0)); continue
        m = re.match(r'^\(Total for Question (\d+) = (\d+) marks?\)', t)
        if m: marks.append(('t', int(m.group(1)), pn, y0))
    if end_sec: break
assert end_sec, 'no end of Section A'

def crop(pn, ya, yb):
    clip = fitz.Rect(X0, ya, X1, yb)
    pix = d[pn].get_pixmap(matrix=fitz.Matrix(ZOOM, ZOOM), clip=clip, colorspace=fitz.csGRAY, alpha=False)
    return Image.frombytes('L', (pix.width, pix.height), pix.samples)

def span(a, b):
    """Image of everything from position a=(page,y) to b=(page,y), across a page break if needed."""
    (pa, ya), (pb, yb) = a, b
    if pa == pb: return [crop(pa, ya, yb)]
    ims = [crop(pa, ya, BOT)]
    for p in range(pa + 1, pb): ims.append(crop(p, TOP, BOT))
    ims.append(crop(pb, TOP, yb)); return ims

def text_of(a, b):
    (pa, ya), (pb, yb) = a, b
    parts = []
    for p in range(pa, pb + 1):
        y0 = ya if p == pa else TOP; y1 = yb if p == pb else BOT
        t = d[p].get_text('text', clip=fitz.Rect(X0, y0, X1, y1))
        parts.append(t)
    t = re.sub(r'[\u00a0\u2009\u202f]', ' ', '\n'.join(parts))
    t = re.sub(r'[ \t]+', ' ', t); t = re.sub(r'\n\s*\n+', '\n', t)
    return t.strip()

def trim_v(im):
    """Trim blank rows at the top and bottom."""
    import numpy as np
    a = np.asarray(im); rows = np.where((a < 200).any(axis=1))[0]
    if not len(rows): return im
    return im.crop((0, max(0, rows[0] - 12), im.width, min(im.height, rows[-1] + 14)))

def trim_r(im):
    """Trim blank space on the right. The left edge stays where it is on the page, so on a wide screen every question
    keeps the page's scale (the page shows each at width/FULL of the paper's width); a phone can fill its width instead."""
    import numpy as np
    a = np.asarray(im); cols = np.where((a < 200).any(axis=0))[0]
    return im if not len(cols) else im.crop((0, 0, min(im.width, cols[-1] + 24), im.height))

def stack(ims):
    ims = [trim_v(i) for i in ims]
    if len(ims) > 1:   # one image across a page break: as wide as its widest part
        w = max(trim_r(i).width for i in ims); ims = [i.crop((0, 0, w, i.height)) for i in ims]
    h = sum(i.height for i in ims) + 24 * (len(ims) - 1)
    o = Image.new('L', (ims[0].width, h), 255); y = 0
    for i in ims: o.paste(i, (0, y)); y += i.height + 24
    return o

def save(im, name):
    im = im.quantize(colors=16) if im.mode == 'L' else im   # grey line art: 16 levels is plenty, and tiny
    p = os.path.join(out, name); im.save(p, optimize=True); return os.path.getsize(p)

# 2. group into questions: start, parts, total
qs, cur = [], None
for kind, v, pn, y in marks:
    if kind == 'q': cur = {'n': v, 'start': (pn, y), 'parts': [], 'end': None}; qs.append(cur)
    elif kind == 'p' and cur: cur['parts'].append((v, (pn, y)))
    elif kind == 't' and cur and v == cur['n']: cur['end'] = (pn, y)
items = []
for q in qs:
    assert q['end'], f"Q{q['n']}: no total line"
    if not q['parts']:
        im = trim_r(stack(span((q['start'][0], q['start'][1] - 5), (q['end'][0], q['end'][1] - 3))))
        name = f"{key}-q{q['n']}.png"; sz = save(im, name)
        items.append({'q': f"Q{q['n']}", 'img': [name], 'full': FULL, 'w': [im.width], 'h': [im.height], 'bytes': sz,
                      'text': text_of((q['start'][0], q['start'][1] - 5), (q['end'][0], q['end'][1] - 3))})
    else:
        stem = trim_r(stack(span((q['start'][0], q['start'][1] - 5), (q['parts'][0][1][0], q['parts'][0][1][1] - 3))))
        sname = f"{key}-q{q['n']}-stem.png"; save(stem, sname)
        bounds = [p[1] for p in q['parts'][1:]] + [q['end']]
        for (letter, pos), nxt in zip(q['parts'], bounds):
            im = trim_r(stack(span((pos[0], pos[1] - 5), (nxt[0], nxt[1] - 3))))
            name = f"{key}-q{q['n']}{letter}.png"; sz = save(im, name)
            items.append({'q': f"Q{q['n']}({letter})", 'img': [sname, name], 'full': FULL, 'w': [stem.width, im.width], 'h': [stem.height, im.height], 'bytes': sz,
                          'text': text_of((q['start'][0], q['start'][1] - 5), (q['parts'][0][1][0], q['parts'][0][1][1] - 3)) + '\n' + text_of((pos[0], pos[1] - 5), (nxt[0], nxt[1] - 3))})

# 3. the answers from the mark scheme
m = fitz.open(rms); t = re.sub(r'[\u00a0\u2009\u202f]', ' ', '\n'.join(m[i].get_text() for i in range(m.page_count)))
keyd = {}
for mm in re.finditer(r'\n\s*(\d{1,2})\s*(\(\s*[a-z]\s*\))?\s*\n\s*(?:The (?:only )?correct answer is ([A-D])\b|([A-D]) is the correct answer)', t):
    qn = 'Q' + mm.group(1) + (('(' + mm.group(2).strip('() ') + ')') if mm.group(2) else '')
    keyd.setdefault(qn, mm.group(3) or mm.group(4))
for it in items: it['key'] = keyd.get(it['q'])
json.dump(items, open(os.path.join(out, key + '.json'), 'w'), indent=1)
print(key, len(items), 'items;', 'keys found', sum(1 for i in items if i['key']), '; sizes KB', sorted(round(i['bytes'] / 1024) for i in items)[-3:], '; missing', [i['q'] for i in items if not i['key']])
