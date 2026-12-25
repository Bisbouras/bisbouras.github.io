// The clips: silent loops that load when they come near the screen, stop when they leave it, and can be paused.
// The page holds a plain still picture. This file turns it into the clip. Without it, or with less movement on, the picture stays.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  if (!('IntersectionObserver' in window)) return

  for (const clip of document.querySelectorAll('.clip')) {
    const still = clip.querySelector('img[data-clip]'), button = clip.querySelector('button')
    let video = null, onScreen = false, stopped = false, failed = false

    const update = () => {
      if (!video) return
      if (onScreen && !stopped && !calm.matches && video.src) video.play().catch(() => {})
      else video.pause()
    }
    const load = () => {
      if (video && !video.src && !calm.matches) video.src = video.dataset.src
    }
    // the clip takes the place of the picture: same size, so nothing moves
    const set = () => {
      button.hidden = calm.matches || failed
      if (video || calm.matches || failed) return
      video = document.createElement('video')
      video.muted = video.loop = video.playsInline = true
      video.preload = 'none'
      video.width = 960
      video.height = 600
      video.poster = still.getAttribute('src')
      video.dataset.src = still.dataset.clip
      video.setAttribute('aria-label', still.alt)
      still.replaceWith(video)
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
      video.replaceWith(still)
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
    set()
  }
})()
