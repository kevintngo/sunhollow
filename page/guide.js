'use strict'

const ISLANDS = {
  commons: { title: "Jacaranda Commons", paint: '#8a5ce0', about: "A spring morning of market stalls, music on the square and a tram gliding over the orchard." },
  courts: { title: "Home Turf", paint: '#1f9a6a', about: "Sprinters circle a five-a-side match below a rooftop basketball court and a towering climbing wall." },
  tulip: { title: "Tulip Polder", paint: '#e8502a', about: "Windmills turn over ribbons of tulips while a flower barge slips under the drawbridge." },
  lido: { title: "High Dive Lido", paint: '#1fb5c9', about: "Divers leap from a sculpted tower and riders shoot down the flume at a busy open-air pool." },
  hillside: { title: "Marigold Hill", paint: '#f09a1a', about: "Painted houses climb beside a mosaic stair and a wooden funicular while neighbors dance salsa below." },
  dyeworks: { title: "Indigo Vats", paint: '#3f45c0', about: "Great lengths of dyed cloth rise on a timber tower above terraces of indigo and saffron vats." },
  savanna: { title: "Baobab Reach", paint: '#d99a2b', about: "Elephants bathe and herds roam below a giant baobab while drums play outside a thatched lodge." },
  caldera: { title: "Cobalt Steps", paint: '#2456cc', about: "Whitewashed houses and cobalt domes tumble down a cliff to a busy promenade and a sea pool." },
  carnival: { title: "Solstice Fair", paint: '#f0a80a', about: "A midsummer fair where a giant sun wheel turns above a carousel, a brass band and dancing crowds." },
  grove: { title: "Mango Hollow", paint: '#2f9a4a', about: "Bananas ride a cableway to a bamboo packing hall while mangoes tumble down the chute." },
  altiplano: { title: "Crimson Heights", paint: '#c8203a', about: "Cable cars climb over crimson quinoa terraces while dancers whirl in an Andean market square." },
  makers: { title: "Mustard Works", paint: '#d9a020', about: "A cutaway makers' hall of carpentry, printing and seed drawers beside a wind-driven granary tower." },
  oasis: { title: "Sunwell Oasis", paint: '#e07a50', about: "A camel caravan crosses the sand below a jade spring, adobe terraces and a sun-crowned tower." },
  geyser: { title: "Cinder Springs", paint: '#0fa9c4', about: "A geyser erupts over turquoise terraces where bathers play ball and a ropeway hauls eggs up to cook." },
  vineyard: { title: "Vintage Terraces", paint: '#8a1638', about: "Harvest day on steep wine terraces, where treaders stomp in step and the great press turns." },
  farm: { title: "Kite Meadow Farm", paint: '#c9a227', about: "Lunch under the oak while great wind kites sweep over the pasture and the harvest cart rolls by." },
  gorge: { title: "Emberfall Gorge", paint: '#e8501e', about: "A waterfall turns the cider mill on harvest day, among blazing maples, apple sorters and sack races." },
  sakura: { title: "Blossom Vale", paint: '#eb458c', about: "Drums and dancers fill a cherry valley where rice is planted below a solar pagoda." }
}

;(() => {
  const nav = document.getElementById('guide')
  const list = nav.querySelector('ol')
  const caption = document.getElementById('caption')
  const title = caption.querySelector('h2')
  const about = caption.querySelector('p')
  const all = nav.querySelector('#all')
  const buttons = new Map()
  let names = [], shown

  const known = name => ISLANDS[name] ?? { title: name, paint: '#7a8a6a', about: '' }

  function build() {
    names = city.islands()
    list.replaceChildren()
    buttons.clear()
    names.forEach((name, i) => {
      const info = known(name)
      const item = document.createElement('li')
      const b = document.createElement('button')
      b.type = 'button'
      b.style.setProperty('--paint', info.paint)
      b.style.setProperty('--tilt', `${(i % 5 - 2) * 23}deg`)
      b.setAttribute('aria-label', info.title)
      const label = document.createElement('span')
      label.textContent = info.title
      label.setAttribute('aria-hidden', 'true')
      b.append(document.createElement('i'), label)
      b.addEventListener('click', () => go(name))
      item.append(b)
      list.append(item)
      buttons.set(name, b)
    })
  }

  function show(name) {
    if (name === shown) return
    shown = name
    for (const [n, b] of buttons) b.setAttribute('aria-current', n === name ? 'true' : 'false')
    all.setAttribute('aria-current', name ? 'false' : 'true')
    const info = name && known(name)
    caption.classList.toggle('on', !!info)
    if (info) {
      title.textContent = info.title
      about.textContent = info.about
      caption.style.setProperty('--paint', info.paint)
      caption.classList.remove('fresh'); void caption.offsetWidth; caption.classList.add('fresh')
    }
  }

  function go(name) {
    city.visit(name)
    show(name)
    try { history.replaceState(null, '', name ? `#${name}` : location.pathname + location.search) } catch {}
  }
  function step(by) {
    const at = names.indexOf(shown)
    go(names[at < 0 ? (by > 0 ? 0 : names.length - 1) : (at + by + names.length) % names.length])
  }

  all.addEventListener('click', () => go(null))
  nav.querySelector('#before').addEventListener('click', () => step(-1))
  nav.querySelector('#after').addEventListener('click', () => step(1))
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || !names.length) return
    const n = Number(e.key)
    if (n >= 1 && n <= names.length) go(names[n - 1])
    else if (e.key === '0' || e.key === 'Escape') go(null)
    else if (e.key === 'n' || e.key === ']') step(1)
    else if (e.key === 'p' || e.key === '[') step(-1)
  })
  addEventListener('sheet', () => {
    build()
    const asked = location.hash.slice(1)
    if (names.includes(asked)) go(asked)
  })
  addEventListener('visit', e => go(e.detail))
  addEventListener('drawn', () => document.body.classList.add('drawn'))
  setInterval(() => { if (!names.length) return; const h = city.here(); if (h !== undefined) show(h) }, 400)
})()
