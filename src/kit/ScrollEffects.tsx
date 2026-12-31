import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useReduceMotion } from '@/kit/useReduceMotion';

// Screens where the cook's hands are busy or a video fills the view stay still.
export const STILL = /^\/(?:cook|studio|live|shorts|camera|chef)(?:\/|$)|^\/home\/(?:discover|assistant)(?:\/|$)/;
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

// Web only; the phone apps use ScrollMotion. As any page scrolls, each block below the fold rises into place the first time it appears.
// Nothing is hidden ahead of time: a block that never animates is simply visible.
// It uses `translate` and `scale`, so a card's own `transform` keeps working.
export function ScrollEffects() {
  const path = usePathname();
  const reduce = useReduceMotion();
  useEffect(() => {
    if (Platform.OS !== 'web' || reduce || STILL.test(path) || typeof IntersectionObserver === 'undefined' || !Element.prototype.animate) return undefined;
    const seen = new WeakSet<Element>();
    const seenAt = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        seenAt.unobserve(entry.target);
        const delay = Math.round(Math.max(0, entry.boundingClientRect.left) / window.innerWidth * 3) * 80;
        entry.target.animate([{ opacity: 0, translate: '0 64px', scale: '0.96' }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: 900, delay, easing: EASE, fill: 'backwards' });
      }
    });
    const watch = (parent: Element, depth: number) => {
      const fold = window.innerHeight;
      for (const child of Array.from(parent.children)) {
        const box = child.getBoundingClientRect();
        if (box.bottom < 0 || box.height < 24) continue;
        const kids = Array.from(child.children);
        const row = kids.length > 1 && kids.every((kid) => (kid as HTMLElement).offsetHeight >= 120)
          && Math.abs(kids[0].getBoundingClientRect().left - kids[1].getBoundingClientRect().left) > 40;
        if (depth < 9 && (box.height > fold * 0.8 || row) && kids.length) watch(child, depth + 1);
        else if (box.top >= fold && !seen.has(child)) { seen.add(child); seenAt.observe(child); }
      }
    };
    let last = 0;
    let frame = 0;
    const onScroll = (event: Event) => {
      const area = event.target;
      if (frame || !(area instanceof HTMLElement) || area.scrollTop < 1 || area.clientHeight < window.innerHeight * 0.5) return;
      frame = requestAnimationFrame((now) => {
        frame = 0;
        // Photos in the hero fan out as the page moves.
        const open = Math.min(1, area.scrollTop / (area.clientHeight * 0.55));
        area.querySelectorAll<HTMLElement>('[data-fan]').forEach((card) => {
          const place = Number(card.dataset.fan);
          card.style.rotate = `${place * 7 * open}deg`;
          card.style.translate = `${place * 18 * open}px ${Math.abs(place) * 14 * open}px`;
        });
        // Photos marked for zoom settle from slightly large to their real size as they reach the middle.
        area.querySelectorAll<HTMLElement>('[data-zoom]').forEach((photo) => {
          const box = photo.parentElement?.getBoundingClientRect();
          if (!box || box.bottom < 0 || box.top > window.innerHeight) return;
          photo.style.scale = String(1 + 0.16 * Math.min(1, Math.max(0, box.top / window.innerHeight)));
        });
        if (now - last < 200 || getComputedStyle(area).scrollSnapType !== 'none') return;
        last = now;
        watch(area, 0);
      });
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => { document.removeEventListener('scroll', onScroll, { capture: true }); cancelAnimationFrame(frame); seenAt.disconnect(); };
  }, [path, reduce]);
  return null;
}
