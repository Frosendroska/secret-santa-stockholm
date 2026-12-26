'use strict';
const $=s=>document.querySelector(s), id=s=>document.getElementById(s);
const slides=[...document.querySelectorAll('section')], reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const storageKey='stockholm.santa.v3';
let config={riddle:'',photo:'',url:''},photo='',screenNo=0,timer=0,stopped=0,voice,clip,raf;
try{Object.assign(config, JSON.parse(localStorage.getItem(storageKey)||'{}'))}catch{}
const icon=name=>'<svg><use href="#i-'+name+'"/></svg>';
const set=(key,fn)=>id(key).onclick=fn;
const pad=n=>String(n).padStart(2,'0');
function applySettings(){
  const photoBox=id('hintpic');
  photoBox.replaceChildren();
  $('.hunt').classList.toggle('hasphoto',!!config.photo);
  if(config.photo){
    const pic=new Image();pic.alt='Подсказка Лося';pic.src=config.photo;photoBox.append(pic);
  }else {const key=id('brasskey').firstElementChild.cloneNode(true);key.querySelector('linearGradient').id='hintGold';key.querySelector('[fill]').setAttribute('fill','url(#hintGold)');photoBox.append(key)}
  id('clue').style.fontSize=config.riddle.length>120?'1.9cqw':'';
  id('clue').textContent=config.riddle||(config.photo?'Узнаёте это место?':'Снегурочка, прочитай мою подсказку вслух!');
  const open=id('openGeo');open.hidden=!config.url;id('switchGeo').hidden=!!config.url;
  if(/^https?:\/\//i.test(config.url))open.href=config.url;else open.removeAttribute('href');
}
function preview(){
  const img=id('thumb');img.hidden=!photo;id('clearPhoto').hidden=!photo;
  if(photo)img.src=photo;else img.removeAttribute('src');
}
function prefs(){
  id('riddle').value=config.riddle;id('mapUrl').value=config.url;photo=config.photo;
  preview();id('feedback').textContent='';id('photoFile').value='';id('settings').showModal();
}
set('prefs',prefs);
set('cancel',()=>id('settings').close());
set('clearPhoto',()=>{photo='';id('photoFile').value='';preview()});
set('example',()=>id('riddle').value='Весь день я жду, когда устанет голова.\nПодними меня и загляни туда, где я лежала.');
id('photoFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  const url=URL.createObjectURL(file),img=new Image();id('save').disabled=id('see').disabled=true;
  const box=id('settings');const marker=Symbol();box.selection=marker;
  try{
    img.src=url;await img.decode();
    if(box.selection!==marker||!box.open)return;
    const c=document.createElement('canvas'),s=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));
    c.width=Math.max(1,img.naturalWidth*s);c.height=Math.max(1,img.naturalHeight*s);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);photo=c.toDataURL('image/jpeg',.84);preview();
    id('feedback').textContent='';
  }catch{id('feedback').textContent='Не удалось открыть фото. Попробуйте JPG или PNG.'}
  finally{URL.revokeObjectURL(url);id('save').disabled=id('see').disabled=false}
};
id('settings').onclose=()=>{id('settings').selection=null};
id('form').onsubmit=e=>{
  e.preventDefault();const url=id('mapUrl').value.trim(),riddle=id('riddle').value.trim().replace(/\s*\n\s*/g,'\n');
  if(url&&!/^https?:\/\//i.test(url)){id('feedback').textContent='Адрес должен начинаться с http:// или https://';return}
  if(riddle.split('\n').length>5){id('feedback').textContent='Оставьте до пяти строк, чтобы текст поместился на экране.';return}
  config={url,photo,riddle};applySettings();
  try{localStorage.setItem(storageKey,JSON.stringify(config));id('settings').close();if(e.submitter===id('see'))go(15)}
  catch{id('feedback').textContent='Настройки применены только в этой вкладке. Не перезагружайте страницу. Нажмите Esc для возврата.'}
};
async function fullscreen(){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{alert('Для полного экрана используйте меню браузера.')}
}
set('full',fullscreen);
const builtInGame=document.documentElement.hasAttribute('data-fotomesto');
const photoSlide=$('.geo'),photoIndex=slides.indexOf(photoSlide);
let gameWindow=null;
function photoScreen(scene){
  if(!builtInGame)return;
  const active=scene===photoSlide;
  id('frame').classList.toggle('with-game',active);
  if(!active){
    // State lives on the Mac. Unmounting stops hidden maps and long polling.
    gameWindow?.remove();
    gameWindow=null;
    return;
  }
  if(gameWindow)return;
  gameWindow=document.createElement('iframe');
  gameWindow.title='Где это было? Фотоигра';
  gameWindow.src='/fotomesto';
  gameWindow.id='photoGame';
  photoSlide.append(gameWindow);
}
window.addEventListener('message',e=>{
  if(!gameWindow||screenNo!==photoIndex||e.origin!==location.origin||e.source!==gameWindow.contentWindow)return;
  if(e.data==='fotomesto:continue')go(photoIndex+1);
  if(e.data==='fotomesto:previous')go(photoIndex-1);
  if(e.data==='fotomesto:home')go(0);
  if(e.data==='fotomesto:fullscreen')fullscreen();
  if(e.data==='fotomesto:settings')prefs();
});
if(builtInGame){
  id('externalGame').hidden=true;
  id('showGame').hidden=false;
  id('showGame').onclick=()=>{id('settings').close();go(photoIndex)};
}
function go(n){
  if(n<0||n>=slides.length)return;
  closeCall();clearInterval(timer);clearTimeout(stopped);screenNo=n;
  slides.forEach((s,i)=>s.hidden=i!==n);
  const scene=slides[n];id('frame').classList.toggle('night',scene.classList.contains('dark'));
  photoScreen(scene);
  id('counter').textContent=pad(n+1)+' / '+slides.length;
  id('prev').disabled=n===0;id('next').disabled=n===slides.length-1;
  id('snow').hidden=!(scene.matches('.city,.quay,.hunt,.unlock')&&!reduced);
  document.activeElement?.blur();
  if(scene.matches('.diagram')){
    const end=Date.now()+30000;id('count').textContent='30';
    timer=setInterval(()=>{const t=Math.ceil((end-Date.now())/1000);if(t<=0)go(n+1);else id('count').textContent=t},80);
  }
  if(scene.matches('.unlock')){
    scene.classList.remove('opened');id('lockTitle').textContent='Ключ на месте?';
    id('lockCopy').innerHTML='Приложите бумажный ключ к замку.<br>На счёт три все вместе крикните<br>«Лось, открывай!»';
    id('openLock').textContent='Открыть замок';id('openLock').disabled=false;
  }
}
set('prev',()=>go(screenNo-1));set('next',()=>go(screenNo+1));
set('openLock',()=>{
  const lock=$('.unlock');
  if(lock.matches('.opened')){go(screenNo+1);return}
  lock.classList.add('opened');id('openLock').disabled=true;
  stopped=setTimeout(()=>{id('lockTitle').textContent='Открыто!';id('lockCopy').innerHTML='Снимайте замок с мешка.<br>Пора забирать эликсиры силы!';
    id('openLock').textContent='К наградам';id('openLock').disabled=false},reduced?30:1580)
});
const transform=(n,s)=>id(n).setAttribute('transform',s);
let lastLine=-1;
function animate(){
  if(!voice)return;
  const t=voice.currentTime, p=clip.envelope[Math.floor(t*30)]||0;
  const j=voice.paused?0:p/255;
  if(!reduced){
    const nod=Math.sin(t*2.7),gaze=Math.sin(t*1.65);
    const check=screenNo===0?Math.exp(-((t-3.68)**2)*2.7):0;
    transform('body','translate(0 '+(Math.sin(2*t)*4)+')');
    transform('head','translate('+Math.sin(t*1.4)*7+' '+(6*nod+j*6+check*18)+') rotate('+(2.6*Math.sin(t*1.15)+.85*nod+check*3)+' 500 548)');
    transform('earL','rotate('+(2*nod+Math.pow(Math.sin(2.2*t),14)*8)+' 402 341)');
    transform('earR','rotate('+(-3*nod-Math.pow(Math.cos(1.59*t),20)*9)+' 598 341)');
    transform('brows','translate(0 '+(-j*7+gaze*3-check*12)+')');
    const blink=1-.96*Math.pow(Math.max(0,Math.cos(1.84*t+2)),180);
    transform('eyes','translate(0 '+(351*(1-blink))+') scale(1 '+blink+')');
    transform('gaze','translate('+Math.round(gaze*5)+' '+(nod*3-check*14)+')');
  }
  transform('jaw','translate(0 '+(33*j)+')');
  const w=80-24*j,bot=583+43*j;
  id('mouth').setAttribute('d','M'+(500-w)+' 548 Q500 586 '+(500+w)+' 548 C'+(500+w*.7)+' '+bot+' '+(500-w*.7)+' '+bot+' '+(500-w)+' 548');
  id('tongue').setAttribute('d',j<.34?'':('M470 '+(564+j*37)+' q30 -17 60 0 q-30 20 -60 0'));
  const line=clip.lines.reduce((a,[s],i)=>s<=t?i:a,-1);
  if(line!==lastLine&&!voice.ended){id('caption').textContent=clip.lines[line]?.[1]||'';lastLine=line}
  $('time').textContent=pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
  id('seek').value=t;
  raf=requestAnimationFrame(animate)
}
function buttonState(){
  if(!voice)return;
  id('endCall').hidden=!voice.ended;id('video').classList.toggle('ended',voice.ended);
  const mode=voice.ended?'replay':voice.paused?'play':'pause';
  id('pause').innerHTML=icon(mode);
  id('pause').title=id('pause').ariaLabel=({replay:'Повторить',play:'Продолжить',pause:'Пауза'})[mode];
}
function play(){
  voice.play().catch(e=>{if(voice&&e.name!=='AbortError')id('caption').textContent='Нажмите кнопку воспроизведения для запуска записи.'})
}
function toggle(){if(!voice)return;voice.paused?play():voice.pause()}
function closeCall(){
  cancelAnimationFrame(raf);
  if(voice){voice.pause();voice=null}
  id('conference').hidden=true;id('deck').inert=false;$('footer').inert=false;
}
function answer(){
  if(voice||!slides[screenNo].dataset.call)return;
  clip=voices[slides[screenNo].dataset.call-1];voice=new Audio(clip.file);
  id('conference').hidden=false;id('deck').inert=true;$('footer').inert=true;id('caption').textContent='';lastLine=-1;
  voice.onloadedmetadata=()=>{if(voice)id('seek').max=voice.duration};
  voice.onplay=voice.onpause=voice.onseeked=buttonState;
  voice.onended=()=>{if(!voice)return;buttonState();id('caption').textContent='Звонок завершён'};
  buttonState();play();animate();
}
document.querySelectorAll('.accept').forEach(b=>b.onclick=answer);
set('pause',toggle);set('again',()=>{voice.currentTime=0;lastLine=-1;play()});
set('subs',()=>{id('caption').hidden=!id('caption').hidden;id('subs').setAttribute('aria-pressed',String(!id('caption').hidden))});
set('hangup',()=>go(screenNo+1));set('endCall',()=>go(screenNo+1));
id('seek').oninput=e=>{voice.currentTime=+e.target.value;lastLine=-2};
document.addEventListener('keydown',e=>{
  if(id('settings').open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(e.target===id('seek')&&e.key.startsWith('Arrow'))return;
  if((e.code==='KeyH'||e.code==='Home')&&!voice){e.preventDefault();go(0)}
  if(e.code==='KeyF')fullscreen();
  if(e.code==='KeyS'&&!voice)prefs();
  if(e.key==='Escape'&&voice)closeCall();
  if(e.key==='ArrowRight'||e.key==='PageDown'){
    e.preventDefault();
    if(gameWindow)gameWindow.contentWindow.postMessage('show:advance',location.origin);
    else go(screenNo+1);
  }
  if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();go(screenNo-1)}
  if(e.code==='Space'&&gameWindow){
    e.preventDefault();
    gameWindow.contentWindow.postMessage('show:advance',location.origin);
    return;
  }
  if(e.code==='Space'){e.preventDefault();if(voice)toggle();else if(slides[screenNo].dataset.call)answer();else if(slides[screenNo].matches('.unlock'))id('openLock').click();else go(screenNo+1)}
});
const snow=id('snow'),ctx=snow.getContext('2d');snow.width=1600;snow.height=900;
const flakes=Array.from({length:94},()=>[Math.random()*1600,Math.random()*900,1+Math.random()*2,Math.random()*19]);
function snowfall(ms){
  if(!snow.hidden&&!voice){
    ctx.clearRect(0,0,1600,900);ctx.fillStyle='#fffbec96';
    for(const [x,y,r,k] of flakes){
      ctx.beginPath();ctx.arc(x+Math.sin(k+ms/2000)*14,(y+ms*r/62)%905,r,0,Math.PI*2);ctx.fill()
    }
  }
  requestAnimationFrame(snowfall)
}
applySettings();
function startSlide(){
  if(location.hash==='#rules')return photoIndex-1;
  if(location.hash==='#photo')return photoIndex;
  return 0;
}
go(startSlide());
window.addEventListener('hashchange',()=>go(startSlide()));
if(!reduced)requestAnimationFrame(snowfall);
