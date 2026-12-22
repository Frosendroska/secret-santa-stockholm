"""Проверка логики загадки и совпадения карточек в PDF с текстами условий."""
from pathlib import Path
from pypdf import PdfReader
import post
post.check()
root=Path("output/pdf")
def norm(s):return ''.join(s.split())
def pages(name):return [norm(p.extract_text()) for p in PdfReader(root/(name+'.pdf')).pages]
p=pages('post');h=pages('hosts');a=pages('players');d=pages('secret-santa')
assert [len(x) for x in (a,p,h,d)]==[4,3,4,23]
assert pages('print-all')==a+p+h
for stage in post.stages:
    for owner,s,_ in stage:
        assert p[2].count(norm(s))==1,(owner,s)
assert p[0].replace('КОМАНДАА','КОМАНДАБ')==p[1]
houses,gifts,route=post.solve()
pin=post.code(gifts,route)
assert pin in h[1] and pin not in ''.join(p) and pin not in ''.join(d)
assert ''.join(map(str,post.ordered(route))) in h[1]
assert 'Триквадрата' not in ''.join(d+p+h+a) and 'Крокодил' not in ''.join(d+p+h+a)
for no,title in [(11,'Новогодняя почта'),(12,'Как открыть мешок?'),(14,'Переверни льдину'),(16,'Идея на миллион'),(19,'Где это было?'),(20,'Снегурочка, первый кадр!')]:
    # В PDF Impress знаки препинания иногда хранятся перед заголовком.
    assert ''.join(c for c in title if c.isalnum()) in ''.join(c for c in d[no-1] if c.isalnum()),no
print('PDF и логика совпадают. В презентации и на игровых листах нет кода. Все 11 страниц на месте.')
