"""Проверка логики загадки, равенства условий и порядка показа чертежа."""
import json
import posixpath
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from pypdf import PdfReader
import post

post.check()
root=Path("output/pdf")
def norm(s):return ''.join(s.split())
def pages(name):return [norm(p.extract_text()) for p in PdfReader(root/(name+'.pdf')).pages]
p=pages('post');h=pages('hosts');a=pages('players');d=pages('secret-santa')
assert [len(x) for x in (a,p,h,d)]==[1,3,4,18]
assert pages('print-all')==a+p+h
for page in PdfReader(root/'print-all.pdf').pages:
    assert abs(float(page.mediabox.width)-595.28)<.1 and abs(float(page.mediabox.height)-841.89)<.1
for stage in post.stages:
    for owner,s,_ in stage:
        assert p[2].count(norm(s))==1,(owner,s)
assert p[0].replace('КРАСНЫЕКОЛПАКИ','СИНИЕКОЛПАКИ')==p[1]
red,blue=a[0].split('СЛЕПОЙАРХИТЕКТОР')[1:]
assert red.replace('КРАСНЫЕКОЛПАКИ','СИНИЕКОЛПАКИ')==blue
houses,gifts,route=post.solve()
pin=post.code(gifts,route)
assert h[1].count(pin)==2 and pin not in ''.join(p+a+d)
assert ''.join(map(str,post.ordered(route))) in h[1] and 'Доставленонаостров' in h[1]
assert 'Реклама,из12' in h[2] and 'Архитектор,из16' in h[2]
assert all(norm(t) not in ''.join(d+p+h+a).lower() for t in
           ['капитан','второй раунд','раунд 2','из 28','условия сделки','карточки товаров','перерыв'])
titles=['Тайный Санта','Записка от Лося','Красные против Синих','Слепой архитектор',
 'Как будем запоминать?','30 секунд','От шёпота до чертежа','Сани у почты',
 'Тише. Гномы работают.','Переверни льдину','Продайте за миллион','За что жюри даёт баллы',
 'Миллион на кону','Где это было?','Снегурочка, первый кадр!',
 'Слышите? Тикает!','Полночь вернулась!','С Новым годом']
for no,(title,slide) in enumerate(zip(titles,d),1):
    # В PDF Impress знаки препинания иногда хранятся перед заголовком.
    assert ''.join(c for c in title if c.isalnum()) in ''.join(c for c in slide if c.isalnum()),no
assert '23:59' in d[8] and '00:00' in d[16]
assert 'врекламеиграетвсябригада' in d[10].lower() and 'ДедМорозиСнегурочка' in d[10]
assert 'подар' not in ''.join(d[15:]).lower()

board,=json.loads(Path('boards.json').read_text())
assert len(board)==len({(r,c) for r,c,_,_ in board})==8
assert all(1<=r<=4 and 1<=c<=4 for r,c,_,_ in board)
assert {item[2] for item in board}=={'круг','квадрат','ромб','треугольник','месяц','крестик'}
assert {item[3] for item in board}==set('КСЗЖОФ')
for colour in ['красный','синий','зелёный','жёлтый','оранжевый','фиолетовый']:
    assert all(colour in x for x in (d[5],red,blue,h[2]))
assert 'Запомните8фигур' in d[5] and 'из16' in red and 'Ключкчертежу' in h[2]
assert all(t in d[6] for t in ['60секунд','30секунд','90секунд','16баллов'])
with ZipFile(root.parent/'secret-santa.pptx') as deck:
    assert deck.testzip() is None
    def pictures(no):
        rels=ET.fromstring(deck.read(f'ppt/slides/_rels/slide{no}.xml.rels'))
        names=[posixpath.normpath(posixpath.join('ppt/slides',r.get('Target'))).lstrip('/')
               for r in rels if r.get('Type').endswith('/image')]
        return [deck.read(name) for name in names]
    sample,=pictures(6)
    assert not pictures(7)
    assert [i for i in range(1,19) if sample in pictures(i)]==[6]
    for n in range(1,19):
        notes=ET.fromstring(deck.read(f'ppt/notesSlides/notesSlide{n}.xml'))
        content=''.join(notes.itertext()).lower()
        assert pin not in content and 'капитан' not in content
print('Один раунд. Образец только на слайде 6. На слайде 7 — передача и подсчёт. Шесть цветов, шесть форм, 16 баллов.')
print('В показе 18 слайдов. Публичный печатный комплект содержит 8 листов А4. У обеих бригад одинаковые условия.')
