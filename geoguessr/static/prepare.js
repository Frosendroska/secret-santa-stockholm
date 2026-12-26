import {$,$$,main,modal,header,hero,esc,icon,button,dialog,confirmBox,point,plural} from './ui.js'
import {picker,mapHTML} from './map.js'

let busy=false,errors=[],onlyMissing=false
function filePic(p){
  return `<img src="/api/photo?id=${p.id}" loading="lazy" alt="${esc(p.name)}">`
}
function locationDialog(p,act){
  dialog(`<h2>Где сделано фото?</h2><div class="edit-view"><div>${filePic(p)}</div>${mapHTML(true)}</div>
    <div class="edit-actions"><span id="coords">Нажмите на карту, чтобы поставить метку</span>
      <button class="primary" id="save-location" disabled>Сохранить место ${icon('tick')}</button></div>`,'editor')
  let location
  const save=$('#save-location')
  const destroy=picker(modal,p.lat==null?null:p,chosen=>{
    location=chosen
    $('#coords').textContent=point(chosen)
    save.disabled=false
  })
  modal.addEventListener('close',destroy,{once:true})
  save.onclick=async()=>{
    save.disabled=true
    if(await act('locate',{...location,id:p.id}))modal.close()
    else save.disabled=false
  }
}
function tile(p,i,n) {
  return `<article class="photo ${!p.source?'missing':''}">
    <button class="pic" data-edit="${p.id}">${filePic(p)}<span>${i+1}</span></button>
    <div class="file-title" title="${esc(p.name)}">${esc(p.name)}</div>
    <button class="location" data-edit="${p.id}">${icon(p.source?'pin':'plus',17)} ${p.source==='gps'?'GPS найден':p.source?'Место указано':'Указать место'}</button>
    <div class="tools">${i>0?button('prev','back','Переместить назад'):''}${i<n-1?button('forward','arrow','Переместить вперёд'):''}${button('delete','trash','Убрать из альбома')}</div>
  </article>`
}
export function prepare(s,act,reload) {
  const count=s.photos.length, missing=s.photos.filter(p=>!p.source).length
  if(!missing)onlyMissing=false
  const info=!count?'Добавьте оригиналы фотографий. Игра прочитает координаты из файлов.':
    missing?`Фото без координат — ${missing} из ${count}. Укажите места на карте или уберите эти фото.`:
      s.dirty?'Все места указаны. Сохраните альбом для игры.':'Альбом сохранён на Mac. Теперь можно закрыть редактор и запустить показ.'
  main.innerHTML=header()+hero('Ваш альбом',info,'Подготовка игры')+`
    <input id="files" type="file" accept=".jpeg,.jpg,.heic,.heif,.png,.tiff,.tif,.webp" multiple hidden>
    <div class="error-list" ${errors.length?'':'hidden'}>${errors.map(e=>esc(e)).join('<br>')}</div>
    <div class="progress" hidden></div>
    ${!count?`<section class="drop panel"><div class="drop-icon">${icon('photo',42)}</div><h2>Перетащите фотографии сюда</h2>
      <p>HEIC, JPEG, PNG, WebP или TIFF до 64 МБ каждый</p>
      <button data-a="add" class="primary">${icon('plus')} Выбрать фото</button>
      ${s.published?'<button data-a="restore" class="plain">Вернуть сохранённый альбом</button>':''}</section>`:
      `<div class="bar"><h2>${count} фото</h2>
      <button class="secondary" data-a="add">${icon('plus',18)} Добавить</button>
      ${count>1?button('shuffle','shuffle','Перемешать фотографии','square'):''}
      ${button('clear','trash','Очистить черновик','square')}
      ${missing?`<button data-a="filter" class="secondary">${onlyMissing?'Все фото':'Без GPS · '+missing}</button>`:''}
      <div class="space"></div>${s.dirty && s.published?'<button data-a="restore" class="plain">Отменить правки</button>':''}
      <button class="primary" data-a="publish" ${missing||!s.dirty?'disabled':''}>${icon('tick')}${s.dirty?'Сохранить альбом':'Альбом сохранён'}</button></div>
      <div class="gallery">${s.photos.map((p,i)=>onlyMissing&&p.source?'':tile(p,i,count)).join('')}</div>`}
    <div class="footnote">${icon('info',17)} ${s.dirty?'Черновик сохранён отдельно. Игра увидит изменения после сохранения альбома.':'Фотографии остаются на вашем Mac. Оригиналы не изменяются.'}</div>`
  async function add(files) {
    if(busy||!files.length)return
    busy=true;errors=[];onlyMissing=false
    const progress=$('.progress')
    progress.hidden=false
    for(const b of $$('button',main))b.disabled=true
    let i=0
    try {
      for(const file of files){
        progress.textContent=`Обрабатываем ${++i} из ${files.length} · ${file.name}`
        try{
          if(file.size>64*1024**2)throw Error('Файл больше 64 МБ.')
          const response=await fetch('/api/upload',{method:'POST',headers:{'X-FotoMesto':'1','X-File':encodeURIComponent(file.name)},body:file})
          if(!response.ok)throw Error((await response.json()).error)
        }catch(e){errors.push(file.name+' — '+(e instanceof TypeError?'Не удалось загрузить фото.':e.message))}
      }
    }finally{
      busy=false
      await reload()
      if(errors.length)window.scrollTo(0,0)
    }
  }
  $('#files').onchange=e=>add([...e.target.files])
  document.ondragover=e=>{e.preventDefault();main.classList.add('dragging')}
  document.ondragleave=e=>{if(!e.relatedTarget)main.classList.remove('dragging')}
  document.ondrop=e=>{e.preventDefault();main.classList.remove('dragging');if(!modal.open)add([...e.dataTransfer.files])}
  main.onclick=async e=>{
    const b=e.target.closest('button')
    if(!b||busy)return
    const id=$('[data-edit]',b.closest('article')||main)?.dataset.edit
    const p=s.photos.find(p=>p.id===id)
    if(b.hasAttribute('data-edit'))return locationDialog(p,act)
    switch(b.dataset.a){
      case 'add':$('#files').click();break
      case 'filter':onlyMissing=!onlyMissing;prepare(s,act,reload);break
      case 'shuffle':act('shuffle');break
      case 'delete':act('delete',{id});break
      case 'clear':confirmBox('Очистить черновик?','Оригиналы и последний сохранённый альбом останутся на Mac.','Очистить',()=>act('clear'));break
      case 'restore':confirmBox('Вернуть альбом?','Все правки после последнего сохранения будут отменены.','Вернуть',()=>act('restore'));break
      case 'forward':case 'prev':act('move',{id,forward:b.dataset.a==='forward'});break
      case 'publish':
        if(await act('publish')){
          dialog(`<div class="success">${icon('tick',36)}</div><h2>Всё готово!</h2><p>В игре будет ${count} ${plural(count,'раунд','раунда','раундов')}. Можно закрыть редактор. Для игры на экране 14 откройте <b>«Запустить показ.command»</b> в корне проекта. Для отдельной партии откройте «Играть.command».</p><button class="primary" data-a="close">Понятно</button>`)
        }
    }
  }
}
