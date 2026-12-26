import {$,esc,icon,avatar,main,modal} from './ui.js'

export const inShow = window.parent !== window && location.pathname === '/fotomesto'
const tellShow = command => window.parent.postMessage('fotomesto:'+command, location.origin)

// Keep keyboard controls inside the map and modals, but let the presenter
// advance the game from either side of the frame with a slide clicker.
if (inShow) {
  document.body.classList.add('in-show')
  function advance() {
    if (modal.open) return
    const action = $('[data-a=start], [data-a=next], [data-a=continue]', main)
    if (action) action.click()
  }
  window.addEventListener('message', e => {
    if (e.source === parent && e.origin === location.origin && e.data === 'show:advance') advance()
  })
  document.addEventListener('keydown', e => {
    if (modal.open || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.target.closest('input,textarea,.leaflet-container')) return
    if (e.code === 'Space' && e.target.closest('button')) return
    const command = {ArrowLeft:'previous',PageUp:'previous',KeyF:'fullscreen',KeyS:'settings',KeyH:'home',Home:'home'}[e.code]
    if (command) {
      e.preventDefault()
      tellShow(command)
    } else if (['Space','ArrowRight','PageDown'].includes(e.code)) {
      e.preventDefault()
      advance()
    }
  })
  main.addEventListener('click', e => {
    if (e.target.closest('[data-a=continue]')) tellShow('continue')
  })
}

export function showLobby(state) {
  const count = state.players.length
  const ready = state.count && count && state.link
  const guests = state.players.map(p => `
    <div class="person">${avatar(p,32)}<b>${esc(p.name)}</b>
      <button data-a="kick" data-id="${p.id}" class="icon" aria-label="Убрать игрока ${esc(p.name)}">${icon('close',16)}</button>
    </div>`).join('')
  main.innerHTML = `
    <div class="welcome">
      <div class="eyebrow">05 / География</div>
      <h1>Где это было?</h1>
      <p>Подключитесь к общей сети Wi-Fi. Наведите камеру телефона на QR-код и введите своё имя.</p>
      <div class="guest-count">${icon('users',23)} Игроки <b>${count}</b>
        ${state.count ? '<span>·</span>'+state.count+' фото' : ''}</div>
      <div class="roster">${guests || '<span>Ждём первых игроков…</span>'}</div>
      <div class="show-actions">
        <button data-a="start" class="primary" ${ready?'':'disabled'}>Начать игру ${icon('arrow',24)}</button>
        <button data-a="help" class="plain">${icon('help',19)} Как играть</button>
      </div>
      ${state.count?'':'<p class="album-note">Сохраните альбом через «Подготовить фото.command».</p>'}
    </div>
    <div class="scan">${state.link ? `
      <button class="code" data-a="qr" aria-label="Увеличить QR-код">
        <img src="/api/qr" alt="QR-код для входа в игру">
      </button>
      <button class="link" data-a="copy" aria-label="Скопировать адрес">${esc(state.link.replace('http://',''))}${icon('copy',18)}</button>` :
      '<p>Подключите Mac к Wi-Fi и снова откройте «Запустить показ.command».</p>'}</div>`
}
