"""Игровые правила, приватные подсказки, содержимое встроенных записей и раздатка."""
import base64
import json
import re
from pathlib import Path
from pypdf import PdfReader
import post

def norm(text):
    return ''.join(text.split())

def pages(path):
    pdf=PdfReader(path)
    for page in pdf.pages:
        assert abs(float(page.mediabox.width)-595.28)<.1
        assert abs(float(page.mediabox.height)-841.89)<.1
    return [norm(p.extract_text()) for p in pdf.pages]

post.check()
root=Path("output")
show=root/'01-show'/'index.html'
teams=root/'02-teams'/'teams.pdf'
hosts=root/'03-hosts'/'hosts.pdf'
props=root/'03-hosts'/'lock-and-key.pdf'
t,h,k=map(pages,[teams,hosts,props])
assert [len(x) for x in (t,h,k)]==[4,7,1]
assert 'Вырежьтеключ' in k[0] and 'Вырежьтезамок' in k[0]
html=show.read_text()
screens=re.findall(r'<section .*?</section>',html,re.S)
assert len(screens)==18
assert 'data-call="1"' in screens[0] and 'data-call="2"' in screens[14]
assert [i for i,s in enumerate(screens,1) if 'data-cell' in s]==[5]
for r,col,shape,c in json.loads(Path('boards.json').read_text())[0]:
    assert f'data-cell="{r},{col},{shape},{c}"' in screens[4]
assert len(re.findall('data-cell=',screens[4]))==8
assert 'target="_blank"' in screens[13] and 'id="clue"' in screens[15]
assert 'id="openLock"' in screens[16] and 'эликсиры' in screens[17].lower()
assert 'fetch(' not in html and '@@' not in html
assert html.count('data:image/jpeg;base64,')==8
voices,_=json.JSONDecoder().raw_decode(html.split('const voices=',1)[1])
assert len(voices)==2
for i,clip in enumerate(voices,1):
    assert clip['file'].startswith('data:audio/mpeg;base64,')
    assert base64.b64decode(clip['file'].split(',')[1])==Path(f'show/call{i}.mp3').read_bytes()
    assert all(0<=item<=255 for item in clip['envelope'])
    assert sorted(clip['lines'])==clip['lines']
    assert clip['lines'][-1][0]<len(clip['envelope'])/30
    assert clip['lines']==json.loads(Path(f'show/call{i}.json').read_text())
a,p=t[:1],t[1:]
guests=norm(re.sub(r'(?:image/jpeg|audio/mpeg);base64,[A-Za-z0-9+/=]+','',html))+''.join(t)
cues=json.loads(Path('scripts/host-cues.json').read_text())
assert len(cues)==18
for i,(title,note) in enumerate(cues):
    assert norm(title) in h[5+i//9] and norm(note) in h[5+i//9],title
    assert norm(note) not in guests
for word in ['Секретные бонусы','рекламный слоган','ТОЛЬКО ДЛЯ ЖЮРИ']:
    assert norm(word) in h[4] and norm(word) not in guests
for word in ['Ключ к чертежу','Подсказки и решение','Записки Лося']:
    assert norm(word) not in guests
for stage in post.stages:
    for owner,s,_ in stage:
        assert p[2].count(norm(s))==1,(owner,s)
assert p[0].replace('КРАСНЫЕКОЛПАКИ','СИНИЕКОЛПАКИ')==p[1]
red,blue=a[0].split('СЛЕПОЙАРХИТЕКТОР')[1:]
assert red.replace('КРАСНЫЕКОЛПАКИ','СИНИЕКОЛПАКИ')==blue
houses,gifts,route=post.solve()
pin=post.code(gifts,route)
assert h[1].count(pin)==1 and pin not in guests
assert ''.join(map(str,post.ordered(route))) in h[1]
assert 'Реклама,из12' in h[2] and 'Архитектор,из16' in h[2] and 'Итого,из10очков' in h[2]
assert all(norm(s) not in (guests+''.join(h)).lower() for s in
           ['капитан','второй раунд','раунд 2','из 28','условия сделки','карточки товаров','полночь','23:59'])
print('Проверено 18 экранов, две записи с субтитрами, 12 листов A4 и разделение материалов.')
