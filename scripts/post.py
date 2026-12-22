"""Проверка условий с игровых карточек. Требуется только Python 3.9+."""
from itertools import permutations

people = ('Лось', 'Сова', 'Лиса', 'Гном', 'Тюлень', 'Заяц')
seals = {'Лыжи':7, 'Фонарь':3, 'Чайник':9, 'Коньки':4, 'Барабан':8, 'Вафли':1}
titles = {'А':'Диспетчер', 'Б':'Почтальон', 'В':'Сортировщик', 'Г':'Стажёр'}
# Дом каждого персонажа, адрес посылки или порядковый номер визита.
# В последней группе r[адрес] — номер остановки почтальона.
residents = [
 ('А','Номер дома Совы нечётный.',lambda h:h['Сова']%2==1),
 ('А','Лось живёт левее Зайца.',lambda h:h['Лось']<h['Заяц']),
 ('Б','Тюлень живёт в соседнем доме слева от Лося.',lambda h:h['Тюлень']+1==h['Лось']),
 ('Б','Заяц живёт левее Совы.',lambda h:h['Заяц']<h['Сова']),
 ('В','Тюлень не живёт ни в первом, ни в шестом доме.',lambda h:h['Тюлень'] not in (1,6)),
 ('Г','Между домами Лисы и Зайца ровно два других дома.',lambda h:abs(h['Лиса']-h['Заяц'])==3),
]
gifts = [
 ('А','Фонарь ждут в одном из двух крайних домов.',lambda h,g:g['Фонарь'] in (1,6)),
 ('А','Ни Лиса, ни Гном не заказывали чайник.',lambda h,g:g['Чайник'] not in (h['Лиса'],h['Гном'])),
 ('Б','Коньки ждут в соседнем доме слева от того, где ждут вафли.',lambda h,g:g['Коньки']+1==g['Вафли']),
 ('Б','Между адресами барабана и фонаря ровно два других дома.',lambda h,g:abs(g['Барабан']-g['Фонарь'])==3),
 ('В','Дом получателя лыж левее дома получателя чайника.',lambda h,g:g['Лыжи']<g['Чайник']),
 ('Г','Между адресами чайника и барабана ровно один другой дом.',lambda h,g:abs(g['Чайник']-g['Барабан'])==2),
]
visits = [
 ('А','Первым почтальон навестил Зайца. Последним он навестил Лося.',lambda h,g,r:r[h['Заяц']]==1 and r[h['Лось']]==6),
 ('Б','Сразу после Гнома почтальон зашёл к Тюленю.',lambda h,g,r:r[h['Гном']]+1==r[h['Тюлень']]),
 ('В','Сразу после вафель доставили чайник.',lambda h,g,r:r[g['Вафли']]+1==r[g['Чайник']]),
 ('Г','Коньки доставили позже чайника.',lambda h,g,r:r[g['Чайник']]<r[g['Коньки']]),
]
stages=(residents,gifts,visits)
numbers=tuple(range(1,7))
def arrangements(items):
    return [dict(zip(items,p)) for p in permutations(numbers)]
spaces=tuple(map(arrangements,(people,seals,numbers)))
def matches(i,prev,skip=()):
    return [row for row in spaces[i] if all(test(*prev,row) for k,(owner,_,test) in enumerate(stages[i]) if k not in skip)]
def solve():
    answer=[]
    for i in range(3):
        m=matches(i,answer)
        assert len(m)==1,(i,len(m))
        answer.append(m[0])
    return answer
def ordered(row):
    return tuple(sorted(row,key=row.get))
def code(g,r):
    to_digit={addr:seals[item] for item,addr in g.items()}
    return ''.join(str(to_digit[x]) for x in ordered(r))
def check():
    h,g,r=solve()
    print('Проверено перестановок по этапам:', list(map(len, spaces)))
    print('Жильцы, посылки, маршрут и код:',ordered(h),ordered(g),ordered(r),code(g,r))
    assert ordered(h)==('Лиса','Тюлень','Лось','Заяц','Сова','Гном')
    assert ordered(g)==('Коньки','Вафли','Барабан','Лыжи','Чайник','Фонарь')
    assert ordered(r)==(4,6,2,5,1,3)
    assert code(g,r)=='731948'
    for i,stage in enumerate(stages):
        prev=[h,g,r][:i]
        individual=[len(matches(i,prev,(k,))) for k in range(len(stage))]
        by_owner={owner:len(matches(i,prev,tuple(k for k,(o,_,_) in enumerate(stage) if o==owner))) for owner in titles}
        print('Этап',i+1,'без одной улики:',individual,'без карточки:',by_owner)
        assert min(individual)>1 and min(by_owner.values())>1
    # При неизменных домах и подарках потеря каждого листка уже даёт
    # несколько полностью допустимых маршрутов с разными кодами.
    for owner in titles:
        omitted=[k for k,(o,_,_) in enumerate(visits) if owner==o]
        assert len({code(g,t) for t in matches(2,[h,g],omitted)})>1
    print('Все 16 улик проверены. У каждого этапа ровно один ответ.')
if __name__=='__main__':check()
