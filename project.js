// The clips: silent loops that load when they come near the screen, stop when they leave it, and can be paused.
// The page holds a plain still picture. This file turns it into the clip. Without it, or with less movement on, the picture stays.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const phone = matchMedia('(max-width: 62.49875em)')   // the same line as in project.css
  if (!('IntersectionObserver' in window)) return

  for (const clip of document.querySelectorAll('.clip')) {
    const still = clip.querySelector('img[data-clip]'), button = clip.querySelector('button')
    const box = still.closest('picture') || still   // a picture with its own file for a phone goes and comes back as a whole
    let video = null, onScreen = false, stopped = false, failed = false
    // a picture that is at the top of the page is waited for: the clip comes after it, not beside it
    let ready = still.loading === 'lazy' || still.complete

    const update = () => {
      if (!video) return
      if (onScreen && !stopped && !calm.matches && video.src) video.play().catch(() => {})
      else video.pause()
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
      if (video || calm.matches || failed) return
      video = document.createElement('video')
      video.muted = video.loop = video.playsInline = true
      video.preload = 'none'
      video.width = still.getAttribute('width') || 960
      video.height = still.getAttribute('height') || 600
      // the picture the browser has already loaded, when the page offers it in more than one size
      video.poster = ((still.srcset || box !== still) && still.currentSrc) || still.getAttribute('src')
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
        update()
      }, { threshold: [0, 0.25] }).observe(video)
    }

    // the clip file did not load: the picture comes back and the button goes. A keyboard that stood on it stays at this clip
    const fail = () => {
      failed = true
      still.loading = 'eager'
      video.replaceWith(box)
      video = null
      if (document.activeElement === button) {
        clip.tabIndex = -1
        clip.focus({ preventScroll: true })
      }
      button.hidden = true
    }

    button.addEventListener('click', () => {
      stopped = !stopped
      button.classList.toggle('off', stopped)
      button.setAttribute('aria-label', stopped ? 'Play the clip' : 'Pause the clip')
      update()
    })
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
