"""Собирает автономную страницу. Из внешних программ нужен ffmpeg."""
import base64, json, os, math, subprocess as sp, array
from pathlib import Path
src=Path('show')
out=Path('output/01-show')
out.mkdir(exist_ok=True,parents=True)
def data(mime,raw):
    return 'data:'+mime+';base64,'+base64.b64encode(raw).decode('ascii')
def ff(*args):
    return sp.check_output(['ffmpeg','-loglevel','error','-nostdin',*map(str,args)])
def artwork(name):
    folder=Path(os.environ.get('SANTA_ART','assets'))
    file=folder/(name+'.png')
    if not file.exists():file=Path('assets')/file.name
    return data('image/jpeg',ff('-i',file,'-frames:v',1,'-pix_fmt','yuvj444p','-q:v',3,'-f','mjpeg','pipe:1'))
def voice(i):
    path=src/f'call{i}.mp3'
    raw=array.array('h',ff('-i',path,'-ar',12000,'-ac',1,'-f','s16le','pipe:1'))
    rms=[math.sqrt(sum(v*v for v in raw[j:j+400])/400) for j in range(0,len(raw),400)]
    target=sorted(rms)[int(.96*len(rms))]
    mouth=[max(0,min(255,round(259*(v/target)**.63-8))) for v in rms]
    return dict(lines=json.loads(path.with_suffix('.json').read_text()),envelope=mouth,file=data('audio/mpeg',path.read_bytes()))
def board():
    colors={'К':'#ce2e21','С':'#205ba4','З':'#17734e','Ж':'#f1c000','О':'#f97808','Ф':'#8036b5'}
    paths={'месяц':'M18 -29.5 C-37.5 -35 -37.5 35 18 29.5 C-8 19 -8 -19 18 -29.5Z',
           'круг':'M-26 0a26 26 0 1 1 52 0a26 26 0 1 1 -52 0',
           'квадрат':'M-26 -26h52v52h-52Z','ромб':'M0 -32.5 32.5 0 0 32.5 -32.5 0Z',
           'треугольник':'M0 -32.5 30 24 -30 24Z',
           'крестик':'M0 -11.5 17 -28.5 28.5 -17 11.5 0 28.5 17 17 28.5 0 11.5 -17 28.5 -28.5 17 -11.5 0 -28.5 -17 -17 -28.5Z'}
    svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 402 402" fill="#103744">'
    for n in range(0,401,100):
        svg+=f'<path d="M{n} 0v400M0 {n}h400" stroke="#103744" stroke-width="1.3"/>'
    for row,col,shape,c in json.loads(Path('boards.json').read_text())[0]:
        svg+=f'<g data-cell="{row},{col},{shape},{c}" transform="translate({col*100-50} {row*100-50})"><path fill="{colors[c]}" d="{paths[shape]}"/><text x="44" y="43" font-size="16" text-anchor="end" font-family="Georgia" font-weight="bold">{c}</text></g>'
    return svg+'</svg>'
css=':root{'+''.join('--'+name+':url('+artwork(name)+');' for name in 'stockholm winter sky gifts towel quay studio'.split())+'}'+(src/'style.css').read_text()
for k in 'ab':
    webp=ff('-i','assets/cast-'+k+'.png','-frames:v',1,'-c:v','libwebp','-quality',92,'-f','webp','pipe:1')
    css=css.replace('var(--cast-'+k+')','url('+data('image/webp',webp)+')')
parts={name:(src/(name+'.svg')).read_text() for name in ('lock','key','moose')}
parts.update(js=(src/'app.js').read_text(),css=css,board=board(),voices=json.dumps([voice(1),voice(2)],ensure_ascii=False,separators=(',',':')))
html=(src/'index.html').read_text()
for name,content in parts.items():
    html=html.replace('@@'+name+'@@',content)
assert '@@' not in html
(out/'index.html').write_text(html)
print('HTML',len(html))
