'use strict'

function pen() {
  const T = 512, all = T * T
  const lines = [], kept = new Map()
  let ink, px, ground, grain, wet, out
  const bytes = (at, n) => new Uint8Array(ink.memory.buffer, at, n)
  const space = n => ink.blood_alloc(n, 16) >>> 0
  const put = data => { const at = space(data.length); bytes(at, data.length).set(data); return at }

  const tasks = {
    start({ module }) {
      ink = new WebAssembly.Instance(module, {}).exports
      ink.__wasm_call_ctors?.()
      px = space(all * 12); ground = space(all * 12); grain = space(all * 4); wet = space(all * 4); out = space(all * 4)
      bytes(wet, all * 4).fill(0)
    },

    open({ n, small, size, jpeg, w, h }) {
      const a = put(small), b = space(size)
      const got = ink.ink_unfold(a, small.length, b, size) >>> 0
      if (!got) throw new Error(`The lines of room ${n} are damaged`)
      const drawn = bytes(b, got).slice()
      ink.blood_free(a, small.length); ink.blood_free(b, size)
      const washes = []
      const j = put(jpeg)
      let from = space(w * h * 3)
      if (!ink.ink_unwash(j, jpeg.length, from, w * h * 3)) throw new Error(`The washes of room ${n} are damaged`)
      ink.blood_free(j, jpeg.length)
      for (let i = 0; i < 4; i++) {
        washes.push({ w, h, data: bytes(from, w * h * 3).slice() })
        const hw = w >> 1, hh = h >> 1
        if (i < 3) { const next = space(hw * hh * 3); ink.ink_halve(from, w * h * 3, w, h, next, hw * hh * 3); ink.blood_free(from, w * h * 3); from = next }
        else ink.blood_free(from, w * h * 3)
        w = hw; h = hh
      }
      postMessage({ opened: n, drawn, washes }, [drawn.buffer, ...washes.map(q => q.data.buffer)])
    },

    learn({ n, drawn }) { lines[n] = { at: put(drawn), size: drawn.length } },

    forget({ key }) {
      const had = kept.get(key)
      if (!had) return
      ink.blood_free(had.shade, all * 2)
      for (const w of had.washes) if (w) ink.blood_free(w.at, w.size)
      kept.delete(key)
    },

    async tile({ key, x, y, zoom, parts, beats, keep }) {
      let had = kept.get(key)
      if (!had) {
        had = { shade: space(all * 2), washes: parts.map(p => p.wash && { ...p.wash, at: put(p.wash.data), size: p.wash.data.length }) }
        ink.ink_paper(had.shade, all * 2, T, x, y, zoom)
        kept.set(key, had)
      }
      ink.ink_ground(ground, all, grain, all, had.shade, all * 2)
      parts.forEach((p, i) => {
        const w = had.washes[i]
        if (w && p.time > 0) ink.ink_wash(ground, all, grain, all, T, w.at, w.size, w.w, w.h, w.x, w.y, w.each, p.x, p.y, 0, p.time, zoom)
      })
      const made = []
      for (const beat of beats) {
        ink.ink_copy(ground, all, px, all)
        for (const p of parts) ink.ink_lines(px, all, wet, all, T, lines[p.n].at, lines[p.n].size, p.x, p.y, zoom, 0, Math.round(p.time * 256), beat)
        ink.ink_show(px, all, out, all * 4)
        made.push(await createImageBitmap(new ImageData(new Uint8ClampedArray(bytes(out, all * 4)), T, T)))
      }
      if (!keep) tasks.forget({ key })
      postMessage({ key, made }, made)
    },

    cast({ n, small, size }) {
      const a = put(small), b = space(size)
      const got = ink.ink_unfold(a, small.length, b, size) >>> 0
      if (!got) throw new Error(`The people of room ${n} are damaged`)
      const data = bytes(b, got).slice()
      ink.blood_free(a, small.length); ink.blood_free(b, size)
      postMessage({ cast: n, data }, [data.buffer])
    },

    async cels({ job, w, h, list }) {
      const n = w * h * 4, at = space(n)
      bytes(at, n).fill(0)
      for (const c of list) {
        const a = put(c.paints), b = put(c.cover), d = put(c.lines)
        ink.ink_cel(at, n, w, c.x, c.y, c.w, c.h, c.fx, c.fy, c.zoom, a, c.paints.length, b, c.cover.length, c.cw, c.ch, c.cell, c.kind, d, c.lines.length)
        ink.blood_free(a, c.paints.length); ink.blood_free(b, c.cover.length); ink.blood_free(d, c.lines.length)
      }
      const pic = await createImageBitmap(new ImageData(new Uint8ClampedArray(bytes(at, n)), w, h))
      ink.blood_free(at, n)
      postMessage({ job, pic }, [pic])
    }
  }
  let line = Promise.resolve()
  onmessage = ({ data }) => { line = line.then(() => tasks[data.do](data)).catch(e => postMessage({ failed: data.do, n: data.n, why: String(e?.message ?? e) })) }
}

const city = (() => {
  const T = 512
  const DRAW = 6500
  const canvas = document.getElementById('sheet')
  const screen = canvas.getContext('2d', { alpha: false })
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const phone = matchMedia('(pointer: coarse)').matches
  const pens = []
  const rooms = []
  const levels = []
  let W = 0, H = 0, dpr = 1
  let edge = { left: 0, top: 0, right: 1, bottom: 1 }
  const view = { x: 0, y: 0, zoom: 1 }
  let least = 0.05, most = 4
  let speed = null, goal = null, flight = null, touched = false
  let dirty = true, beat = 0, lastBeat = 0, lastTick = 0, moved = 0, stopped = false

  const plain = text => {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text)
    const s = atob(text), b = new Uint8Array(s.length)
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
    return b
  }
  const come = {}
  const ROOM = 3e6, CAST = 5e6, INK = 4.3e5
  async function bring(src, size) {
    if (!location.protocol.startsWith('http')) return src
    try {
      const answer = await fetch(src)
      if (!answer.ok) return src
      const reader = answer.body.getReader(), parts = []
      for (let got = 0; ;) {
        const { done, value } = await reader.read()
        if (done) break
        parts.push(value)
        got += value.length
        come[src] = Math.min(0.97, got / size)
      }
      return URL.createObjectURL(new Blob(parts, { type: 'text/javascript' }))
    } catch { return src }
  }
  async function fetchScript({ src, size, came, lost = () => {}, over = () => {} }, again = 2) {
    const s = document.createElement('script'), from = await bring(src, size)
    s.src = from
    s.onload = s.onerror = () => {
      s.remove()
      if (from !== src) URL.revokeObjectURL(from)
      if (came()) { over(); return }
      if (again) setTimeout(fetchScript, 1200, { src, size, came, lost, over }, again - 1)
      else { console.warn(`${src} is missing or damaged`); lost(); over() }
    }
    document.head.append(s)
  }
  const queue = []
  let coming = 0
  function load(file) { queue.push(file); next() }
  function next() {
    while (coming < 3 && queue.length) { coming++; fetchScript({ ...queue.shift(), over() { coming--; next() } }) }
  }
  function inTurn() {
    const hw = W / 2 / view.zoom, hh = H / 2 / view.zoom
    const away = r => Math.abs(r.x + r.w / 2 - view.x) < hw && Math.abs(r.y + r.h / 2 - view.y) < hh ? 0 : 1000
    return [...rooms].sort((a, b) => away(a) + a.turn - away(b) - b.turn)
  }
  function hurry(r) {
    if (!r) return
    const mine = f => f.src === `page/${r.name}.js` || f.src === `page/${r.name}-cast.js`
    const soon = queue.filter(mine)
    if (soon.length) queue.splice(0, queue.length, ...soon, ...queue.filter(f => !mine(f)))
  }

  const loader = document.getElementById('loading')
  let shown = 0
  function bloom() {
    if (!loader.isConnected) return
    const part = (list, done, name) => list.reduce((sum, r) => sum + (r.lost || r[done] ? 1 : come[`page/${r.name}${name}.js`] ?? 0), 0) / (list.length || 1)
    const all = 0.08 * (inked ? 1 : come['page/ink.js'] ?? 0) + 0.62 * part(rooms, 'ready', '') + 0.3 * part(rooms, 'staged', '-cast')
    shown = all > 0.9999 && shown > 0.985 ? 1 : shown + (all - shown) * (calm ? 1 : 0.09)
    loader.style.setProperty('--p', shown.toFixed(4))
    loader.setAttribute('aria-valuenow', Math.round(shown * 100))
    if (rooms.some(r => r.time > 0) && !loader.classList.contains('aside')) { loader.classList.add('aside'); dispatchEvent(new CustomEvent('drawn')) }
    if (shown === 1) { loader.classList.add('gone'); setTimeout(() => loader.remove(), 600) } else requestAnimationFrame(bloom)
  }

  const api = {
    sheet(list) {
      list.forEach((r, n) => rooms.push({ ...r, n, ready: false, born: 0, time: 0 }))
      edge = {
        left: Math.min(...rooms.map(r => r.x)), top: Math.min(...rooms.map(r => r.y)),
        right: Math.max(...rooms.map(r => r.x + r.w)), bottom: Math.max(...rooms.map(r => r.y + r.h))
      }
      resize()
      frameUp()
      load({ src: 'page/ink.js', size: INK, came: () => inked, lost: sorry })
      bloom()
      dispatchEvent(new CustomEvent('sheet'))
    },
    async ink(text) {
      inked = true
      let module, own
      try { module = await WebAssembly.compile(plain(text)); own = (await WebAssembly.instantiate(module, {})).exports } catch (e) { console.warn(e); sorry(); return }
      own.__wasm_call_ctors?.()
      troupe.use(own)
      const url = URL.createObjectURL(new Blob([`(${pen})()`], { type: 'text/javascript' }))
      const many = Math.max(2, Math.min(phone ? 4 : 10, (navigator.hardwareConcurrency || 4) - 1))
      for (let i = 0; i < many; i++) {
        const worker = new Worker(url)
        const p = { worker, busy: 0 }
        worker.onmessage = e => heard(p, e.data)
        worker.postMessage({ do: 'start', module })
        pens.push(p)
      }
      for (const r of inTurn()) load({ src: `page/${r.name}.js`, size: ROOM, came: () => r.sent, lost: () => lose(r) })
    },
    room(name, size, small, jpeg) {
      const r = rooms.find(q => q.name === name)
      const p = pens[r.n % pens.length]
      const a = plain(small), b = plain(jpeg)
      r.sent = true
      p.worker.postMessage({ do: 'open', n: r.n, small: a, size, jpeg: b, w: r.w >> 1, h: r.h >> 1 }, [a.buffer, b.buffer])
    },
    cast(name, size, small) {
      const r = rooms.find(q => q.name === name), a = plain(small)
      r.peopled = true
      pens[r.n % pens.length].worker.postMessage({ do: 'cast', n: r.n, small: a, size }, [a.buffer])
    }
  }

  let first = 0, number = 0, inked = false
  function crowd() {
    if (!rooms.every(q => q.ready || q.lost)) return
    for (const q of inTurn()) if (q.ready) load({ src: `page/${q.name}-cast.js`, size: CAST, came: () => q.peopled, lost() { q.staged = true } })
  }
  function lose(r) {
    r.lost = true
    for (const l of levels) for (const t of l.tiles.values()) t.rooms = t.rooms.filter(q => q !== r)
    if (rooms.every(q => q.lost)) sorry()
    crowd()
  }
  function sorry() {
    if (document.getElementById('sorry')) return
    loader.remove()
    const p = document.createElement('p')
    p.id = 'sorry'
    p.textContent = 'The drawing could not be loaded. Please reload the page.'
    document.body.append(p)
  }
  const lots = new Map()
  function heard(p, m) {
    if (m.opened !== undefined) {
      const r = rooms[m.opened]
      r.washes = m.washes
      r.drawn = m.drawn
      const now = performance.now(), place = [...rooms].sort((a, b) => a.turn - b.turn).indexOf(r)
      if (!first) first = now + 150
      r.born = Math.max(now, first + place * Math.min(450, 3600 / rooms.length))
      r.ready = true
      if (calm) r.time = 1
      crowd()
      return
    }
    if (m.cast !== undefined) { troupe.open(rooms[m.cast], m.data); rooms[m.cast].staged = true; return }
    if (m.failed) {
      console.warn(m.why)
      if (m.failed === 'open') lose(rooms[m.n])
      if (m.failed === 'cast') rooms[m.n].staged = true
      if (m.failed === 'tile' || m.failed === 'cels') p.busy--
      return
    }
    p.busy--
    if (m.job !== undefined) {
      troupe.got(lots.get(m.job), m.pic)
      lots.delete(m.job)
      dirty = true
      return
    }
    const t = m.key && find(m.key)
    if (!t) { m.made.forEach(b => b.close()); return }
    t.asked = null
    if (t.beats.length && !t.more) { t.beats.forEach(b => b.close()); t.beats = [] }
    t.beats.push(...m.made)
    t.more = false
    dirty = true
  }

  const find = key => { for (const l of levels) { const t = l.tiles.get(key); if (t) return t } }

  function level(zoom) {
    let l = levels.find(q => Math.abs(q.zoom / zoom - 1) < 1e-6)
    if (!l) { l = { zoom, tiles: new Map(), base: levels.length === 0 }; levels.push(l) }
    return l
  }

  function seen(l, ring = 0) {
    const s = T / l.zoom, hw = W / 2 / view.zoom, hh = H / 2 / view.zoom
    const x0 = Math.floor((view.x - hw) / s) - ring, x1 = Math.floor((view.x + hw) / s) + ring
    const y0 = Math.floor((view.y - hh) / s) - ring, y1 = Math.floor((view.y + hh) / s) + ring
    const list = []
    for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
      const key = `${l.zoom}:${ix}:${iy}`
      let t = l.tiles.get(key)
      if (!t) {
        t = { key, ix, iy, x: ix * s, y: iy * s, beats: [], asked: null, stamp: null, used: 0 }
        t.rooms = rooms.filter(r => !r.lost && !r.away && r.x < t.x + s && r.x + r.w > t.x && r.y < t.y + s && r.y + r.h > t.y)
        l.tiles.set(key, t)
      }
      t.used = performance.now()
      t.far = Math.hypot(t.x + s / 2 - view.x, t.y + s / 2 - view.y)
      list.push(t)
    }
    return list.sort((a, b) => a.far - b.far)
  }

  function washUnder(r, t, zoom) {
    if (!r.washes) return null
    let i = 0
    while (i < 3 && 2 * zoom * (2 << i) <= 1.3) i++
    const q = r.washes[i], cell = 2 << i
    const s = T / zoom
    const x0 = Math.max(0, Math.floor((t.x - r.x) / cell) - 2), y0 = Math.max(0, Math.floor((t.y - r.y) / cell) - 2)
    const x1 = Math.min(q.w, Math.ceil((t.x + s - r.x) / cell) + 2), y1 = Math.min(q.h, Math.ceil((t.y + s - r.y) / cell) + 2)
    const w = x1 - x0, h = y1 - y0
    if (w < 2 || h < 2) return null
    const data = new Uint8Array(w * h * 3)
    for (let y = 0; y < h; y++) data.set(q.data.subarray(((y0 + y) * q.w + x0) * 3, ((y0 + y) * q.w + x1) * 3), y * w * 3)
    return { data, w, h, x: (r.x + x0 * cell - t.x) * zoom, y: (r.y + y0 * cell - t.y) * zoom, each: cell * zoom }
  }

  const stampOf = t => t.rooms.map(r => r.ready ? Math.round(r.time * 255) : -1).join()

  function ask(p, l, t, beats, more) {
    const live = t.rooms.filter(r => r.ready)
    const done = live.every(r => r.time >= 1) && live.length === t.rooms.length
    const first = t.keeper !== p
    const parts = live.map(r => ({ n: r.n, x: t.x - r.x, y: t.y - r.y, time: r.time, wash: first ? washUnder(r, t, l.zoom) : null }))
    if (t.keeper && (first || t.count !== live.length)) { t.keeper.worker.postMessage({ do: 'forget', key: t.key }); if (!first) parts.forEach((q, i) => { q.wash = washUnder(live[i], t, l.zoom) }) }
    t.keeper = done ? null : p
    t.count = live.length
    t.asked = t.stamp = stampOf(t)
    t.more = more
    p.busy++
    p.knows ??= new Set()
    for (const r of live) if (!p.knows.has(r.n)) { p.knows.add(r.n); p.worker.postMessage({ do: 'learn', n: r.n, drawn: r.drawn }) }
    p.worker.postMessage({ do: 'tile', key: t.key, x: t.x, y: t.y, zoom: l.zoom, parts, beats, keep: !done })
  }

  const window_ = (more = 0) => { const w = W / 2 / view.zoom * (1 + more), h = H / 2 / view.zoom * (1 + more); return [view.x - w, view.y - h, view.x + w, view.y + h] }

  function hand(now) {
    if (!pens.length || !levels.length) return
    const l = levels[levels.length - 1]
    const list = seen(l)
    const jobs = []
    for (const t of list) {
      if (t.asked !== null) continue
      if (!t.beats.length) jobs.push([0, t])
      else if (t.stamp !== stampOf(t)) jobs.push([1, t])
      else if (!calm && t.rooms.length && t.beats.length < 3 && t.rooms.every(r => r.time >= 1) && performance.now() - moved > 700) jobs.push([2, t])
    }
    if (jobs.length === 0 && l !== levels[0]) for (const t of levels[0].tiles.values()) if (t.asked === null && t.stamp !== stampOf(t)) jobs.push([1, t, levels[0]])
    if (jobs.length === 0) for (const t of seen(l, 1)) if (t.asked === null && !t.beats.length) jobs.push([0, t])
    if (troupe.size) {
      jobs.push(...troupe.wanted(l.zoom, window_(0.1), now, calm))
      if (jobs.length < pens.length * 2) { const lot = troupe.first(levels[0].zoom); if (lot && !jobs.some(j => j[1] === lot)) jobs.push([1.8, lot]) }
    }
    jobs.sort((a, b) => a[0] - b[0])
    for (const [kind, t, at] of jobs) {
      if (t.parts) {
        const p = pens.reduce((a, b) => b.busy < a.busy ? b : a)
        if (p.busy >= 2) break
        p.busy++
        lots.set(++number, t)
        p.worker.postMessage({ ...troupe.order(t), job: number })
        continue
      }
      const own = t.keeper && t.keeper.busy < 2 ? t.keeper : null
      if (t.keeper && !own) continue
      const p = own || pens.reduce((a, b) => b.busy < a.busy ? b : a)
      if (p.busy >= 2) { if (own) continue; break }
      ask(p, at || l, t, kind === 2 ? [1, 2] : [0], kind === 2)
    }
  }

  function tidy() {
    const l = levels[levels.length - 1]
    if (levels.length > 2 && seen(l).every(t => t.beats.length)) for (const old of levels.splice(1, levels.length - 2)) clear(old)
    const room = phone ? 60 : 200
    if (l.tiles.size > room && !l.base) for (const t of [...l.tiles.values()].sort((a, b) => a.used - b.used).slice(0, l.tiles.size - room)) drop(l, t)
  }
  function drop(l, t) {
    if (t.keeper) t.keeper.worker.postMessage({ do: 'forget', key: t.key })
    t.beats.forEach(b => b.close())
    l.tiles.delete(t.key)
  }
  function clear(l) { for (const t of [...l.tiles.values()]) drop(l, t) }

  function paint(now) {
    screen.fillStyle = '#efe6d3'
    screen.fillRect(0, 0, W, H)
    for (const l of levels) {
      const s = view.zoom / l.zoom, still = Math.abs(s - 1) < 1e-6
      const ox = W / 2 - view.x * view.zoom, oy = H / 2 - view.y * view.zoom
      const bx = still ? Math.round(ox) : ox, by = still ? Math.round(oy) : oy
      screen.imageSmoothingEnabled = !still
      screen.imageSmoothingQuality = 'high'
      for (const t of l.tiles.values()) {
        if (!t.beats.length) continue
        const x0 = Math.round(bx + t.ix * T * s), y0 = Math.round(by + t.iy * T * s)
        const x1 = Math.round(bx + (t.ix + 1) * T * s), y1 = Math.round(by + (t.iy + 1) * T * s)
        if (x1 <= 0 || y1 <= 0 || x0 >= W || y0 >= H) continue
        screen.drawImage(t.beats[beat % t.beats.length], x0, y0, x1 - x0, y1 - y0)
      }
    }
    const still = Math.abs(view.zoom / levels[levels.length - 1].zoom - 1) < 1e-6
    const ox = W / 2 - view.x * view.zoom, oy = H / 2 - view.y * view.zoom
    troupe.paint(screen, view.zoom, still ? Math.round(ox) : ox, still ? Math.round(oy) : oy, window_(), still, now, calm)
  }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2)
    W = canvas.width = Math.round(innerWidth * dpr)
    H = canvas.height = Math.round(innerHeight * dpr)
    dirty = true
  }

  function whole() {
    const w = edge.right - edge.left, h = edge.bottom - edge.top, foot = (W / dpr > 680 ? 50 : 120) * dpr
    const zoom = Math.min(W / (w * 1.02), (H - foot) / (h * 1.02))
    return { x: (edge.left + edge.right) / 2, y: (edge.top + edge.bottom) / 2 + foot / 2 / zoom, zoom }
  }
  function framing(r) {
    const foot = (W / dpr > 900 ? 70 : W / dpr > 680 ? 150 : 210) * dpr
    const zoom = Math.min(W / (r.w * 0.98), (H - foot) / (r.h * 0.98))
    return { x: r.x + r.w / 2, y: r.y + r.h * 0.51 + foot / 2 / zoom, zoom }
  }
  function frameUp() {
    const all = whole()
    least = all.zoom * 0.8
    most = 3 * dpr
    const first = [...rooms].sort((a, b) => a.turn - b.turn)[0]
    Object.assign(view, W < H ? framing(first) : all)
    level(view.zoom)
  }
  function fly(to) {
    touched = true; goal = speed = null
    const end = { x: to.x, y: to.y, zoom: clampZoom(to.zoom) }
    if (calm) { Object.assign(view, end); moved = 0; dirty = true; return }
    const far = Math.hypot(end.x - view.x, end.y - view.y)
    const dip = Math.max(0, Math.min(0.9, Math.log(Math.max(1, far * Math.min(view.zoom, end.zoom) / Math.max(W, H) * 1.6))))
    flight = { from: { ...view }, to: end, dip, start: performance.now(), long: 900 + 700 * dip }
  }

  const clampZoom = z => Math.min(most, Math.max(least, z))
  function clampPlace() {
    view.x = Math.min(edge.right, Math.max(edge.left, view.x))
    view.y = Math.min(edge.bottom, Math.max(edge.top, view.y))
  }
  const under = (sx, sy) => ({ x: view.x + (sx - W / 2) / view.zoom, y: view.y + (sy - H / 2) / view.zoom })
  function zoomAt(sx, sy, zoom) {
    const a = under(sx, sy)
    view.zoom = clampZoom(zoom)
    const b = under(sx, sy)
    view.x += a.x - b.x
    view.y += a.y - b.y
    clampPlace()
  }

  let before = performance.now()
  function frame(now) {
    requestAnimationFrame(frame)
    if (!levels.length) return
    const dt = Math.min(0.05, (now - before) / 1000)
    before = now
    let going = false
    if (flight) {
      const u = Math.min(1, (now - flight.start) / flight.long), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
      const { from, to, dip } = flight
      view.x = from.x + (to.x - from.x) * e
      view.y = from.y + (to.y - from.y) * e
      view.zoom = u >= 1 ? to.zoom : clampZoom(from.zoom * Math.pow(to.zoom / from.zoom, e) * Math.exp(-dip * Math.sin(Math.PI * e)))
      if (u >= 1) flight = null
      going = true
    }
    if (goal) {
      const k = 1 - Math.exp(-dt * 13)
      zoomAt(goal.x, goal.y, view.zoom * Math.pow(goal.zoom / view.zoom, k))
      if (Math.abs(Math.log(goal.zoom / view.zoom)) < 0.004) { zoomAt(goal.x, goal.y, goal.zoom); goal = null }
      going = true
    }
    if (speed && !held.size) {
      view.x += speed.x * dt
      view.y += speed.y * dt
      const k = Math.exp(-dt * 4.2)
      speed.x *= k; speed.y *= k
      clampPlace()
      if (Math.hypot(speed.x, speed.y) * view.zoom < 6) speed = null
      going = true
    }
    if (going) { dirty = true; moved = now }
    const newest = levels[levels.length - 1], stretch = view.zoom / newest.zoom
    if (Math.abs(stretch - 1) > 1e-6 && ((!goal && !flight && held.size < 2 && now - moved > 60) || stretch > 1.6 || stretch < 0.62)) {
      level(view.zoom)
      const l = levels.findIndex(q => Math.abs(q.zoom / view.zoom - 1) < 1e-6)
      if (l !== levels.length - 1 && l > 0) levels.push(levels.splice(l, 1)[0])
      dirty = true
    }
    for (const r of rooms) if (r.ready && r.time < 1) r.time = Math.max(r.time, Math.min(1, Math.floor(Math.max(0, now - r.born) / 83) * 83 / DRAW))
    if (!calm && !stopped && now - lastBeat > 170) { lastBeat = now; beat = (beat + 1) % 3; if (now - moved > 700) dirty = true }
    if (!calm && troupe.tick(now) !== lastTick) { lastTick = troupe.tick(now); if (troupe.size) dirty = true }
    hand(now)
    if (dirty) { dirty = false; paint(now); tidy(); troupe.tidy() }
  }

  const held = new Map()
  let grip = null, pinch = null, last = null, down = null, tapped = 0
  const spot = e => ({ x: e.clientX * dpr, y: e.clientY * dpr })

  canvas.addEventListener('pointerdown', e => {
    try { canvas.setPointerCapture(e.pointerId) } catch {}
    const p = spot(e)
    held.set(e.pointerId, p)
    touched = true; speed = null; goal = null; flight = null
    canvas.classList.add('held')
    if (held.size === 1) { grip = under(p.x, p.y); last = { ...p, t: performance.now(), vx: 0, vy: 0 }; down = { ...p, t: performance.now() } }
    if (held.size === 2) {
      const [a, b] = [...held.values()]
      pinch = { far: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom, mid: under((a.x + b.x) / 2, (a.y + b.y) / 2) }
      down = null
    }
  })
  canvas.addEventListener('pointermove', e => {
    if (!held.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && rooms.length) canvas.classList.toggle('over', !!api.under(e.clientX, e.clientY))
      return
    }
    const p = spot(e), now = performance.now()
    held.set(e.pointerId, p)
    if (held.size === 1 && grip) {
      const q = under(p.x, p.y)
      view.x += grip.x - q.x; view.y += grip.y - q.y
      const dt = Math.max(8, now - last.t) / 1000
      last = { ...p, t: now, vx: last.vx * 0.5 + (last.x - p.x) / view.zoom / dt * 0.5, vy: last.vy * 0.5 + (last.y - p.y) / view.zoom / dt * 0.5 }
    } else if (held.size === 2 && pinch) {
      const [a, b] = [...held.values()]
      view.zoom = clampZoom(pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.far))
      const q = under((a.x + b.x) / 2, (a.y + b.y) / 2)
      view.x += pinch.mid.x - q.x; view.y += pinch.mid.y - q.y
    }
    clampPlace()
    moved = now; dirty = true
  })
  const lift = e => {
    if (!held.has(e.pointerId)) return
    const p = held.get(e.pointerId), now = performance.now()
    held.delete(e.pointerId)
    if (held.size === 1) { const q = [...held.values()][0]; grip = under(q.x, q.y); last = { ...q, t: now, vx: 0, vy: 0 }; pinch = null }
    if (held.size === 0) {
      canvas.classList.remove('held')
      grip = pinch = null
      const still = !down || Math.hypot(p.x - down.x, p.y - down.y) < 8 * dpr
      if (down && still && now - down.t < 350) {
        const isle = e.type === 'pointerup' && api.under(e.clientX, e.clientY)
        if (isle) { canvas.classList.remove('over'); tapped = 0; dispatchEvent(new CustomEvent('visit', { detail: isle })); return }
        if (now - tapped < 320) { goal = { x: p.x, y: p.y, zoom: clampZoom(view.zoom * 2.2) }; tapped = 0 } else tapped = now
      } else if (now - last.t < 80) speed = { x: last.vx, y: last.vy }
    }
  }
  canvas.addEventListener('pointerup', lift)
  canvas.addEventListener('pointercancel', lift)
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    touched = true; speed = null; flight = null
    const p = spot(e), by = e.deltaY * (e.deltaMode === 1 ? 33 : 1)
    goal = { x: p.x, y: p.y, zoom: clampZoom((goal ? goal.zoom : view.zoom) * Math.exp(-by * (e.ctrlKey ? 0.012 : 0.0022))) }
  }, { passive: false })
  addEventListener('keydown', e => {
    const push = 700 * dpr / view.zoom, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (way) speed = { x: (speed?.x || 0) + way[0] * push, y: (speed?.y || 0) + way[1] * push }
    else if (e.key === '+' || e.key === '=') goal = { x: W / 2, y: H / 2, zoom: clampZoom((goal ? goal.zoom : view.zoom) * 1.5) }
    else if (e.key === '-' || e.key === '_') goal = { x: W / 2, y: H / 2, zoom: clampZoom((goal ? goal.zoom : view.zoom) / 1.5) }
    else return
    touched = true; flight = null
    e.preventDefault()
  })
  addEventListener('resize', () => {
    resize()
    if (!touched && rooms.length) { while (levels.length) clear(levels.pop()); frameUp() }
  })

  requestAnimationFrame(frame)
  api.islands = () => [...rooms].sort((a, b) => a.turn - b.turn).map(r => r.name)
  api.visit = name => { const r = rooms.find(q => q.name === name); hurry(r); fly(r ? framing(r) : whole()) }
  api.under = (x, y) => {
    const p = under(x * dpr, y * dpr)
    for (let i = rooms.length - 1; i >= 0; i--) {
      const r = rooms[i], dx = Math.abs(p.x - r.x - r.w / 2) / (r.w * 0.45), dy = (p.y - r.y) / r.h
      if (view.zoom < framing(r).zoom * 0.62 && dx < 1 && dy > 0.2 && dy < 0.95 - dx * 0.2) return r.name
    }
    return null
  }
  api.here = () => {
    let best = null, near = Infinity
    for (const r of rooms) {
      const f = framing(r), d = Math.hypot(f.x - view.x, f.y - view.y)
      if (view.zoom > f.zoom * 0.62 && d < r.w * 0.5 && d < near) { near = d; best = r.name }
    }
    return flight ? undefined : best
  }
  api.look = (x, y, zoom) => { view.x = x; view.y = y; view.zoom = stopped ? zoom : clampZoom(zoom); goal = speed = flight = null; touched = true; moved = 0; dirty = true }
  api.hold = tick => { loader.remove(); troupe.hold(tick); stopped = tick !== null; if (stopped) beat = (tick >> 1) % 3; dirty = true }
  api.finish = (at = 1, people = true) => {
    for (const r of rooms) if (r.ready) {
      r.time = Array.isArray(at) ? at[r.n] : at
      if (r.time < 1) { r.born = Infinity; r.full = undefined } else if (people) r.full = -1e9
    }
  }
  api.alone = name => {
    for (const r of rooms) r.away = !!name && r.name !== name
    for (const l of levels) clear(l)
    dirty = true
  }
  api.places = () => rooms.map(({ name, x, y, w, h, ox, oy }) => ({ name, x, y, w, h, ox, oy }))
  api.settled = () => {
    const l = levels[levels.length - 1]
    return !dirty && !!l && l.zoom === view.zoom && troupe.size === rooms.length && troupe.settled(view.zoom, window_(), performance.now()) &&
      seen(l).every(t => t.asked === null && t.stamp === stampOf(t) && t.beats.length >= (t.rooms.length && t.rooms.every(r => r.time >= 1) ? 3 : 1))
  }
  api.state = () => {
    const l = levels[levels.length - 1]
    const list = l ? seen(l) : []
    return { ready: rooms.filter(r => r.ready).length, time: rooms.map(r => +r.time.toFixed(2)), zoom: view.zoom, x: view.x, y: view.y, levels: levels.length, tiles: list.length, done: list.length > 0 && Math.abs(l.zoom / view.zoom - 1) < 1e-6 && list.every(t => t.beats.length && t.asked === null && t.stamp === stampOf(t)), beats: Math.min(3, ...list.filter(t => t.rooms.length).map(t => t.beats.length)), beat, pens: pens.length, people: troupe.state() }
  }
  return api
})()
