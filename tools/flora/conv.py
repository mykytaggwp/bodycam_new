import json,glob,os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(); g.on('console',lambda m:print('C',m.text[:200])); g.on('pageerror',lambda e:print('E',e)); g.goto('http://127.0.0.1:8111/lab/fbx/conv.html'); g.wait_for_function('window.ok')
    for f in sorted(glob.glob('*.fbx')):
        r=g.evaluate('n=>conv(n)',f); json.dump(r,open(f[:-4]+'.json','w'))
        for m in r: print(f,m['name'],m['tris'],m['groups'],m['min'],m['max'],[len(q['p'])//3 for q in m['geo']])
    b.close()
