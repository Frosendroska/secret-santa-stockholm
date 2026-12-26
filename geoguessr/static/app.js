import {$,$$,main,modal,header,hero,esc,icon,button,logo,toast,dialog,confirmBox,avatar,friends,fmt,plural,km,country,point} from './ui.js'
import {picker,mapHTML,resultsMap} from './map.js'
import {prepare} from './prepare.js'
import {inShow,showLobby} from './show.js'

let state, dispose, screen='', sending=false, requestId=0, lastApplied=0
const headers={'X-FotoMesto':'1','X-View':location.pathname==='/play'?'phone':'auto'}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const savedName=()=>{try{return localStorage.getItem('playerName')||''}catch{return ''}}
const player=id=>state.players.find(p=>p.id===id)
const mine=()=>player(state.me)
const rank=()=>[...state.players].sort((a,b)=>b.total-a.total)
const round=()=>`Раунд ${state.index+1} <span>из ${state.count}</span>`
const address=()=>state.link.replace('http://','')
const qr=()=>'<img src="/api/qr" alt="QR-код для входа в игру">'
function update(data,id) {
  // Long polls and POST replies can arrive out of order.
  if(id<lastApplied && data.version<=state.version)return
  lastApplied=Math.max(lastApplied,id)
  $('#offline').hidden=true
  if(state?.version===data.version && state?.me===data.me && state?.role!=='prepare')return
  state=data
  render()
}
async function load(wait=false) {
  const id=++requestId
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),19000)
  try {
    const res=await fetch('/api/state'+(wait?'?after='+state.version:''),{headers,signal:controller.signal})
    if(!res.ok)throw Error()
    update(await res.json(),id)
    return true
  }catch(e){$('#offline').hidden=false;return false}
  finally{clearTimeout(timer)}
}
async function sync() {
  while(true){
    const ok=await load(!!state)
    if(state?.role==='prepare')break
    if(!ok)await delay(1500)
    if(document.hidden)await new Promise(r=>document.addEventListener('visibilitychange',r,{once:true}))
  }
}
async function act(action, extra={}) {
  if(sending)return false
  sending=true
  const id=++requestId
  try{
    const res=await fetch('/api/action',{method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({action,round:state.round,...extra})})
    const data=await res.json()
    if(!res.ok) {toast(data.error);return false}
    update(data,id)
    return true
  }catch{toast('Нет связи с ноутбуком. Проверьте Wi-Fi и повторите.');return false}
  finally{sending=false}
}
function invite(){
  return state.link ? `<section class="panel invite">
    <button class="code" data-a="qr" aria-label="Увеличить QR-код">${qr()}</button>
    <div><h2>Вход в игру</h2>
      <div class="step"><span>1</span>Подключитесь к той же сети Wi-Fi, что и ноутбук.</div>
      <div class="step"><span>2</span>Наведите камеру на QR-код и введите имя.</div>
      <button class="link" data-a="copy">${address()}${icon('copy',17)}</button>
    </div></section>`:`<section class="panel"><h2>Подключите Wi-Fi</h2><p>На ноутбуке нет подключения к локальной сети. Подключитесь к Wi-Fi и заново запустите «Играть.command».</p></section>`
}
function lobby() {
  if(inShow)return showLobby(state)
  const n=state.players.length
  const info=state.count?`${icon('photo',18)} ${state.count} ${plural(state.count,'раунд','раунда','раундов')}<i></i>${icon('target',18)} До 5 000 очков за раунд`:
    `${icon('info',18)} Нет альбома. Сохраните фото в «Подготовить фото.command».`
  main.innerHTML=header()+hero('Где это было?','Угадайте место по общим фотографиям.<br>Чем ближе метка, тем больше очков.')+`
    <div class="lobby">${invite()}
      <section class="panel guests"><h2>${icon('users',25)} Игроки <span class="number">${n}</span></h2>
        ${n?`<div class="roster">${state.players.map(p=>`<div class="person">${avatar(p,32)}<b>${esc(p.name)}</b><button data-a="kick" data-id="${p.id}" class="icon" aria-label="Убрать игрока" title="Убрать из игры">${icon('close',16)}</button></div>`).join('')}</div>`:
        `<div class="waiting">${friends}<b>Ждём друзей<span class="dots">…</span></b></div>`}
      </section>
    </div>
    <div class="bottom"><div class="meta ${!state.count?'alert':''}">${info}</div>
    <button data-a="start" class="primary start">Начать игру ${icon('arrow',24)}</button></div>`
}
function phoneLobby() {
  main.innerHTML=`<div class="phone-lobby">${logo}<div class="postcard"></div>
    ${!mine()? state.phase==='lobby'?`
      <div class="kicker">${icon('snow',18)} Новогодняя игра</div>
      <h1>Где это было?</h1>
      <form id="join">
        <label for="name">Как вас зовут?</label>
        <input id="name" type="text" name="name" placeholder="Ваше имя" autocomplete="given-name" maxlength="20" required value="${esc(savedName())}">
        <button class="primary">Войти в игру ${icon('arrow')}</button>
      </form>`:
      '<h2>Игра уже началась</h2><p>Дождитесь следующей партии. Форма входа откроется автоматически.</p>':
      `<div class="joined">${avatar(mine(),56)}<h2>${esc(mine().name)}, вы в игре!</h2>
      <p>Посмотрите на экран ноутбука. Как только ведущий начнёт игру, здесь откроется карта.</p>
      <div class="meta">${icon('users',19)} Игроков в комнате · ${state.players.length}</div><button class="plain" data-a="leave">Выйти из комнаты</button></div>`}
    <button class="plain how" data-a="help">${icon('help',18)} Как играть</button></div>`
  if($('#join'))$('#join').onsubmit=async e=>{
    e.preventDefault()
    const name=$('#name').value.trim()
    if(await act('join',{name}))try{localStorage.setItem('playerName',name)}catch{}
  }
}
function hostGuess() {
  main.innerHTML=header(true)+`<div class="round-title"><h2>${round()}</h2><div class="meta">${icon('pin',18)} Отметьте место на телефоне</div></div>
    <div class="board"><button class="big-photo" data-a="photo" aria-label="Развернуть фото"><img alt="Фото раунда" src="/api/photo?round=${state.round}"><span>${icon('full')}</span></button>
    <section class="panel tracking"></section></div>`
}
function progress() {
  if(state.role==='host'){
    $('.tracking').innerHTML=`<h3>Ответили <span>${state.answers} из ${state.players.length}</span></h3>
      <div class="meter"><div style="width:${100*state.answers/state.players.length}%"></div></div>
      <div class="tracking-list">${rank().map(p=>`<div>${avatar(p,34)}<b>${esc(p.name)}</b>${p.done?`<span class="done">${icon('tick',18)}</span>`:'<span class="dots">···</span>'}</div>`).join('')}</div>
      <button class="secondary" data-a="reveal">Завершить раунд</button>`
  }else if($('#answered'))$('#answered').textContent=`Ответили ${state.answers} из ${state.players.length}`
}
function phoneGuess() {
  const sent=!!state.guess
  main.innerHTML=`<div class="mobile-round"><div class="phone-head"><b>${round()}</b><span>${fmt(mine().total)} очк.</span></div>
    ${sent?`<div class="sent">${friends}<h2>Ответ принят!</h2><p>Ждём остальных игроков</p><div class="meta" id="answered"></div></div>`:
    `${mapHTML(true)}<div class="phone-action"><div id="hint">Нажмите на карту, чтобы поставить метку</div>
      <button id="submit-guess" class="primary" disabled>Отправить ответ ${icon('arrow')}</button></div>`}
    </div>`
  if(sent)return
  let selected
  const send=$('#submit-guess')
  dispose=picker(main,null,p=>{
    selected=p
    $('#hint').textContent='Метку можно перетащить или поставить заново'
    send.disabled=false
  })
  send.onclick=async()=>{
    send.disabled=true
    if(!await act('guess',selected))send.disabled=false
  }
}
function results() {
  const {target,rows,city}=state.result, host=state.role==='host'
  const title=city&&city.km<100?`${esc(city.name)}, ${esc(country(city.country))}`:point(target)
  const my=rows.find(r=>r.id===state.me)
  main.innerHTML=(host?header(true):'')+`
    <div class="round-title"><h2>${round()}</h2>${host?`<button data-a="photo" class="secondary">${icon('photo',18)} Показать фото</button>`:''}</div>
    <div class="summary"><section class="location-view">${mapHTML()}
      <div class="map-foot"><button data-a="target" title="К месту съёмки">${icon('pin',24)}<span><small>${city&&city.km>7&&city.km<100?'Ближайший город · '+km(city.km):'Место съёмки'}</small><b>${title}</b></span></button><button data-a="all" class="secondary">Все метки</button></div>
    </section>
    <section class="panel standings">
      ${my?`<h3 class="personal">${my.point?'Вы в '+km(my.km)+' от цели':'Нет ответа'} <span>+${fmt(my.points)}</span></h3>`:'<h3>Результаты раунда</h3>'}
      <div class="table"><div class="table-head"><span>Игрок</span><span>До цели</span><span>Очки</span><span>Всего</span></div>
      ${rows.map((r,i)=>{
        const p=player(r.id)
        return `<button data-result="${i}" ${r.point?'':'disabled'} class="score-row ${p.id===state.me?'own':''}"><span><em>${i+1}</em><b>${esc(p.name)}</b></span><span>${km(r.km)}</span><strong>+${fmt(r.points)}</strong><span>${fmt(p.total)}</span></button>`
      }).join('')}</div>
      ${host?`<button data-a="next" class="primary">${state.index+1===state.count?'Показать итоги':'Следующее фото'} ${icon('arrow')}</button>`:'<div class="footnote">Дальше игру продолжит ведущий</div>'}
    </section></div>`
  dispose=resultsMap(main,state.result,state.players)
}
function finalActions() {
  if(inShow)return `<div class="actions centered">
    <button class="primary" data-a="continue">К звонку Лося ${icon('arrow')}</button>
    <button class="plain" data-a="quit">Сыграть ещё</button>
  </div>`
  return '<div class="actions centered"><button class="primary" data-a="reset">Вернуться в комнату '+icon('arrow')+'</button></div>'
}
function final() {
  const host=state.role==='host', people=rank(), winners=people.filter(p=>p.total===people[0].total)
  let place=0
  main.innerHTML=(host?header():logo)+`<div class="finish"><div class="kicker">${icon('cup',22)} Итоги игры</div>
    <h1>${winners.length===1?'Победитель':'Победители'}</h1>
    <div class="champ">${winners.map(p=>esc(p.name)).join(' · ')}</div></div>
    <div class="panel final-list">${people.map((p,i)=>{
      if(!i||people[i-1].total>p.total)place=i+1
      return `<div class="standing ${p.id===state.me?'own':''}"><strong>${place}</strong>${avatar(p,38)}<b>${esc(p.name)}${p.id===state.me?' (вы)':''}</b><span>${fmt(p.total)} очк.</span></div>`
    }).join('')}</div>
    ${host?finalActions():''}`
}
function render() {
  const host=state.role==='host', prep=state.role==='prepare'
  if(prep) {
    document.title='Подготовка фото · ФотоМесто'
    main.className='prepare'
    return prepare(state,act,()=>load(false))
  }
  const phase=!host&&!mine()?'join':state.phase
  const key=[state.role,phase,state.round,state.me,!!state.guess,state.phase==='lobby'].join('/')
  if(screen===key){
    if(phase==='guess')return progress()
    if(phase==='join')return
  }else{
    modal.close()
    window.scrollTo(0,0)
  }
  dispose?.()
  dispose=null
  main.className=state.role+' '+phase
  screen=key
  if(phase==='guess'){
    if(host)hostGuess()
    else phoneGuess()
    progress()
  }else if(phase==='reveal')results()
  else if(phase==='final')final()
  else if(host)lobby()
  else phoneLobby()
}
function help() {
  dialog(`<h2>Как играть</h2>${state.role==='prepare'?'<p>Добавьте оригиналы фотографий. Если геометки нет, нажмите «Указать место» и выберите точку на карте. Сохраните альбом и откройте «Играть.command».</p>':''}
    <ol><li>Подключитесь к одной сети Wi-Fi. Отсканируйте QR-код на ноутбуке и введите имя.</li>
    <li>Рассмотрите фото на большом экране. На телефоне найдите город или приблизьте карту двумя пальцами. Нажмите на нужное место.</li>
    <li>Передвигайте метку, пока не найдёте точку. После отправки ответ изменить нельзя.</li>
    <li>Когда все ответят, появится место съёмки. Нажмите на игрока, чтобы увидеть его метку. Следующий раунд запускает ведущий.</li></ol>
    <p>Чем точнее ответ, тем больше очков. За попадание в радиусе 25 метров — 5 000. За пропуск — 0. Побеждает тот, у кого больше очков за всю игру.</p>
    <button class="primary" data-a="close">Понятно</button>`)
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button[data-a]')
  if(!b)return
  switch(b.dataset.a){
    case 'help':help();break
    case 'close':modal.close();break
    case 'full':
      try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
      catch{toast('Браузер не разрешил полноэкранный режим.')}
      break
    case 'copy':
      try{await navigator.clipboard.writeText(state.link);toast('Ссылка скопирована')}
      catch{dialog('<h2>Ссылка для входа</h2><p>'+esc(state.link)+'</p>')}
      break
    case 'qr':dialog(`${qr()}<h2>${address()}</h2><p>Подключитесь к общей сети Wi-Fi</p>`,'qr-modal');break
    case 'photo':dialog(`<img alt="Фото раунда" src="/api/photo?round=${state.round}">`,'large');break
    case 'kick':confirmBox('Убрать игрока?',esc(player(b.dataset.id).name)+' сможет подключиться снова.','Убрать',()=>act('kick',{id:b.dataset.id}));break
    case 'reveal':confirmBox('Показать ответ сейчас?','Те, кто не успел ответить, получат за этот раунд 0 очков.','Показать ответ',()=>act('reveal'));break
    case 'quit':confirmBox('Завершить игру?','Счёт обнулится, все игроки вернутся в комнату.','Завершить',()=>act('reset'));break
    case 'start':case 'next':case 'reset':case 'leave':act(b.dataset.a)
  }
})
modal.addEventListener('click',e=>{if(e.target===modal&&e.clientX>=0){
  const r=modal.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()
}})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state?.role==='phone')load(false)})
sync()
