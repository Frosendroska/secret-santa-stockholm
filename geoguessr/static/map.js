import {$,esc,icon,button,country,point,km} from './ui.js'

export const mapHTML = (select=false)=>`<div class="geo">
  <div class="map" aria-label="Карта"></div>
  ${select?`<div class="finder"><div class="search">${icon('search',20)}<input type="search" enterkeyhint="search" autocomplete="off" placeholder="Найти город" aria-label="Найти город" maxlength="80"></div><div class="suggestions" hidden></div></div>`:''}
  <div class="zoom">${button('in','plus','Приблизить')}${button('out','minus','Отдалить')}${button('loc','target',select?'К моей точке':'К месту съёмки')}</div>
  <button class="retry" hidden>Карта не загрузилась · Повторить</button>
</div>`
function create(scope, start, zoom) {
  const box = $('.geo',scope)
  const map = L.map($('.map',box),{zoomControl:false, attributionControl:false,worldCopyJump:true,
    minZoom:1,maxZoom:19,zoomSnap:.5,zoomDelta:1, doubleClickZoom:true, maxBounds:[[-85.05,-540],[85.05,540]],maxBoundsViscosity:.85}).setView(start,zoom)
  L.control.attribution({prefix:false}).addTo(map)
  const tiles=L.tileLayer('/tiles/{z}/{x}/{y}.png',{
    maxZoom:19,updateWhenIdle:true,keepBuffer:1,
    attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a>'
  }).addTo(map)
  const retry=$('.retry',box)
  tiles.on('tileerror',()=>retry.hidden=false)
  retry.onclick=()=>{retry.hidden=true; tiles.redraw()}
  $('[data-a=in]',box).onclick=()=>map.zoomIn()
  $('[data-a=out]',box).onclick=()=>map.zoomOut()
  const observer=new ResizeObserver(()=>map.invalidateSize({pan:false}))
  observer.observe(box)
  map.on('unload',()=>observer.disconnect())
  return {map,box,loc:$('[data-a=loc]',box)}
}
const pin = (correct=false)=>L.divIcon({className:'pin',iconSize:[40,50],iconAnchor:[20,48],
  html:`<svg width="40" height="50" viewBox="0 0 40 50"><path d="M20 48Q2 28 2 19a18 18 0 1 1 36 0Q38 28 20 48" stroke="#fff" stroke-width="2.5" fill="${correct?'#ed4056':'#6041ee'}"/><circle cx="20" cy="19" r="7" fill="white"/></svg>`})
const normalized = p=>({lat:Math.min(90,Math.max(-90,p.lat)),lng:L.Util.wrapNum(p.lng,[-180,180])})
function search(box,go) {
  const input=$('input',box), list=$('.suggestions',box)
  let timer, counter=0
  const clear=()=>{clearTimeout(timer); counter++;list.hidden=true}
  function find() {
    clear()
    const seq=counter, q=input.value.trim()
    if(q.length<2)return
    timer=setTimeout(async()=>{
      try{
        const res=await fetch('/api/cities?q='+encodeURIComponent(q))
        if(!res.ok)throw Error()
        const cities=await res.json()
        if(seq!==counter || !box.isConnected)return
        list.replaceChildren()
        if(!cities.length)list.innerHTML='<small>Город не найден. Отметьте место на карте.</small>'
        for(const city of cities){
          const btn=document.createElement('button')
          btn.innerHTML=`${icon('pin',17)}<b>${esc(city.name)}</b><span>${esc(country(city.country))}</span>`
          btn.onclick=()=>{input.blur();input.value='';clear();go(city)}
          list.append(btn)
        }
        list.hidden=false
      }catch{if(seq===counter){list.innerHTML='<small>Поиск недоступен. Выберите точку вручную.</small>';list.hidden=false}}
    },180)
  }
  input.oninput=find
  input.onfocus=find
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!list.hidden){e.preventDefault();$('button',list)?.click()}
    if(e.key==='Escape'){e.preventDefault();clear();input.blur()}
  }
  input.onblur=()=>setTimeout(clear,250)
  list.onmousedown=e=>e.preventDefault()
  return clear
}

export function picker(scope, initial, changed) {
  const {map,box,loc}=create(scope,initial||[30,12],initial?15:1.5)
  let marker
  const select=p=>{
    const v=normalized(p)
    if(!marker){
      marker=L.marker(v,{icon:pin(),draggable:true,autoPan:true,alt:'Моя точка',title:'Моя точка'}).addTo(map)
      marker.on('dragend',()=>select(marker.getLatLng()))
    }
    marker.setLatLng(v)
    loc.disabled=false
    changed(v)
  }
  loc.disabled=!initial
  loc.onclick=()=>marker&&map.setView(marker.getLatLng(),Math.max(14,map.getZoom()))
  const clear=search(box,city=>{
    map.setView(city,12,{animate:false})
    select(city)
  })
  map.on('click',e=>{ if(!$('.suggestions', box).hidden){clear();return} select(e.latlng) })
  if(initial)select(initial)
  return ()=>{clear();map.remove()}
}

export function resultsMap(scope, result, players) {
  const {target,rows}=result
  const {map,loc}=create(scope,target,12)
  const points=[target]
  const targetMarker=L.marker(target,{icon:pin(true),alt:'Место съёмки',title:'Место съёмки',zIndexOffset:1000})
    .addTo(map).bindTooltip('Место съёмки · '+point(target),{direction:'top',offset:[0,-48]})
  loc.onclick=()=>map.setView(target,16)
  const markers=[]
  rows.forEach((row,i)=>{
    if(!row.point)return
    const guess={...row.point}
    // Draw across the date line via the nearest copy of the map.
    guess.lng=target.lng+L.Util.wrapNum(guess.lng-target.lng,[-180,180])
    points.push(guess)
    L.polyline([target,guess],{color:'#5c40bc',weight:2.5,dashArray:'6 7',opacity:.8,interactive:false}).addTo(map)
    const name=players.find(p=>p.id===row.id).name
    markers[i]=L.marker(guess,{icon:L.divIcon({className:'rank-pin',iconSize:[30,30],html:String(i+1)}),alt:name,title:name})
      .addTo(map).bindTooltip(esc(name)+' · '+km(row.km),{direction:'top',offset:[0,-14]})
  })
  const all=()=>map.fitBounds(points,{paddingTopLeft:[32,64],paddingBottomRight:[70,36],maxZoom:17,animate:false})
  all()
  const jump=$('[data-a=target]',scope)
  jump.onclick=()=>{loc.click();targetMarker.openTooltip()}
  $('[data-a=all]',scope).onclick=all
  for(const btn of scope.querySelectorAll('[data-result]')){
    const marker=markers[Number(btn.dataset.result)]
    if(marker)btn.onclick=()=>{map.fitBounds([target,marker.getLatLng()],{padding:[50,65],maxZoom:18,animate:false});marker.openTooltip()}
  }
  return ()=>map.remove()
}
