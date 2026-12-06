# Builds 5 front-page samples from walkables/index.html: same words, different layouts.
# Output: walkables/samples/<n>/index.html (each uses <base href="../../"> so every link and image resolves as on the home page).
import os, re, sys
ROOT = os.path.expanduser('~/Desktop/walkables')
src = open(os.path.join(ROOT, 'index.html')).read()

def cut(a, b, s=src):
    i = s.index(a); j = s.index(b, i) + len(b); return s[i:j]

head = src[:src.index('</head>')]
body_open = cut('<body class="site">', '</div></header>')
hero_top = cut('<div class="top enter">', '</div>\n  </div>')           # headline + lead + buttons + proof
shot = cut('<figure class="shot', '</figure>')
demos = cut('<section class="block" id="demos"', '</div></section>')
how = cut('<section class="block" id="how"', '</div></section>')
client = cut('<section class="block"><div class="wrap">\n  <div class="feat reveal" style="padding:0">', '</div></section>')
cta = cut('<section class="cta">', '</div></section>')
foot = src[src.index('<footer'):]
demo_head = re.search(r'<span class="label">Demos</span><h2[^>]*>(.*?)</h2>', demos, re.S).group(1)
cards = re.findall(r'<div class="copy">(.*?</div>)</div>\s*<div class="pic">(.*?)</div>', demos, re.S)
assert len(cards) == 2, len(cards)
(c_school, p_school), (c_lab, p_lab) = cards
link_school = re.search(r'href="([^"]+)"', p_school).group(1); link_lab = re.search(r'href="([^"]+)"', p_lab).group(1)
AERIAL = './assets/school-aerial.jpg'; LABIMG = './assets/csl-lab.jpg'
img = lambda src_, alt: f'<img src="{src_}" alt="{alt}" width="1600" height="1000" loading="lazy">'

NAMES = ['Demos first', 'Two cards under the headline', 'The school, full screen', 'Warm and editorial', 'One stage, two demos']

def bar(n):
    links = ''.join(f'<a href="samples/{k}/" class="{"on" if k == n else ""}" title="{NAMES[k-1]}">{k}</a>' for k in range(1, 6))
    return f'<div class="sbar"><b>Sample {n}</b><span>{NAMES[n-1]}</span><nav>{links}<a href="./" class="cur" title="The current home page">Now</a></nav></div>'

BASE_CSS = '''
.sbar { position:fixed; left:50%; bottom:16px; transform:translateX(-50%); z-index:90; display:flex; gap:12px; align-items:center; padding:6px 6px 6px 16px; border-radius:999px; background:rgba(20,20,18,.9); color:#fff; font:500 13px/1 var(--sans); box-shadow:0 10px 30px rgba(0,0,0,.3); backdrop-filter:blur(8px); white-space:nowrap; }
.sbar span { opacity:.7; } .sbar nav { display:flex; gap:2px; }
.sbar a { min-width:30px; height:30px; padding:0 8px; display:grid; place-items:center; border-radius:999px; color:#fff; opacity:.75; }
.sbar a:hover { opacity:1; background:rgba(255,255,255,.12); } .sbar a.on { background:#fff; color:#111; opacity:1; } .sbar a.cur { margin-left:6px; border:1px solid rgba(255,255,255,.3); }
@media (max-width:640px) { .sbar span { display:none; } }
.ticks2 { list-style:none; padding:0; margin:4px 0 0; display:grid; gap:9px; }
.ticks2 li { display:grid; grid-template-columns:20px 1fr; gap:10px; font-size:14.5px; line-height:21px; color:var(--mut); } .ticks2 li .i { color:var(--accent); margin-top:2px; }
.dcopy h3 { margin:0; } .dcopy .label { display:block; }
'''
def copy(c):  # a demo's copy with the tick list styled for cards
    return '<div class="dcopy">' + c.replace('<ul>', '<ul class="ticks2">') + '</div>'

def card(c, href, pic, cls='dcard'):
    return f'<article class="{cls} reveal"><a class="img" href="{href}" target="_blank" rel="noopener">{pic}</a><div class="body">{copy(c)}</div></article>'

def page(n, body, css, theme=None):
    h = head.replace('<head>', '<head>\n<base href="../../">', 1)
    h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex">', 1)
    h = re.sub(r'<title>.*?</title>', f'<title>Sample {n} · {NAMES[n-1]} · walkable</title>', h)
    h += f'<style>{BASE_CSS}{css}</style>\n'
    html_open = '<html lang="en"' + (f' data-theme="{theme}"' if theme else '') + '>'
    h = h.replace('<html lang="en">', html_open, 1)
    out = h + '</head>\n' + body_open + '\n<main id="main">\n' + body + '\n</main>\n' + bar(n) + '\n' + foot
    d = os.path.join(ROOT, 'samples', str(n)); os.makedirs(d, exist_ok=True)
    open(os.path.join(d, 'index.html'), 'w').write(out)

hero = lambda extra='': f'<section class="hero {extra}"><div class="wrap">\n  {hero_top}\n</div></section>'
shot_sec = f'<section class="block shotsec"><div class="wrap">{shot}</div></section>'

# 1. Demos first: the two demos straight under the headline, the big screenshot after them
page(1, '\n'.join([hero(), demos.replace('style="margin-top:96px"', 'style="margin-top:24px"', 1).replace('src="./assets/floor-walk.jpg" alt="Inside a kindergarten classroom on the 1st floor"', 'src="./assets/school-aerial.jpg" alt="The kindergarten school building in its street"', 1), shot_sec, how, client, cta]), '''
.shotsec { padding-top:0; padding-bottom:120px; }
''')

# 2. Two cards side by side under the headline
duo = f'<section class="block duosec"><div class="wrap"><span class="label">Demos</span><h2 class="section-title" style="margin:12px 0 28px">{demo_head}</h2><div class="duo">{card(c_school, link_school, img(AERIAL, "The kindergarten school building in its street"))}{card(c_lab, link_lab, img(LABIMG, "Composite Skill Lab in the 360° view"))}</div></div></section>'
DUO_CSS = '''
.duo { display:grid; grid-template-columns:1fr 1fr; gap:24px; }
.dcard { background:var(--surface); border:1px solid var(--line); border-radius:22px; overflow:hidden; display:grid; grid-template-rows:auto 1fr; box-shadow:var(--shadow-1); transition:transform 300ms var(--ease), box-shadow 300ms var(--ease); }
.dcard:hover { transform:translateY(-4px); box-shadow:var(--shadow-3); }
.dcard .img { display:block; aspect-ratio:16/10; overflow:hidden; background:var(--sunk); } .dcard .img img { width:100%; height:100%; object-fit:cover; display:block; transition:transform 900ms var(--ease); }
.dcard:hover .img img { transform:scale(1.03); }
.dcard .body { padding:26px 28px 30px; } .dcard .dcopy { display:grid; gap:12px; align-content:start; }
@media (max-width:860px) { .duo { grid-template-columns:1fr; } }
'''
page(2, '\n'.join([hero(), duo, shot_sec, how, client, cta]), DUO_CSS + '''
.duosec { padding-top:56px; } .shotsec { padding-top:0; padding-bottom:120px; }
''')

# 3. The school building full screen behind the headline; the two demos overlap its bottom edge
bleed = f'''<section class="bleed"><img src="{AERIAL}" alt="The kindergarten school building in its street" width="1600" height="1000"><div class="wrap">
  {hero_top}
</div></section>
<section class="overlap"><div class="wrap"><div class="duo">{card(c_school, link_school, img(AERIAL, "The kindergarten school building in its street"))}{card(c_lab, link_lab, img(LABIMG, "Composite Skill Lab in the 360° view"))}</div></div></section>'''
page(3, '\n'.join([bleed, shot_sec, how, client, cta]), DUO_CSS + '''
.bleed { position:relative; min-height:min(92vh, 860px); display:grid; align-items:end; overflow:hidden; }
.bleed > img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; transform:scale(1.04); animation:drift 24s ease-in-out infinite alternate; }
@keyframes drift { to { transform:scale(1.12) translate(-1.5%, 1%); } }
.bleed::after { content:""; position:absolute; inset:0; background:linear-gradient(180deg, rgba(12,12,10,.05) 0%, rgba(12,12,10,.3) 30%, rgba(12,12,10,.78) 62%, rgba(12,12,10,.94) 100%); }
.bleed .display, .bleed .lead { text-shadow:0 2px 24px rgba(0,0,0,.45); }
.bleed .wrap { position:relative; z-index:1; width:100%; padding-bottom:150px; }
.bleed .top { display:grid; grid-template-columns:1.25fr 1fr; gap:48px; align-items:end; }
.bleed .display { color:#fff; max-width:14ch; } .bleed .display i { color:#a9d8c2; } .bleed .display .arrow { color:#a9d8c2; }
.bleed .lead { color:rgba(255,255,255,.86); } .bleed .proof span { color:rgba(255,255,255,.78); } .bleed .proof .i { color:#a9d8c2; }
.bleed .btn:not(.primary) { background:rgba(255,255,255,.12); color:#fff; border-color:rgba(255,255,255,.28); }
.overlap { position:relative; z-index:2; margin-top:-110px; }
.shotsec { padding-top:96px; padding-bottom:120px; }
@media (max-width:860px) { .bleed::after { background:linear-gradient(180deg, rgba(12,12,10,.1) 0%, rgba(12,12,10,.55) 22%, rgba(12,12,10,.86) 45%, rgba(12,12,10,.95) 100%); } .bleed .top { grid-template-columns:1fr; gap:24px; } .bleed .wrap { padding-bottom:130px; } .overlap { margin-top:-80px; } }
''')

# 4. Warm and editorial: light paper and terracotta, a serif headline centred, the demos as large numbered spreads
spreads = ''.join(f'''<article class="spread reveal{' flip' if k else ''}"><a class="img" href="{href}" target="_blank" rel="noopener">{pic}</a><div class="txt"><span class="num">0{k+1}</span>{copy(c)}</div></article>'''
                  for k, (c, href, pic) in enumerate([(c_school, link_school, img(AERIAL, 'The kindergarten school building in its street')), (c_lab, link_lab, img(LABIMG, 'Composite Skill Lab in the 360° view'))]))
centred = hero_top.replace('<div class="top enter">', '<div class="top enter centred">', 1)
page(4, '\n'.join([f'<section class="hero"><div class="wrap">{centred}</div></section>',
                   f'<section class="block demos4"><div class="wrap"><div class="dh"><span class="label">Demos</span><h2 class="section-title">{demo_head}</h2></div>{spreads}</div></section>',
                   shot_sec, how, client, cta]), '''
:root { --bg:#F4EEE4; --surface:#FBF7F0; --raised:#FFFFFF; --sunk:#ECE3D4; --fg:#2A211A; --mut:#75685A; --faint:#A39584; --line:#E5DACA; --line-2:#D8CAB6; --ink:#2A211A; --ink-fg:#FBF7F0; --accent:#B0533A; --accent-fg:#FFFFFF; --accent-soft:rgba(176,83,58,.12); color-scheme:light; }
body.site { --serif:"Instrument Serif","Iowan Old Style",Georgia,serif; }
body.site .display { font:400 clamp(52px, 8vw, 104px)/.98 var(--serif); letter-spacing:-.015em; }
body.site .section-title { font-family:var(--serif); font-weight:400; letter-spacing:-.01em; }
.hero .top.centred { grid-template-columns:1fr; justify-items:center; text-align:center; gap:28px; padding-top:24px; }
.hero .top.centred .display { max-width:none; } .hero .top.centred .side { justify-items:center; max-width:620px; }
.hero .top.centred .row, .hero .top.centred .proof { justify-content:center; }
.demos4 { padding-top:72px; } .demos4 .dh { text-align:center; display:grid; gap:12px; justify-items:center; margin-bottom:40px; }
.spread { display:grid; grid-template-columns:1.5fr 1fr; gap:56px; align-items:center; padding:36px 0; border-top:1px solid var(--line); }
.spread.flip { grid-template-columns:1fr 1.5fr; } .spread.flip .img { order:2; }
.spread .img { display:block; border-radius:6px; overflow:hidden; box-shadow:var(--shadow-2); aspect-ratio:16/10; } .spread .img img { width:100%; height:100%; object-fit:cover; display:block; transition:transform 900ms var(--ease); } .spread:hover .img img { transform:scale(1.03); }
.spread .num { font:400 64px/1 var(--serif); color:var(--accent); display:block; margin-bottom:12px; }
.spread .dcopy { display:grid; gap:12px; } .spread h3.section-title { font-size:36px !important; line-height:40px !important; }
.shotsec { padding-top:24px; padding-bottom:120px; }
@media (max-width:860px) { .spread, .spread.flip { grid-template-columns:1fr; gap:24px; } .spread.flip .img { order:0; } }
''', theme='light')

# 5. One stage: tabs switch between the two demos in a single large panel
pane = lambda k, c, href, pic: f'<div class="pane{" on" if k == 0 else ""}" data-k="{k}"><a class="img" href="{href}" target="_blank" rel="noopener">{pic}</a><div class="body">{copy(c)}</div></div>'
tab = lambda k, name, sub: f'<button class="{"on" if k == 0 else ""}" data-k="{k}"><b>{name}</b><small>{sub}</small><i class="bar"></i></button>'
stage = f'''<section class="block stagesec"><div class="wrap"><div class="stage reveal">
  <div class="tabs" role="tablist">{tab(0, "Kindergarten school, 5 floors", "Full 3D walkthrough")}{tab(1, "Composite Skill Lab", "360° view, deep zoom")}</div>
  {pane(0, c_school, link_school, img(AERIAL, "The kindergarten school building in its street"))}{pane(1, c_lab, link_lab, img(LABIMG, "Composite Skill Lab in the 360° view"))}
</div></div></section>
<script>
(() => {{
  const st = document.querySelector('.stage'), tabs = [...st.querySelectorAll('.tabs button')], panes = [...st.querySelectorAll('.pane')];
  let k = 0, auto = true, t0 = performance.now();
  const show = (n) => {{ k = n; tabs.forEach((b, i) => b.classList.toggle('on', i === n)); panes.forEach((p, i) => p.classList.toggle('on', i === n)); t0 = performance.now(); }};
  tabs.forEach((b, i) => b.addEventListener('click', () => {{ auto = false; st.classList.add('held'); show(i); }}));
  const tick = (now) => {{ if (auto) {{ const p = Math.min(1, (now - t0) / 7000); tabs[k].querySelector('.bar').style.transform = `scaleX(${{p}})`; if (p >= 1) show((k + 1) % tabs.length); requestAnimationFrame(tick); }} }};
  requestAnimationFrame(tick);
}})();
</script>'''
page(5, '\n'.join([hero(), stage, how, shot_sec, client, cta]), '''
.stagesec { padding-top:48px; }
.stage { border-radius:26px; overflow:hidden; background:var(--surface); border:1px solid var(--line); box-shadow:var(--shadow-2); }
.stage .tabs { display:grid; grid-template-columns:1fr 1fr; gap:6px; padding:8px; border-bottom:1px solid var(--line); }
.stage .tabs button { min-width:0; position:relative; overflow:hidden; text-align:left; padding:14px 18px; border-radius:16px; background:none; border:0; cursor:pointer; color:var(--mut); font:inherit; }
.stage .tabs button b { display:block; font:600 15px/20px var(--sans); color:inherit; } .stage .tabs button small { display:block; font-size:12.5px; color:var(--faint); margin-top:2px; }
.stage .tabs button.on { background:var(--raised); color:var(--fg); box-shadow:var(--shadow-1); }
.stage .tabs .bar { position:absolute; left:18px; right:18px; bottom:6px; height:2px; border-radius:1px; background:var(--accent); transform:scaleX(0); transform-origin:left; }
.stage .tabs button:not(.on) .bar, .stage.held .bar { display:none; }
.stage .pane { display:none; grid-template-columns:1.45fr 1fr; } .stage .pane.on { display:grid; animation:fadein 500ms var(--ease); }
@keyframes fadein { from { opacity:0; transform:translateY(6px); } }
.stage .pane .img { display:block; aspect-ratio:16/10; overflow:hidden; background:var(--sunk); } .stage .pane .img img { width:100%; height:100%; object-fit:cover; display:block; }
.stage .pane .body { padding:36px; display:grid; align-content:center; } .stage .dcopy { display:grid; gap:12px; }
.shotsec { padding-top:24px; padding-bottom:120px; }
@media (max-width:860px) { .stage .pane { grid-template-columns:1fr; } .stage .pane .body { padding:24px; } .stage .tabs button { padding:10px 12px 18px; min-width:0; white-space:normal; height:auto; } .stage .tabs button b { font-size:14px; line-height:18px; } .stage .tabs button small { display:none; } .stage .tabs .bar { left:12px; right:12px; } }
''')
print('built', [os.path.join('samples', str(n)) for n in range(1, 6)])
