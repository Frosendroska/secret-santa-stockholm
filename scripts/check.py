"""Проверка логики загадки, равенства условий и порядка показа чертежей."""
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
assert [len(x) for x in (a,p,h,d)]==[2,3,4,23]
assert pages('print-all')==a+p+h
for page in PdfReader(root/'print-all.pdf').pages:
    assert abs(float(page.mediabox.width)-595.28)<.1 and abs(float(page.mediabox.height)-841.89)<.1
for stage in post.stages:
    for owner,s,_ in stage:
        assert p[2].count(norm(s))==1,(owner,s)
for pair in [p,a]:
    assert pair[0].replace('КРАСНЫЕКОЛПАКИ','СИНИЕКОЛПАКИ')==pair[1]
houses,gifts,route=post.solve()
pin=post.code(gifts,route)
assert pin in h[1] and pin not in ''.join(p+a+d)
assert ''.join(map(str,post.ordered(route))) in h[1]
assert 'Реклама,из12' in h[2]
assert all(norm(t) not in ''.join(d+p+h+a) for t in
           ['Три квадрата','Крокодил','Условия сделки','КАРТОЧКИ ТОВАРОВ','ПЕРЕРЫВ','ответ инвесторам'])
for no,title in [(2,'Записка от Лося'),(3,'Красные против Синих'),(4,'Слепой архитектор'),
 (5,'Как будем запоминать?'),(6,'30 секунд'),(7,'Передайте чертёж шёпотом'),(8,'Сверим чертежи'),
 (9,'Ещё один чертёж'),(10,'30 секунд'),(11,'Передайте чертёж шёпотом'),(12,'Сверим чертежи'),
 (13,'Сани у почты'),(14,'Меняемся комнатами'),(15,'Переверни льдину'),(16,'Продайте за миллион'),
 (17,'Как впечатлить капитана'),(18,'Миллион на кону'),(19,'Где это было?'),
 (20,'Снегурочка, первый кадр!'),(21,'Все подарки на месте'),(22,'Дедушка, погоди!'),(23,'С Новым годом')]:
    # В PDF Impress знаки препинания иногда хранятся перед заголовком.
    assert ''.join(c for c in title if c.isalnum()) in ''.join(c for c in d[no-1] if c.isalnum()),no

boards=json.loads(Path('boards.json').read_text())
assert [len(b) for b in boards]==[6,8]
with ZipFile(root.parent/'secret-santa.pptx') as deck:
    assert deck.testzip() is None
    def pictures(no):
        rels=ET.fromstring(deck.read(f'ppt/slides/_rels/slide{no}.xml.rels'))
        names=[posixpath.normpath(posixpath.join('ppt/slides',r.get('Target'))).lstrip('/')
               for r in rels if r.get('Type').endswith('/image')]
        return [deck.read(name) for name in names]
    assert len(pictures(6))==len(pictures(10))==1
    assert pictures(6)==pictures(8)!=pictures(10)==pictures(12)
    assert not pictures(7) and not pictures(11)
    for i,b in enumerate(boards):
        count=len(b)
        assert f'Запомните{count}фигур' in d[5+4*i] and f'из{2*count}' in a[0]
        assert all(t in d[6+4*i] for t in ['60секунд','30секунд','90секунд'])
    for n in range(1,24):
        notes=ET.fromstring(deck.read(f'ppt/notesSlides/notesSlide{n}.xml'))
        assert pin not in ''.join(notes.itertext())
print('Два раунда проверены. Образцы и ответы совпадают, на время шёпота оба поля скрыты.')
print('В показе 23 слайда. Печатный комплект содержит 9 листов А4. У обеих бригад одинаковые условия.')
