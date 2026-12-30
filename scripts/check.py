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
assert [len(x) for x in (t,h,k)]==[4,8,1]
assert 'Вырежьтеключ' in k[0] and 'Вырежьтезамок' in k[0]
html=show.read_text()
screens=re.findall(r'<section .*?</section>',html,re.S)
assert len(screens)==28
assert 'data-call="1"' in screens[0] and 'data-call="2"' in screens[24]
assert [i for i,s in enumerate(screens,1) if 'data-cell' in s]==[7]
for r,col,shape,c in json.loads(Path('boards.json').read_text())[0]:
    assert f'data-cell="{r},{col},{shape},{c}"' in screens[6]
assert len(re.findall('data-cell=',screens[6]))==8
assert 'target="_blank"' in screens[23] and 'id="clue"' in screens[25]
note=re.search(r'<p id="clue">([^<]+)</p>',screens[25]).group(1).splitlines()
assert len(note)==7 and all(note)
assert 'id="openLock"' in screens[26] and 'подар' not in screens[0].lower() and 'наград' in screens[27].lower()
assert '60секунд' in t[0] and '90секунд' not in t[0]
assert 'gameWindow.src=\'/fotomesto\'' in html and 'fotomesto:continue' in html and 'id="showGame"' in html
assert 'fetch(' not in html and '@@' not in html
assert html.count('data:image/jpeg;base64,')==7 and html.count('data:image/webp;base64,')==2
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
guests=norm(re.sub(r'(?:image/jpeg|image/webp|audio/mpeg);base64,[A-Za-z0-9+/=]+','',html))+''.join(t)
cues=json.loads(Path('scripts/host-cues.json').read_text())
assert len(cues)==28
for i,(title,note) in enumerate(cues):
    assert norm(title) in h[5+(i>=10)+(i>=19)] and norm(note) in h[5+(i>=10)+(i>=19)],title
    assert norm(note) not in guests
for word in ['ТОЛЬКО ДЛЯ ЖЮРИ','Всего из 10','Ещё один за сцену']:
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
assert 'Реклама,из10' in h[2] and 'Архитектор,из16' in h[2] and 'Итого,из8очков' in h[2]
assert all(norm(s) not in (guests+''.join(h)).lower() for s in
           ['капитан','второй раунд','раунд 2','условия сделки','карточки товаров','полночь','23:59'])
assert 'groups=[[5,1,6,2],[3,0,4]]' in html
assert [int(t) for t in re.findall(r'data-time="(\d+)"',html)]==[120,30,60,60,60,600,180,180]
assert len([s for s in screens if 'class="dark sky chapter"' in s])==5
assert 'подар' not in json.dumps(voices[0]['lines'],ensure_ascii=False).lower().replace('настоящие подарки','')
assert 'Дед Мороз' in voices[1]['lines'][-1][1]
assert any('с нижнего края' in line for _,line in voices[1]['lines'])
assert not any(k in (guests+''.join(h)).lower() for k in ['эликсир','элексир','боевойклич','секретныебонусы'])
packet=pages(root/'Печать.pdf')
assert packet[:13]==t+h+k
assert packet[13:]==[t[0],*h[5:8],t[3]]
print('Проверено 28 экранов, восемь таймеров, две записи с субтитрами, 18 листов A4 и разделение материалов.')
