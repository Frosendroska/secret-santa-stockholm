'use strict';
const $=s=>document.querySelector(s), id=s=>document.getElementById(s);
const slides=[...document.querySelectorAll('section')], reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const storageKey='stockholm.santa.v4';
const mooseNote=id('clue').textContent;
let config={riddle:mooseNote,photo:'',url:'http://127.0.0.1:8765'},photo='',screenNo=0,timer=0,stopped=0,voice,clip,raf;
try{Object.assign(config, JSON.parse(localStorage.getItem(storageKey)||'{}'))}catch{}
// Старая форма сохраняла встроенную записку даже при смене одного адреса карты.
const previousNote=mooseNote.split('\n');
previousNote.splice(2,2,
  'Тут часто говорят «Я только на одно письмо отвечу».',
  'И через час мы уже знаем, зачем выдры держатся за лапки во сне.'
);
if(!config.photo&&(!config.riddle||config.riddle===previousNote.join('\n')))config.riddle=mooseNote;
const icon=name=>'<svg><use href="#i-'+name+'"/></svg>';
const set=(key,fn)=>id(key).onclick=fn;
const pad=n=>String(n).padStart(2,'0');
function applySettings(){
  const photoBox=id('hintpic');
  photoBox.replaceChildren();
  $('.hunt').classList.toggle('hasphoto',!!config.photo);
  if(config.photo){
    const pic=new Image();pic.alt='Подсказка Лося';pic.src=config.photo;photoBox.append(pic);
  }
  const original=config.riddle===mooseNote&&!config.photo;
  $('.hunt').classList.toggle('letter',original);
  id('clue').style.fontSize=!original&&config.riddle.length>120?'1.9cqw':'';
  id('clue').textContent=config.riddle;
  const open=id('openGeo');open.hidden=!config.url;id('switchGeo').hidden=!!config.url;
  if(/^https?:\/\//i.test(config.url))open.href=config.url;else open.removeAttribute('href');
}
function preview(){
  const img=id('thumb');img.hidden=!photo;id('clearPhoto').hidden=!photo;
  if(photo)img.src=photo;else img.removeAttribute('src');
}
function prefs(){
  if(clockState?.running)runWatch();
  id('riddle').value=config.riddle;id('mapUrl').value=config.url;photo=config.photo;
  preview();id('feedback').textContent='';id('photoFile').value='';id('settings').showModal();
}
set('prefs',prefs);
set('cancel',()=>id('settings').close());
set('clearPhoto',()=>{photo='';id('photoFile').value='';preview()});
set('restoreNote',()=>{photo='';id('photoFile').value='';id('riddle').value=mooseNote;preview()});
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
  if(riddle.split('\n').length>7){id('feedback').textContent='На экране поместится до семи строк.';return}
  config={url,photo,riddle:riddle||(photo?'':mooseNote)};applySettings();
  const saved=config.riddle===mooseNote&&!photo?{url}:config;
  try{localStorage.setItem(storageKey,JSON.stringify(saved));id('settings').close();if(e.submitter===id('see'))go(slides.indexOf($('.hunt')))}
  catch{id('feedback').textContent='Настройки применены только в этой вкладке. Не перезагружайте страницу. Нажмите Esc для возврата.'}
};
async function fullscreen(){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{alert('Для полного экрана используйте меню браузера.')}
}
set('full',fullscreen);
// The labels are deliberately independent of the participants.
const groups=[[5,1,6,2],[3,0,4]];
const inputs=[...document.querySelectorAll('#names input')], nameKey='santa.teamLabels.v1';
let teamLabels=['Красные','Синие'];
try{
  const saved=JSON.parse(localStorage.getItem(nameKey));
  if(Array.isArray(saved)&&saved.length===2&&saved.every(v=>typeof v==='string'&&v.trim()&&v.length<=20)){
    teamLabels=saved;inputs.forEach((v,i)=>v.value=saved[i]);
  }
}catch{}
function elf(n){
  const pic=document.createElement('i');pic.className='elf e'+n;pic.setAttribute('aria-hidden','true');return pic;
}
for(const line of document.querySelectorAll('.lineup'))line.append(...groups[+line.dataset.row].map(elf));
for(const rails of document.querySelectorAll('.rails')){
  for(let i=0;i<2;i++){
    const name=document.createElement('b');name.dataset.team=i;rails.append(name);
  }
}
function labelTeams(){
  for(const name of document.querySelectorAll('[data-team]'))name.textContent=teamLabels[name.dataset.team];
}
labelTeams();
function saveNames(){
  const names=inputs.map(i=>i.value.trim().replace(/\s+/g,' '));
  const invalid=names.findIndex(n=>!n);
  if(invalid>=0||names[0].toLowerCase()===names[1].toLowerCase()){
    const input=inputs[invalid>=0?invalid:1];
    input.setCustomValidity(invalid>=0?'Впишите название команды':'Названия команд должны различаться');
    input.reportValidity();return false;
  }
  teamLabels=names;labelTeams();
  try{localStorage.setItem(nameKey,JSON.stringify(names))}catch{}
  return true;
}
inputs.forEach(i=>i.oninput=()=>inputs.forEach(t=>t.setCustomValidity('')));
id('names').onsubmit=e=>{e.preventDefault();if(saveNames())go(screenNo+1)};
const cast=Array.from({length:7},(_,i)=>elf(i)),startPos=[[15,14],[38,12],[62,12],[85,14],[21,39],[50,41],[79,39]];
id('company').append(...cast);
const finishPos=[[30,14],[47,14],[64,14],[81,14],[38.5,35],[55.5,35],[72.5,35]];
let isMixing=false,sorted=false,activeMix=0;
function position(x,y,angle=0,scale=1){return 'translate('+x+'cqw,'+y+'cqw) translate(-50%,-50%) rotate('+angle+'deg) scale('+scale+')'}
function showCast(done){
  sorted=done;id('sorted').hidden=!done;id('mix').hidden=done;id('sort').classList.toggle('sorted',done);
  id('sortTitle').textContent=done?'Команды готовы!':'Семеро на старте';
  cast.forEach((el,i)=>{const slot=done?groups.flat().indexOf(i):i;
    el.style.transform=position(...(done?finishPos:startPos)[slot],0,done?.9:1);
    el.dataset.slot=slot;
  });
}
showCast(false);
async function mix(){
  if(isMixing||sorted)return;
  isMixing=true;const version=++activeMix;
  id('mix').disabled=true;id('mix').querySelector('span').textContent='Шапка думает…';
  id('sort').classList.add('mixing');
  id('sortTitle').textContent='Держите колпаки!';
  const animations=cast.map((el,i)=>{
    const dest=finishPos[groups.flat().indexOf(i)];
    const frames=[{transform:el.style.transform}];
    for(let n=0;n<=38;n++){
      const a=i/7*2*Math.PI+n*.31;
      frames.push({transform:position(50+31*Math.cos(a),26+14.5*Math.sin(a),Math.sin(a*3)*13,.6+.14*Math.sin(a))});
    }
    frames.push({transform:position(dest[0],dest[1]-1.4,6,.96)},{transform:position(...dest,0,.9)});
    return el.animate(frames,{duration:reduced?0:2860,delay:reduced?0:i*35,fill:'forwards',easing:'cubic-bezier(.39,.04,.36,1)'});
  });
  await Promise.allSettled(animations.map(a=>a.finished));
  if(version!==activeMix)return;
  showCast(true);animations.forEach(a=>a.cancel());isMixing=false;id('sort').classList.remove('mixing');
}
function resetMix(){
  activeMix++;isMixing=false;id('sort').classList.remove('mixing');
  cast.forEach(el=>el.getAnimations().forEach(a=>a.cancel()));
  id('mix').disabled=false;id('mix').querySelector('span').textContent='Перемешать команды';showCast(false);
}
set('mix',mix);set('namesNext',()=>go(screenNo+1));

// Each interval starts only at the host's request.
let clockState=null, soundContext;
for(const scene of document.querySelectorAll('.timed')){
  const pane=document.createElement('div');pane.className='dial';
  pane.innerHTML='<div class="face"><strong></strong><small>До старта</small></div><div class="actions"><button class="action run">Старт</button><button class="reset" title="Сбросить" aria-label="Сбросить таймер">'+icon('replay')+'</button></div>';
  scene.append(pane);pane.querySelector('.run').onclick=runWatch;
  pane.querySelector('.reset').onclick=()=>prepare(scene);
}
function tickBell(){
  const a=soundContext;if(!a||a.state!=='running')return;
  for(let j=0;j<2;j++){
    const o=a.createOscillator(),gain=a.createGain(),t=a.currentTime+.19*j;
    o.frequency.value=880;o.connect(gain);gain.connect(a.destination);
    gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.13,t+.012);
    gain.gain.exponentialRampToValueAtTime(.001,t+.16);o.start(t);o.stop(t+.18);
  }
}
function prepare(scene){
  clearInterval(timer);clockState=null;
  id('board').hidden=true;id('cover').hidden=false;
  if(!scene.dataset.time)return;
  clockState={scene,remaining:+scene.dataset.time*1000,running:false,deadline:0};
  renderWatch();
}
function renderWatch(){
  const {scene,remaining,running}=clockState;
  const secs=Math.max(0,Math.ceil(remaining/1000));
  const face=scene.querySelector('.face');
  face.querySelector('strong').textContent=pad(Math.floor(secs/60))+':'+pad(secs%60);
  face.querySelector('small').textContent=!secs?'Время!':running?'Идёт отсчёт':remaining<scene.dataset.time*1000?'Пауза':'До старта';
  face.style.setProperty('--arc',100*remaining/(scene.dataset.time*1000)+'%');
  scene.classList.toggle('ended',!secs);
  scene.querySelector('.run').textContent=!secs?'Ещё раз':running?'Пауза':remaining<scene.dataset.time*1000?'Продолжить':'Старт';
  if(scene.matches('.diagram')){
    id('board').hidden=!running;id('cover').hidden=running;
    id('cover').textContent=remaining<30000?'Чертёж скрыт':'На экран смотрят только наблюдатели.';
  }
}
function stepWatch(){
  const c=clockState;if(!c?.running)return;
  c.remaining=Math.max(0,c.deadline-Date.now());
  if(!c.remaining){
    c.running=false;clearInterval(timer);tickBell();
    if(c.scene.matches('.diagram')){go(screenNo+1);return}
  }
  renderWatch();
}
function runWatch(){
  const c=clockState;if(!c)return;
  try{soundContext??=new AudioContext();if(soundContext.state==='suspended')soundContext.resume()}catch{}
  if(c.running){
    stepWatch();if(clockState!==c)return;
    clearInterval(timer);c.running=false;
  }else{
    if(!c.remaining)c.remaining=Number(c.scene.dataset.time)*1000;
    c.deadline=Date.now()+c.remaining;c.running=true;timer=setInterval(stepWatch,60);
  }
  renderWatch();
}
function next(){
  const scene=slides[screenNo];
  if(scene.matches('#sort')&&!sorted){mix();return}
  if(scene.matches('.naming')&&!saveNames())return;
  go(screenNo+1);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)stepWatch()});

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
  if(isMixing||n===0)resetMix();
  closeCall();clearInterval(timer);clearTimeout(stopped);
  id('frame').classList.toggle('back',n<screenNo);screenNo=n;
  slides.forEach((s,i)=>s.hidden=i!==n);
  const scene=slides[n];id('frame').classList.toggle('night',scene.classList.contains('dark'));
  photoScreen(scene);
  id('counter').textContent=pad(n+1)+' / '+slides.length;
  id('prev').disabled=n===0;id('next').disabled=n===slides.length-1;
  id('snow').hidden=!(scene.matches('.city,.quay,.hunt,.unlock')&&!reduced);
  document.activeElement?.blur();
  prepare(scene);
  if(scene.matches('.unlock')){
    scene.classList.remove('opened');id('lockTitle').textContent='Ключ на месте?';
    id('lockCopy').innerHTML='Приложите бумажный ключ к замку.<br>На счёт три все вместе крикните<br>«Лось, открывай!»';
    id('openLock').textContent='Открыть замок';id('openLock').disabled=false;
  }
}
set('prev',()=>go(screenNo-1));set('next',next);
set('openLock',()=>{
  const lock=$('.unlock');
  if(lock.matches('.opened')){go(screenNo+1);return}
  lock.classList.add('opened');id('openLock').disabled=true;
  stopped=setTimeout(()=>{id('lockTitle').textContent='Открыто!';id('lockCopy').innerHTML='Снимайте замок с мешка.<br>Пора вручать подарки!';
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
    const final=clip===voices[1],check=final?Math.exp(-((t-9.85)**2)*.52):Math.exp(-((t-3.2)**2)*1.5);
    const looking=final&&t>5&&t<9 ? Math.sin((t-5)*3.2)*12 : 0;
    transform('report','rotate('+(4*Math.sin(2.4*t)+11*check*Math.sin(t*5))+' 915 111)');
    transform('body','translate(0 '+(Math.sin(2*t)*4)+')');
    transform('head','translate('+Math.sin(t*1.4)*7+' '+(6*nod+j*6+check*18)+') rotate('+(2.6*Math.sin(t*1.15)+.85*nod+check*(final?-6:3))+' 500 548)');
    transform('earL','rotate('+(2*nod+Math.pow(Math.sin(2.2*t),14)*8)+' 402 341)');
    transform('earR','rotate('+(-3*nod-Math.pow(Math.cos(1.59*t),20)*9)+' 598 341)');
    transform('brows','translate(0 '+(-j*7+gaze*3-check*12)+')');
    const blink=1-.96*Math.pow(Math.max(0,Math.cos(1.84*t+2)),180);
    transform('eyes','translate(0 '+(351*(1-blink))+') scale(1 '+blink+')');
    transform('gaze','translate('+Math.round(gaze*5+looking+check*(final?15:0))+' '+(nod*3-check*14)+')');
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
  clip=voices[slides[screenNo].dataset.call-1];voice=new Audio(clip.file);id('report').style.display=clip===voices[1]?'':'none';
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
  if(e.target.closest('#names input'))return;
  if(e.target===id('seek')&&e.key.startsWith('Arrow'))return;
  if((e.code==='KeyH'||e.code==='Home')&&!voice){e.preventDefault();go(0)}
  if(e.code==='KeyF')fullscreen();
  if(e.code==='KeyS'&&!voice){e.preventDefault();prefs()}
  if(e.key==='Escape'&&voice)closeCall();
  if(e.key==='ArrowRight'||e.key==='PageDown'){
    e.preventDefault();
    if(gameWindow)gameWindow.contentWindow.postMessage('show:advance',location.origin);
    else next();
  }
  if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();go(screenNo-1)}
  if(e.code==='Space'&&gameWindow){
    e.preventDefault();
    gameWindow.contentWindow.postMessage('show:advance',location.origin);
    return;
  }
  if(e.code==='Space'){e.preventDefault();if(voice)toggle();else if(slides[screenNo].dataset.call)answer();else if(clockState)runWatch();else if(slides[screenNo].matches('.unlock'))id('openLock').click();else next()}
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
id('deck').classList.add('ready');
if(!reduced)requestAnimationFrame(snowfall);
