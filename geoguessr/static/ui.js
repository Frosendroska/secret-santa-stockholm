const paths = {
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9a2.8 2.8 0 1 1 4.5 2.2Q12 12 12 13.5M12 17v.1"/>',
  full:'<path d="M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  arrow:'<path d="M3 12h17m-7-7 7 7-7 7"/>',
  users:'<circle cx="9" cy="8" r="3.8"/><path d="M2 20v-1a7 5 0 0 1 14 0v1M16 4.5a3.7 3.7 0 0 1 0 7.2M18 14a5 5 0 0 1 4 5v1"/>',
  qr:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h2v3h-2v4m7-7v3m-3 4h3M6.5 6.5h.1m10.9 0h.1m-11 11h.1"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>',
  plus:'<path d="M12 4v16M4 12h16"/>', minus:'<path d="M4 12h16"/>',
  tick:'<path d="m4 12 5 5L20 6"/>',
  pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
  snow:'<path d="M12 2v20M9 4l3 2 3-2M9 20l3-2 3 2M3 7l18 10M3 10l4-1-1-4m15 9-4 1 1 4M3 17 21 7M3 14l4 1-1 4m15-9-4-1 1-4"/>',
  photo:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.6"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
  search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  shuffle:'<path d="M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m5-6q2-3 4-3h3m-3-3 3 3-3 3"/>',
  target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  wifi:'<path d="M2 8a16 16 0 0 1 20 0M5.5 12a11 11 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 20h.1"/>',
  cup:'<path d="M7 3h10v7a5 5 0 0 1-10 0ZM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 3v5m-5 1h10"/>',
  upload:'<path d="M4 15v3q0 2 2 2h12q2 0 2-2v-3M12 4v11m-5-6 5-5 5 5"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>'
}
export const icon = (name, size=21) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`
export const esc = text => String(text).replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch])
export const $ = (sel, scope=document) => scope.querySelector(sel)
export const $$ = (sel, scope=document) => [...scope.querySelectorAll(sel)]
export const main = $('main')
export const modal = $('#modal')
export const fmt = n=>n.toLocaleString('ru-RU')
export const plural = (n, a, b, c) => n%100>=11 && n%100<=14 ? c : n%10===1 ? a : n%10>=2 && n%10<=4 ? b : c
export const km = n=>n == null ? 'Нет ответа' : n < 1 ? fmt(Math.round(n*1000))+' м' : fmt(n<10 ? +n.toFixed(1) : Math.round(n))+' км'
export const point = p => [p.lat, p.lng].map(n=>n.toFixed(5)+'°').join(', ')
export const country = code=>{try {return new Intl.DisplayNames(['ru'],{type:'region'}).of(code)} catch {return code}}
export const button = (action, symbol, label, cls='')=>`<button data-a="${action}" type="button" class="icon ${cls}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`
export const logo = '<div class="logo"><img alt="" src="/static/logo.svg">ФотоМесто</div>'
export function header(game=false) {
  return `<header>${logo}<div class="row"><button class="plain" data-a="help">${icon('help',19)} Как играть</button>${game? '<button class="plain" data-a="quit">Завершить</button>':''}${document.fullscreenEnabled?button('full','full','Во весь экран','square'):''}</div></header>`
}
export function hero(title, line, tag='Новогодняя игра') {
  return `<section class="hero"><div class="kicker">${icon('snow',19)}${tag}</div><h1>${title}</h1><div class="lead">${line}</div></section>`
}
let timeout
export function toast(text, duration=3600) {
  const box = $('#notice')
  box.textContent = text
  box.hidden = false
  clearTimeout(timeout)
  timeout = setTimeout(()=>box.hidden=true, duration)
}
export function dialog(content, cls='') {
  modal.className=cls
  modal.innerHTML = button('close','close','Закрыть','close')+content
  if(!modal.open) modal.showModal()
}
export function confirmBox(title, message, label, fn) {
  dialog(`<h2>${title}</h2><p>${message}</p><div class="actions"><button data-a="close" class="secondary">Отмена</button><button id="confirm" class="primary">${label}</button></div>`)
  $('#confirm').onclick=()=>{modal.close();fn()}
}
export const avatar = (p, size=40) => {
  const color=['#a6dcff','#ffbf9b','#acaaff','#ffdb71','#8fe0cc','#ffaecb','#c8efa8','#dbbbff'][parseInt(p.id.slice(-2),16)%8]
  return `<span class="avatar" style="--av:${size}px;--color:${color}">${esc([...p.name][0].toUpperCase())}</span>`
}
export const friends = `<svg viewBox="0 0 184 86" class="friends" aria-hidden="true">
<defs><path id="spark" fill="#ffda70" d="M0-8Q1 0 6 0Q1 1 0 8Q-1 0-6 0Q-1-1 0-8"/></defs>
<use href="#spark" x="11" y="34"/><use href="#spark" x="158" y="12"/><use href="#spark" x="172" y="68"/>
<g transform="translate(48 46)rotate(-12)"><circle r="30" fill="#ac9ef4"/>
<path d="M-21-5L-22-21L-7-14Q0-17 7-14L22-21L21-5Q27 11 0 23Q-27 11-21-5" fill="#ff975f"/>
<path d="M-21 0Q-10-2 0 12Q10-2 21 0Q22 15 0 23Q-22 15-21 0" fill="#fff1d5"/>
<circle cx="-10" cy="1" r="2.3" fill="#282343"/><circle cx="10" cy="1" r="2.3" fill="#282343"/><path d="M-5 9Q0 5 5 9Q2 17 0 16Q-2 17-5 9" fill="#282343"/></g>
<g transform="translate(136 45)rotate(10)"><circle r="30" fill="#8bd6d6"/>
<path d="M-22 18Q-28-20 0-22Q28-20 22 18Q0 40-22 18" fill="#242544"/>
<path d="M-18 17C-23-8-12-19 0-8C12-19 23-8 18 17Q0 32-18 17" fill="#fff8e4"/>
<circle cx="-9" cy="0" r="2.4" fill="#26223a"/><circle cx="9" cy="0" r="2.4" fill="#26223a"/><path d="M-6 6L0 2 6 6 0 11Z" fill="#ff993d"/></g>
<circle cx="92" cy="45" r="36" fill="#ffd972" stroke="#1b1e36" stroke-width="4"/>
<g transform="translate(92 45) rotate(6)"><circle r="24" fill="#fffbf0"/>
<path fill="#f06465" d="M-22-9Q-19-40 7-36L24-37L13-29Q21-24 21-9Z"/>
<circle cx="22" cy="-35" r="7" fill="#f6f7ff"/>
<rect x="-24" y="-16" width="48" height="10" rx="5" fill="#fff2db"/>
<circle cx="-10" cy="0" r="2.5" fill="#202444"/><circle cx="9" cy="0" r="2.5" fill="#202444"/>
<circle cx="-15" cy="6" r="4" fill="#ffc9b8"/><circle cx="14" cy="6" r="4" fill="#ffc9b8"/>
<path d="M-2 1L11 7-2 9Q-7 5-2 1" fill="#ff8f30"/>
<path d="M-6 12Q0 18 6 12" fill="none" stroke="#27243c" stroke-width="2.5" stroke-linecap="round" stroke-dasharray=".1 4"/>
<path d="M-18 19Q0 27 18 19" fill="none" stroke="#e75560" stroke-width="8" stroke-linecap="round"/></g></svg>`
