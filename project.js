// The clips: silent loops that load when they come near the screen, stop when they leave it, and can be paused.
// One with a second button has sound too: it starts again from the beginning with it, and is silent again when it leaves the screen.
// The page holds a plain still picture. This file turns it into the clip. Without it, or with less movement on, the picture stays.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const phone = matchMedia('(max-width: 62.49875em)')   // the same line as in project.css
  if (!('IntersectionObserver' in window)) return

  for (const clip of document.querySelectorAll('.clip')) {
    const still = clip.querySelector('img[data-clip]'), button = clip.querySelector('button'), sound = clip.querySelector('.sound')
    const box = still.closest('picture') || still   // a picture with its own file for a phone goes and comes back as a whole
    let video = null, onScreen = false, stopped = false, failed = false
    // a picture that is at the top of the page is waited for: the clip comes after it, not beside it
    let ready = still.loading === 'lazy' || still.complete

    const update = () => {
      if (!video) return
      if (onScreen && !stopped && !calm.matches && video.src) video.play().catch((e) => { if (e.name === 'NotAllowedError' && video && !video.muted) { hear(false); update() } })   // a browser that refuses sound gets the silent clip
      else video.pause()
    }
    const hear = (on) => {
      if (!sound || !video) return
      video.muted = !on
      sound.textContent = on ? 'Sound off' : 'Play with sound'
    }
    const pause = (yes) => {
      stopped = yes
      button.classList.toggle('off', yes)
      button.setAttribute('aria-label', yes ? 'Play the clip' : 'Pause the clip')
    }
    const load = () => {
      // clips wait for the page: in Safari's engine a page whose clip starts earlier may never count as loaded
      if (document.readyState !== 'complete') return addEventListener('load', () => { load(); update() }, { once: true })
      if (video && !video.src && !calm.matches) video.src = (phone.matches && video.dataset.phone) || video.dataset.src
    }
    // the clip takes the place of the picture: same size, so nothing moves
    const set = () => {
      if (!ready) return
      button.hidden = calm.matches || failed
      if (sound) sound.hidden = button.hidden
      if (video || calm.matches || failed) return
      video = document.createElement('video')
      video.muted = video.loop = video.playsInline = true
      video.preload = 'none'
      video.width = still.getAttribute('width') || 960
      video.height = still.getAttribute('height') || 600
      // the picture the browser has already loaded, when the page offers it in more than one size
      video.poster = ((still.srcset || box !== still) && still.currentSrc) || still.getAttribute('src')
      // and behind the clip too: Safari's engine can leave the place empty until the clip has its first picture
      video.style.background = 'url("' + video.poster + '") center / cover no-repeat'
      video.dataset.src = still.dataset.clip
      if (still.dataset.clipPhone) video.dataset.phone = still.dataset.clipPhone
      video.setAttribute('aria-label', still.alt)
      box.replaceWith(video)
      video.addEventListener('error', fail)

      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) load()
      }, { rootMargin: '300px 0px' }).observe(video)

      new IntersectionObserver(([entry]) => {
        onScreen = entry.intersectionRatio >= 0.25
        if (onScreen) load()
        else hear(false)
        update()
      }, { threshold: [0, 0.25] }).observe(video)
    }

    // the clip file did not load: the picture comes back and the button goes. A keyboard that stood on it stays at this clip
    const fail = () => {
      failed = true
      still.loading = 'eager'
      video.replaceWith(box)
      video = null
      if (document.activeElement === button || (sound && document.activeElement === sound)) {
        clip.tabIndex = -1
        clip.focus({ preventScroll: true })
      }
      button.hidden = true
      if (sound) sound.hidden = true
    }

    button.addEventListener('click', () => {
      pause(!stopped)
      update()
    })
    sound?.addEventListener('click', () => {
      if (!video) return
      const on = video.muted
      hear(on)
      if (on) {
        load()
        if (video.currentTime) video.load()   // from the beginning. Not by currentTime: an engine of Safari lost its way there
        pause(false)
        update()
      }
    })
    if (sound) document.addEventListener('visibilitychange', () => { if (document.hidden) hear(false) })
    calm.addEventListener('change', () => {
      set()
      if (onScreen) load()
      update()
    })
    if (ready) set()
    else {
      const arrived = () => {
        if (ready) return
        ready = true
        set()
      }
      still.addEventListener('load', arrived, { once: true })
      still.addEventListener('error', arrived, { once: true })
    }
  }
})()
