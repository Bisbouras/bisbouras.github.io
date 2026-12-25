// The home page: the stage with the projects on the first screen, the arena that follows the pointer, and the gold line
// that draws itself while you scroll. Without this file every word, picture and link is on the page anyway, with the line standing still.
//
// The page is a drawing (see site.css). "Design units" below are its units: a PC page is 1440 wide, a phone page 393.
(() => {
  const doc = document.documentElement
  const all = (selector, root = document) => [...root.querySelectorAll(selector)]
  const one = (selector) => document.querySelector(selector)
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v))
  const mix = (a, b, t) => a + (b - a) * clamp(t)

  // Very large text on a small screen gets the plain page (home.css): everything under each other, nothing to move. The page
  // starts again when that changes.
  const plain = matchMedia('(max-width: 22.49em)')
  // (only if it still holds a moment later: a window that is changing size can report nonsense)
  const wasPlain = plain.matches
  // It comes back to the part you were reading. Which one that is, is noted while the layout is still the one you read it in.
  let here = ''
  const look = () => { if (plain.matches === wasPlain) here = all('#desert-moba, #feltro, #path-tracing, #killstreak, #my-workflow, #experience, #contact').filter((x) => x.getBoundingClientRect().top < innerHeight / 3).pop()?.id ?? '' }
  addEventListener('scroll', look, { passive: true })
  plain.addEventListener('change', () => setTimeout(() => {
    if (plain.matches === wasPlain) return
    try { sessionStorage.setItem('here', here) } catch {}
    history.scrollRestoration = 'manual'
    location.reload()
  }, 400))
  let back = null
  try { back = sessionStorage.getItem('here'); sessionStorage.removeItem('here') } catch {}
  if (back !== null) addEventListener('load', () => {
    document.getElementById(back)?.scrollIntoView({ behavior: 'instant' })
    setTimeout(() => { history.scrollRestoration = 'auto' }, 2000) // any sooner and the browser would still move to the old spot
  })
  if (plain.matches) { doc.dataset.ready = '1'; return }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches // less movement: nothing moves on its own
  const draws = doc.classList.contains('draws') // false with less movement, and when this file came too late (see the page's head)
  doc.classList.add('js', 'can-open')

  const wide = matchMedia('(min-width: 62.5em)') // the PC drawing; the same width as in the styles
  let unit = 1 // one design unit, in pixels
  const readUnit = () => { unit = one('main').offsetWidth / (wide.matches ? 1440 : 393) }
  readUnit()

  // The points of a path, each with how far along the path it is. The shapes of the page only have straight pieces (L) and
  // curves (Q, C). Asking the browser for the same points takes it a second, and in that second nothing on the page can move.
  // gap: add points so that no two are further apart than this.
  const points = (d, gap = 1e9) => {
    const list = []
    let x = 0, y = 0, length = 0
    const add = (a, b) => {
      const step = list.length ? Math.hypot(a - x, b - y) : 0
      const parts = Math.max(1, Math.ceil(step / gap))
      for (let i = 1; i <= parts; i++) list.push([x + (a - x) * i / parts, y + (b - y) * i / parts, length + step * i / parts])
      if (!list[0][2]) list[0] = list.length === 1 ? [a, b, 0] : list[0]
      length += step
      x = a
      y = b
    }
    for (const [, command, rest] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const q = (rest.match(/-?[\d.]+/g) || []).map(Number)
      if (command === 'Z') add(list[0][0], list[0][1])
      else if (command === 'M' || command === 'L') for (let i = 0; i < q.length; i += 2) add(q[i], q[i + 1])
      else { // a curve: walk along it
        const n = command === 'Q' ? 5 : 14, control = [[x, y]]
        for (let i = 0; i < q.length; i += 2) control.push([q[i], q[i + 1]])
        for (let i = 1; i <= n; i++) {
          const t = i / n
          let w = control
          while (w.length > 1) w = w.slice(1).map((e, j) => [w[j][0] + (e[0] - w[j][0]) * t, w[j][1] + (e[1] - w[j][1]) * t])
          add(...w[0])
        }
      }
    }
    return list
  }

  // the bar gets the name and the projects once the first screen moves away
  const bar = () => doc.classList.toggle('moved', scrollY > 60)
  addEventListener('scroll', bar, { passive: true })
  bar()

  // ================================================================ the moving stage
  // One number says where the stage is: p. 0 is the first project, 1 the second, 1.5 is halfway between the second and the
  // third. After the last one the drawing goes on with the first, so p just keeps growing. put() places everything for one p:
  // the drawings, the line at the two edges of the stage, and the line round the three short lines.
  // Where the drawing has its places, in design units.
  const PLACE = { pc: { step: 812, ground: 504, right: 796 }, ph: { step: 356, ground: 236, right: 346 } }
  const WALL = { moba: [36, 318], feltro: [318, 716], vpt: [716, 1290] } // PC: left and right of the wall round each short line
  const UNDER = { moba: 332, feltro: 360, vpt: 386 } // phone: how high the line lies under each short line
  const FREE = 304 // a project with no short line of its own: the line lies under the headline
  const TURN = 7000, GLIDE = 1000, FAR = 1200 // milliseconds: one drawing stays, one step, more than one step

  const stage = one('.stage'), show = one('.show'), panels = all('.panel:not([hidden])')
  const count = panels.length, order = panels.map((panel) => panel.dataset.for)
  const rows = all('.names li:not([hidden])'), words = all('.say [data-for]')
  const button = one('.pause'), bead = one('.bead'), thread = one('.thread')
  const left = one('.cut.left'), right = one('.cut.right')
  const ring = (i) => ((i % count) + count) % count
  const now = () => wide.matches ? PLACE.pc : PLACE.ph
  let p = 0, at = 0, auto = !calm, glide = 0, walk = null
  let opening = doc.classList.contains('play') // the line is still being drawn for the first time

  // how high the line of each drawing stands at every place: there the edge of the stage has to reach
  let tops = []
  const measure = () => {
    const { step, ground } = now()
    tops = panels.map((panel) => {
      const line = all('.main', panel).find((x) => x.getClientRects().length), top = new Float32Array(step + 1).fill(ground)
      let before = null
      for (const point of points(line.getAttribute('d'), 3)) {
        if (before) {
          const x0 = Math.round(Math.min(before[0], point[0])), x1 = Math.round(Math.max(before[0], point[0])), y = Math.min(before[1], point[1])
          for (let x = Math.max(0, x0); x <= Math.min(step, x1); x++) top[x] = Math.min(top[x], y)
        }
        before = point
      }
      return top
    })
  }
  // x: a place on the stage. How far up the cut there has to reach, as a part of the stage
  const reach = (x) => {
    const { step, ground } = now(), g = p * step + x, i = Math.floor(g / step)
    return (ground - tops[ring(i)][Math.round(g - i * step)]) / ground
  }

  // The line round the three short lines is a thin shape cut out of a gold sheet, because it has to change shape all the time.
  // The points of its middle, their corners rounded with radius r, then a little to both sides (w wide). part: only this much
  // of it, while it is being drawn.
  const ribbon = (pts, r, w, part = 1) => {
    const v = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > .05), middle = [v[0]]
    for (let i = 1; i < v.length - 1; i++) {
      const [a, b, d] = [v[i - 1], v[i], v[i + 1]]
      const l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(d[0] - b[0], d[1] - b[1]), k = Math.min(r, l1 / 2, l2 / 2)
      const start = [b[0] + (a[0] - b[0]) / l1 * k, b[1] + (a[1] - b[1]) / l1 * k]
      const end = [b[0] + (d[0] - b[0]) / l2 * k, b[1] + (d[1] - b[1]) / l2 * k]
      for (let t = 0; t <= 6; t++) {
        const s = t / 6
        middle.push([0, 1].map((j) => (1 - s) ** 2 * start[j] + 2 * s * (1 - s) * b[j] + s * s * end[j]))
      }
    }
    middle.push(v[v.length - 1])
    if (part < 1) { // cut it off where it has come to
      const l = middle.map((q, i) => i ? Math.hypot(q[0] - middle[i - 1][0], q[1] - middle[i - 1][1]) : 0)
      let rest = l.reduce((a, b) => a + b, 0) * part, i = 1
      while (i < middle.length - 1 && rest > l[i]) rest -= l[i++]
      const t = l[i] ? rest / l[i] : 0
      middle.splice(i, middle.length, [mix(middle[i - 1][0], middle[i][0], t), mix(middle[i - 1][1], middle[i][1], t)])
    }
    const side = (z) => middle.map((q, i) => {
      const a = middle[Math.max(0, i - 1)], b = middle[Math.min(middle.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return `${((q[0] - (b[1] - a[1]) / l * z) * unit).toFixed(2)}px ${((q[1] + (b[0] - a[0]) / l * z) * unit).toFixed(2)}px`
    })
    return `polygon(${[...side(w / 2), ...side(-w / 2).reverse()].join()})`
  }

  // PC: the wall round the short line of one project slides on to the one of the next; its front goes first and its back follows.
  // A project without a short line: the wall leaves through the right side and comes in again from the left.
  // a and b are the walls of the project we come from and go to, f how far we are. Gives left, right and height.
  const arch = (f, a, b) => {
    const lead = f * 1.35, tail = (f - .26) * 1.35
    if (a && b) return [mix(a[0], b[0], tail), mix(a[1], b[1], lead), 60]
    if (a) return [mix(a[0], 1366, tail), mix(a[1], 1366, lead), 60]
    if (b) { const end = mix(36, b[1], lead); return [mix(36, b[0], tail), end, Math.min(60, (end - 36) * 1.5)] }
    return [36, 36, 0]
  }
  const wind = (part = 1) => {
    const i = Math.floor(p), f = p - i, a = order[ring(i)], b = order[ring(i + 1)]
    if (wide.matches) {
      const [x0, x1, h] = arch(f, WALL[a], WALL[b]), y = 648, atEnd = x1 > 1364
      const pts = h < .5
        ? [[1366, 560], [1366, y], [36, y], [36, 692]]
        : [[1366, 560], ...(atEnd ? [] : [[1366, y], [x1, y]]), [atEnd ? 1366 : x1, y - h], [x0, y - h], ...(x0 > 36.5 ? [[x0, y], [36, y]] : []), [36, 692]]
      thread.style.clipPath = ribbon(pts, 14, 3.2, part)
    } else { // phone: a step runs along the line and leaves it at its new height
      const y0 = UNDER[a] ?? FREE, y1 = UNDER[b] ?? FREE, x = mix(362, 16, f)
      const pts = f && y0 !== y1
        ? [[16, 220], [16, y0], [x, y0], [x, y1], [362, y1], [362, 396]]
        : [[16, 220], [16, f ? y1 : y0], [362, f ? y1 : y0], [362, 396]]
      thread.style.clipPath = ribbon(pts, 10, 2.6, part)
    }
  }

  const put = () => {
    const { right: edge } = now()
    panels.forEach((panel, i) => {
      const d = ring(i - p + 1.5) - 1.5, seen = d > -1 && d < 1.1
      panel.style.visibility = seen ? '' : 'hidden'
      if (seen) panel.style.transform = `translate3d(calc(${d.toFixed(5)} * var(--step)), 0, 0)`
    })
    const still = p === Math.round(p)
    left.style.transform = `scaleY(${still ? 0 : reach(0).toFixed(4)})`
    right.style.transform = `scaleY(${still ? 0 : reach(edge).toFixed(4)})`
    wind()
  }

  // ---- the bead on the line of names walks to the next name in seven seconds; when it gets there, the drawing moves on
  const xs = rows.map((li) => +li.style.getPropertyValue('--x')) // where the names stand, in hundreds of design units
  const spot = (i) => wide.matches
    ? `translateX(${((i === count ? 13.51 : xs[i]) - xs[0]) * 100 * unit}px)`
    : `translateY(${(i * 40 - (i === count ? 6 : 0)) * unit}px)`
  const hold = { mouse: false, keys: false, hidden: document.hidden, away: false } // any of these stops the walk
  const wait = () => { if (walk) Object.values(hold).some(Boolean) ? walk.pause() : walk.play() }
  const run = () => {
    walk?.cancel()
    walk = null
    bead.style.transform = spot(at)
    if (!auto) return
    walk = bead.animate([{ transform: spot(at) }, { transform: spot(at + 1) }], { duration: TURN, fill: 'forwards' })
    walk.onfinish = () => go(Math.round(p) + 1, true)
    wait()
  }
  // the other names: the bead slides to the picked one while the drawing glides. From the last name to the first it goes off
  // the end and comes in at the start
  const slide = (to, ms, over) => {
    const from = getComputedStyle(bead).transform
    walk?.cancel()
    walk = null
    bead.style.transform = spot(to)
    if (calm || !ms) return
    const last = from === 'none' ? spot(0) : from
    const frames = over
      ? [{ transform: last }, { transform: last + ' scale(0)', offset: .4 }, { transform: spot(to) + ' scale(0)', offset: .6 }, { transform: spot(to) }]
      : [{ transform: last }, { transform: spot(to) }]
    bead.animate(frames, { duration: ms, easing: over ? 'linear' : 'cubic-bezier(.45, 0, .2, 1)' })
  }

  // which project is on the stage: its name, its short line and its drawing light up
  const tell = () => {
    const key = order[at]
    for (const el of [...rows, ...words, ...panels]) el.toggleAttribute('data-on', el.dataset.for === key)
    panels.forEach((panel, i) => { panel.inert = i !== at })
    keys.forEach((b, i) => b.setAttribute('aria-pressed', i === at))
  }
  const ease = (t) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
  const slowDown = (t) => 1 - (1 - t) ** 3
  // Glide to a place. A far project takes hardly longer than the next one. After a drag the drawing keeps its speed and only
  // slows down. own: the bead walked there itself.
  const go = (to, own = false, thrown = false) => {
    open()
    cancelAnimationFrame(glide)
    const from = p, far = Math.abs(to - from), was = at
    at = ring(to)
    tell()
    const ms = calm || far < .001 ? 0 : thrown ? 260 + 500 * Math.min(1, far) : far > 1.01 ? FAR : GLIDE
    slide(at, own ? 0 : ms, !own && ring(was + Math.sign(to - from)) === at && Math.abs(was - at) === count - 1)
    if (own && at === 0 && !calm) bead.animate([{ transform: spot(count) }, { transform: spot(count) + ' scale(0)', offset: .4 }, { transform: spot(0) + ' scale(0)', offset: .6 }, { transform: spot(0) }], { duration: ms })
    const done = () => {
      p = at
      put()
      if (auto) run()
    }
    if (!ms) return done()
    let start = 0
    const step = (t) => {
      start ||= t
      const k = Math.min(1, (t - start) / ms)
      if (k === 1) return done()
      p = from + (to - from) * (thrown ? slowDown(k) : ease(k))
      put()
      glide = requestAnimationFrame(step)
    }
    glide = requestAnimationFrame(step)
  }
  const say = () => {
    show.classList.toggle('stopped', !auto)
    button.setAttribute('aria-label', auto ? 'Pause the slides' : 'Play the slides')
  }
  const stop = () => { auto = false; say() }
  const pick = (i) => { // the shorter way round, never more than two projects
    stop()
    const d = ring(i - p + count / 2) - count / 2
    go(Math.round(p + d))
  }
  // with this script the names are buttons that move the stage; without it they are links to the parts further down
  const press = (el, i) => {
    const a = el.querySelector('a'), b = document.createElement('button')
    b.type = 'button'
    b.append(...a.childNodes)
    a.replaceWith(b)
    b.addEventListener('click', () => pick(i))
    return b
  }
  const keys = rows.map(press)
  words.forEach((el) => press(el, order.indexOf(el.dataset.for))) // the three short lines do the same as the names

  button.addEventListener('click', () => {
    if (auto) { stop(); slide(at, 300) } else { auto = true; say(); run() }
  })
  // the slides wait while somebody is looking: the mouse over them, the keyboard in them, another tab, scrolled away
  show.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { hold.mouse = !e.target.closest('.pause'); wait() } })
  for (const el of [stage, one('.names')]) el.addEventListener('pointerleave', () => { hold.mouse = false; wait() })
  show.addEventListener('focusin', (e) => { hold.keys = e.target !== button && e.target.matches(':focus-visible'); wait() })
  show.addEventListener('focusout', () => { hold.keys = false; wait() })
  document.addEventListener('visibilitychange', () => { hold.hidden = document.hidden; wait() })
  new IntersectionObserver(([e]) => { hold.away = !e.isIntersecting; wait() }, { threshold: .3 }).observe(stage)

  // ---- pull the drawing along, with a finger or with the mouse
  let grip = null
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, p, width: panels[0].offsetWidth, on: false, trail: [[e.timeStamp, e.clientX]] }
  })
  stage.addEventListener('pointermove', (e) => {
    if (!grip || e.pointerId !== grip.id) return
    const dx = e.clientX - grip.x
    if (!grip.on) { // a drag starts after 7 pixels to the side
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - grip.y)) return
      grip.on = true
      grip.x = e.clientX
      open()
      cancelAnimationFrame(glide)
      grip.p = p
      stop()
      slide(at, 0)
      stage.setPointerCapture(e.pointerId)
      doc.classList.add('dragging')
      return
    }
    grip.trail.push([e.timeStamp, e.clientX])
    if (grip.trail.length > 6) grip.trail.shift()
    p = clamp(grip.p - dx / grip.width, grip.p - 1.4, grip.p + 1.4)
    put()
  })
  let droppedAt = -1e3
  const drop = (e) => {
    if (!grip || e.pointerId !== grip.id) return
    const g = grip
    grip = null
    if (!g.on) return
    doc.classList.remove('dragging')
    droppedAt = performance.now()
    const [t0, x0] = g.trail[0]
    const speed = e.type === 'pointercancel' ? 0 : (e.clientX - x0) / Math.max(16, e.timeStamp - t0) / g.width
    const home = Math.round(g.p)
    let to = Math.round(p)
    if (Math.abs(speed) > .0006) to = speed < 0 ? Math.ceil(p) : Math.floor(p)
    if (Math.abs(p - home) > .18 && to === home && speed * (home - p) <= 0) to = home + Math.sign(p - home)
    p = p === to ? p + 1e-6 : p
    go(clamp(to, home - 1, home + 1), false, true)
  }
  stage.addEventListener('pointerup', drop)
  stage.addEventListener('pointercancel', drop)
  // A click on a drawing goes where its small "More" link goes, a click on the next one at the edge brings it in. The end of a
  // drag is not a click.
  stage.addEventListener('click', (e) => {
    if (performance.now() - droppedAt < 300) { e.preventDefault(); e.stopPropagation() }
    else if (e.target.closest('.ahead')) pick(ring(at + 1))
    else if (!e.target.closest('a, button')) panels[at].querySelector('.note a').click()
  }, true)

  // ---- the page opens: the styles draw most of it; the line round the short lines is cut to its length here
  const open = () => {
    if (!opening) return
    opening = false
    doc.classList.remove('play')
    wind()
    later(0)
  }
  const start = () => {
    const clock = all('.a1').find((x) => x.getClientRects().length)?.getAnimations()[0]
    const [from, until] = wide.matches ? [1880, 2170] : [630, 840]
    wind(0)
    thread.style.opacity = 0
    const tick = () => {
      if (!opening) { thread.style.opacity = ''; return }
      const t = !clock ? 1e4 : clock.startTime === null ? 0 : document.timeline.currentTime - clock.startTime
      if (t >= from) thread.style.opacity = ''
      wind(clamp((t - from) / (until - from)))
      if (t > 2450) { open(); run() } else requestAnimationFrame(tick)
    }
    tick()
  }

  // ================================================================ the whole of a project opens its page
  // Its name is a real link, for the keyboard and for screen readers. A click anywhere else on the project goes there too,
  // except on another link, on the arena (there a touch looks around) and at the end of selecting text.
  const inNewTab = (href) => window.open(href, '_blank', 'noopener')
  for (const scene of all('.scene')) {
    const link = scene.querySelector('h2 a')
    let down = null
    scene.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY] })
    const elsewhere = (e) => e.target.closest('a, button, .arena')
    // the middle button opens the page in a new tab, as on a link. Without the first line it would start scrolling instead
    scene.addEventListener('mousedown', (e) => { if (e.button === 1 && !elsewhere(e)) e.preventDefault() })
    scene.addEventListener('auxclick', (e) => { if (e.button === 1 && !elsewhere(e)) inNewTab(link.href) })
    scene.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button || elsewhere(e)) return
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
      if (String(getSelection())) return
      if (e.ctrlKey || e.metaKey || e.shiftKey) inNewTab(link.href)
      else link.click()
    })
  }

  // ================================================================ the arena further down
  // Point at it and the view is worked out again from the walls of the plan. The line follows, because it is the edge of the view.
  {
    // the walls as [x, y, width, height] around the middle of the arena
    const WALLS = [
      [-545, -470, 470, 20], [75, -470, 470, 20], [-545, 450, 470, 20], [75, 450, 470, 20], [-545, -450, 20, 900], [525, -450, 20, 900],
      [-85, -545, 170, 20], [-85, -525, 20, 75], [65, -525, 20, 75], [-85, 525, 170, 20], [65, 450, 20, 75], [-85, 450, 20, 75],
      [-180, -280, 120, 20], [60, -280, 120, 20], [60, 260, 120, 20], [-180, 260, 120, 20],
      [-440, -65, 20, 130], [-420, -65, 130, 20], [-420, 45, 130, 20], [420, -65, 20, 130], [290, -65, 130, 20], [290, 45, 130, 20],
      [-185, -150, 20, 90], [165, -150, 20, 90], [-185, 60, 20, 90], [165, 60, 20, 90],
      [-400, 180, 20, 170], [-380, 330, 120, 20], [380, 180, 20, 170], [260, 330, 120, 20],
      [-400, -350, 20, 170], [-380, -350, 120, 20], [380, -350, 20, 170], [260, -350, 120, 20],
    ]
    const sides = WALLS.flatMap(([x, y, w, h]) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]])
    for (let i = 0; i < 20; i++) { // the round pillar in the middle, as twenty short sides
      const a = i / 20 * 6.28319, b = (i + 1) / 20 * 6.28319
      sides.push([46 * Math.cos(a), 46 * Math.sin(a), 46 * Math.cos(b), 46 * Math.sin(b)])
    }
    const px = -320, py = 240, fx = 250, fy = -50 // the player and the other one
    const half = .55 // half the width of what the player sees, in radians
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
    // how far the eye gets in the direction a before it meets a wall
    const sight = (a) => {
      const c = Math.cos(a), n = Math.sin(a)
      let t = 1600
      for (const [x1, y1, x2, y2] of sides) {
        const ex = x2 - x1, ey = y2 - y1, D = c * ey - n * ex
        if (Math.abs(D) < 1e-9) continue
        const u = ((x1 - px) * ey - (y1 - py) * ex) / D, v = ((x1 - px) * n - (y1 - py) * c) / D
        if (u > 0 && v >= -1e-6 && v <= 1.000001 && u < t) t = u
      }
      return t
    }
    for (const arena of all('.arena.live')) {
      const svg = arena.ownerSVGElement, plan = arena.querySelector('g'), m = plan.transform.baseVal.consolidate().matrix
      const edge = all(`[data-l="${svg.classList.contains('ph') ? 'm-' : ''}kill-cone"]`), foe = svg.querySelector('.foe')
      const look = (e) => {
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(plan.getScreenCTM().inverse())
        const aim = Math.atan2(p.y - py, p.x - px), angles = []
        for (let i = -20; i <= 20; i++) angles.push(half * i / 20)
        for (const q of sides) for (let i = 0; i < 4; i += 2) { // and just past every corner, so the edges are sharp
          const a = wrap(Math.atan2(q[i + 1] - py, q[i] - px) - aim)
          if (Math.abs(a) < half) angles.push(a - 1e-4, a, a + 1e-4)
        }
        angles.sort((a, b) => a - b)
        const seen = [[px, py], ...angles.map((a) => { const t = sight(aim + a); return [px + Math.cos(aim + a) * t, py + Math.sin(aim + a) * t] })]
        const d = 'M' + seen.map(([x, y]) => (x * m.a + m.e).toFixed(1) + ' ' + (y * m.a + m.f).toFixed(1)).join('L') + 'Z'
        edge.forEach((x) => x.setAttribute('d', d))
        const toFoe = Math.atan2(fy - py, fx - px)
        foe.classList.toggle('off', Math.abs(wrap(toFoe - aim)) > half || sight(toFoe) < Math.hypot(fx - px, fy - py) - 20)
      }
      arena.addEventListener('pointermove', look)
      arena.addEventListener('pointerdown', look)
    }
  }

  // ================================================================ the line further down
  // It draws itself as far as the screen has come, with a bright nib at its head, and lights up what it reaches. With less
  // movement on, or without this script, all of it is there from the start.
  // It goes down the page with the reader. Round something tall it runs in strands: two more heads leave the line where it
  // passes the top, run down both sides and meet the line again on the ground, so no head has to climb all the way back up.
  // A strand starts at the point of another strand that data-from names, and the first one of a part starts where the last one
  // of the part before it ends.
  let later = () => {}
  let replan = () => {}
  if (draws) {
    const nib = one('.nib'), head = one('.bar'), pens = new Map() // pens: how far each strand has been drawn
    let parts = [], marks = [], last = 0, busy = false, ready = false
    // read all the lines of the page for the size it has now
    const plan = () => {
      for (const q of parts) { pens.set(q.el, q.pen); q.nib.remove() }
      parts = []
      marks = []
      let before = null
      for (const svg of all('.flow')) {
        const box = svg.getBoundingClientRect()
        if (!box.width) continue
        const k = box.width / svg.viewBox.baseVal.width, x0 = box.left, y0 = box.top + scrollY, here = {}
        let q
        const near = (spots, x, y) => spots.reduce((a, b) => Math.hypot(b[0] - x, b[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? b : a)
        for (const el of all('.l:not(.opens)', svg)) {
          const [who, xy] = (el.dataset.from || '').split(':'), up = who ? here[who] : before
          let spots = points(el.getAttribute('d'), 12), at = up ? up.len : 0, lead = 0, low = 0
          if (xy) { // the way from the line to where the strand starts: the nib goes there without drawing
            const p = near(up.spots, ...xy.split(',').map(Number))
            at = p[2]
            lead = Math.hypot(p[0] - spots[0][0], p[1] - spots[0][1])
            spots = [[p[0], p[1], 0], ...spots.map(([x, y, s]) => [x, y, s + lead])]
          }
          // for every point: how far along, how far down the page, and the lowest the strand has been so far
          const way = spots.map(([, y, s]) => [s, y * k + y0, low = Math.max(low, y * k + y0)])
          q = here[el.dataset.l] = { el, twin: all(`.case[data-l="${el.dataset.l}"]`, svg), up, at, lead, len: spots[spots.length - 1][2], pen: pens.get(el) ?? 0, spots, way, k, x0, y0, nib: nib.cloneNode() }
          nib.after(q.nib)
          parts.push(q)
          for (const mark of (el.dataset.m || '').split(' ')) if (mark) { // what lights up when the line gets to a point
            const [name, p] = mark.split(':')
            marks.push([q, near(spots, ...p.split(',').map(Number))[2], all(`[data-on="${name}"]`)])
          }
        }
        before = q
      }
    }
    // how far down the line may draw: most of the screen; at the head and foot of the page nearly all of it
    const limit = () => scrollY + innerHeight * Math.min(.97, .86 + .14 * Math.max(1 - scrollY / 200, scrollY / Math.max(1, doc.scrollHeight - innerHeight)))
    const goal = (q, y) => {
      let g = 0
      for (const [s, , low] of q.way) { if (low > y) break; g = s }
      return g
    }
    const started = (q) => !q.up || q.up.pen >= q.at - .01
    // Every strand goes on for one picture. What is already above the screen, or behind the bar, is simply there: a head that
    // is left behind goes on at the top of the screen
    const move = (ms) => {
      const y = limit(), roof = scrollY + head.offsetHeight + innerHeight * .03
      let rest = 0, moving = false
      for (const q of parts) { q.goal = goal(q, y); rest += Math.max(0, q.goal - q.pen) }
      const far = ms * Math.max(1.6, rest / 420)
      for (const q of parts) {
        if (q.pen >= q.len || !started(q)) continue
        const was = q.pen, i = q.way.findIndex((w) => w[0] >= q.pen)
        if (q.way[i][1] < roof) {
          const w = q.way.slice(i).find((w) => w[1] >= roof)
          q.pen = w ? w[0] : q.len
        }
        q.pen = Math.max(q.pen, Math.min(q.goal, q.pen + far))
        if (q.pen > was) moving = true
      }
      return moving
    }
    const paint = () => {
      for (const q of parts) {
        const on = clamp(q.pen - q.lead, 0, q.len - q.lead), part = q.pen < q.len, live = part && q.pen > 0
        if (q.was !== q.pen) {
          q.was = q.pen
          for (const el of [q.el, ...q.twin]) {
            el.style.visibility = on <= 0 ? 'hidden' : ''
            el.style.strokeDasharray = part ? on + ' ' + q.len : ''
          }
          if (live) {
            const i = Math.max(1, q.spots.findIndex((c) => c[2] >= q.pen)), [a, b] = [q.spots[i - 1], q.spots[i]]
            const t = (q.pen - a[2]) / (b[2] - a[2] || 1)
            q.nib.style.transform = `translate(${mix(a[0], b[0], t) * q.k + q.x0}px, ${mix(a[1], b[1], t) * q.k + q.y0}px)`
          }
        }
        q.nib.classList.toggle('on', live)
      }
      for (const [q, s, els] of marks) els.forEach((el) => el.classList.toggle('lit', q.pen >= s))
    }
    const step = (t) => {
      const on = move(Math.min(50, Math.max(1, t - last)))
      last = t
      paint()
      if (on) requestAnimationFrame(step)
      else busy = false
    }
    const draw = () => {
      if (ready && !busy) { busy = true; last = performance.now(); requestAnimationFrame(step) }
    }
    later = () => { ready = true; draw() }
    replan = () => { plan(); paint(); draw() }
    plan()
    paint()
    doc.classList.add('ready')
    addEventListener('scroll', () => { if (scrollY > innerHeight * .3) ready = true; draw() }, { passive: true })
  }

  // ================================================================ start, and start again when the size changes
  measure()
  put()
  tell()
  say()
  bead.style.transform = spot(0)
  // a link such as /?at=feltro opens on that project and stays there
  const asked = order.indexOf(new URLSearchParams(location.search).get('at'))
  if (asked >= 0) { p = at = asked; stop(); tell(); open(); put() }
  if (opening) start()
  else { later(); run() }

  // a new width of the page: the window, a zoom, a scrollbar that appears. (Not its height: phones change that while scrolling.)
  let width = one('main').offsetWidth, wasWide = wide.matches
  new ResizeObserver(() => {
    const now = one('main').offsetWidth
    if (now === width || plain.matches) return // the plain page has no lines to measure; it starts again in a moment
    width = now
    readUnit()
    const switched = wide.matches !== wasWide // to the other drawing
    if (switched) { wasWide = wide.matches; cancelAnimationFrame(glide); p = at; measure() }
    put()
    if (switched) open() // the opening is timed by the drawing that just went away: what is left of it is simply there
    if (!opening) run()
    replan()
  }).observe(one('main'))

  // the drawings that wait at the side of the stage: fetch them once the page is there, so they are ready when they slide in
  const fetchStage = () => all('.stage img').forEach((img) => { img.fetchPriority = 'high'; img.loading = 'eager' })
  if (document.readyState === 'complete') fetchStage()
  else addEventListener('load', fetchStage)

  doc.dataset.ready = '1' // the page's head waits for this
})()
