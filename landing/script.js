/* ══════════════════════════════════════════════════════════════
   shadcn/ui Interactive Components Engine
   With Reliable Mobile Background Video Playback
   ══════════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', () => {

  // ─── 1. FORCE AUTOPLAY ON BACKGROUND VIDEOS (MOBILE & DESKTOP) ───
  const bgVideos = document.querySelectorAll('.video-bg');

  bgVideos.forEach(video => {
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');

    const tryPlay = () => {
      const promise = video.play();
      if (promise !== undefined) {
        promise.catch(() => {
          // If browser restricts initial autoplay, start on first user interaction
          const interactionPlay = () => {
            video.play();
            window.removeEventListener('touchstart', interactionPlay);
            window.removeEventListener('click', interactionPlay);
            window.removeEventListener('scroll', interactionPlay);
          };
          window.addEventListener('touchstart', interactionPlay, { once: true, passive: true });
          window.addEventListener('click', interactionPlay, { once: true, passive: true });
          window.addEventListener('scroll', interactionPlay, { once: true, passive: true });
        });
      }
    };

    tryPlay();
  });

  // ─── 2. SHADCN ACCORDION TOGGLE ─────────────────────────────
  const accordionItems = document.querySelectorAll('.accordion-item');

  accordionItems.forEach(item => {
    const trigger = item.querySelector('.accordion-trigger');
    if (trigger) {
      trigger.addEventListener('click', () => {
        const isActive = item.classList.contains('active');

        // Close all other items (Single accordion mode)
        accordionItems.forEach(otherItem => {
          if (otherItem !== item) {
            otherItem.classList.remove('active');
            const otherContent = otherItem.querySelector('.accordion-content');
            if (otherContent) otherContent.classList.add('hidden');
          }
        });

        // Toggle current item
        const content = item.querySelector('.accordion-content');
        if (isActive) {
          item.classList.remove('active');
          if (content) content.classList.add('hidden');
        } else {
          item.classList.add('active');
          if (content) content.classList.remove('hidden');
        }
      });
    }
  });

});
