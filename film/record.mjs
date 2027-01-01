import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { BAR, shots } from './shots.mjs'

const [out, ...rest] = process.argv.slice(2)
const option = (name, other) => { const i = rest.indexOf(`--${name}`); return i < 0 ? other : rest[i + 1] }
const size = +option('size', 1440), every = +option('every', 1), [part, parts] = option('part', '1/1').split('/').map(Number), only = option('shots', '')
const page_ = new URL('../index.html', import.meta.url).href
fs.mkdirSync(out, { recursive: true })

const port = 9300 + Math.floor(Math.random() * 600), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'))
const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-angle=metal', '--enable-gpu', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const close = async code => { chrome.kill(); await sleep(400); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exit(code) }
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => close(1))
let page
for (let i = 0; i < 80 && !page; i++) { await sleep(150); try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page') } catch {} }
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise(r => { ws.onopen = r })
let id = 0
const waiting = new Map()
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id) } }
const send = (method, params = {}) => new Promise(r => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })) })
const run = async expression => {
  const r = (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
  if (r.exceptionDetails) { console.error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); await close(1) }
  return r.result?.value
}

await send('Page.enable')
const scale = size > 1440 ? 2 : 1
await send('Emulation.setDeviceMetricsOverride', { width: size / scale, height: size / scale, deviceScaleFactor: scale, mobile: false })
await send('Page.navigate', { url: page_ })
await run(`new Promise((done, fail) => { const until = performance.now() + 300000; const look = () => typeof city !== 'undefined' && city.state().time.length > 0 && city.state().people.casts === city.state().time.length ? done() : performance.now() > until ? fail(new Error('The islands did not load')) : setTimeout(look, 100); look() })`)
await run(`document.body.classList.add('filming')`)

const places = await run('city.places()')
const M = 90
const edge = { left: Math.min(...places.map(p => p.x)), top: Math.min(...places.map(p => p.y)), right: Math.max(...places.map(p => p.x + p.w)), bottom: Math.max(...places.map(p => p.y + p.h)) }
const mid = { x: (edge.left + edge.right) / 2, y: (edge.top + edge.bottom) / 2 }
const reach = Math.max(...places.map(p => Math.hypot(p.x + p.w / 2 - mid.x, p.y + p.h / 2 - mid.y))) || 1
for (const p of places) p.far = Math.hypot(p.x + p.w / 2 - mid.x, p.y + p.h / 2 - mid.y) / reach

function aim(s) {
  if (!s.isle) {
    const [l, t, r, b] = s.trim ?? [0, 0, 0, 0]
    const w = edge.right - edge.left - (l + r) * M, h = edge.bottom - edge.top - (t + b) * M
    return { x: edge.left + l * M + w / 2, y: edge.top + t * M + h / 2, zoom: size / Math.max(w, h) }
  }
  const p = places.find(q => q.name === s.isle)
  if (!p) throw new Error(`No island called ${s.isle}`)
  return { x: p.ox + s.x * M, y: p.oy - s.y * M, zoom: size / (s.half * 2 * M) }
}

const settle = `new Promise(done => { const until = performance.now() + 60000; const look = () => city.settled() ? requestAnimationFrame(() => requestAnimationFrame(() => done(true))) : performance.now() > until ? done(false) : setTimeout(look, 8); setTimeout(look, 8) })`

let number = 0, late = 0
for (const [i, s] of shots.entries()) {
  const many = Math.round(s.bars * BAR), first = number
  number += many
  if (only ? !only.split(',').some(o => o === s.name || o === s.isle) : i % parts !== part - 1) continue
  const grown = k => JSON.stringify(places.map(p => Math.min(1, Math.max(0, s.grow(k, p)))))
  const v = aim(s), from = s.from ?? 20
  await run(`city.alone(${JSON.stringify(s.isle ?? null)}); city.finish(${s.grow ? grown(0) : 1}); city.hold(${from}); city.look(${v.x}, ${v.y}, ${v.zoom})`)
  for (let k = 0; k < many; k += every) {
    await run(`city.hold(${from + k})${s.grow ? `; city.finish(${grown(k)}, false)` : ''}`)
    if (!await run(settle)) late++
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 95 })
    fs.writeFileSync(path.join(out, `${String(first + k).padStart(5, '0')}.jpg`), Buffer.from(shot.result.data, 'base64'))
  }
  console.log(`${i} ${s.name ?? s.isle}: ${first} to ${first + many - 1}`)
}
console.log(late ? `${late} drawings were not ready in time` : 'all ready', number, 'in all')
await close(late ? 1 : 0)
