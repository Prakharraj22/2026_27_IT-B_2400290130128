import { useLayoutEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);

export function useFlight(ref: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const root = ref.current!;
    const select = gsap.utils.selector(root);
    const media = gsap.matchMedia();
    media.add(
      '(prefers-reduced-motion: no-preference)',
      () => {
        const desktop = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
        const lenis = desktop ? new Lenis({ lerp: 0.105, anchors: true }) : null;
        const tick = (time: number) => lenis?.raf(time * 1000);
        if (lenis) {
          lenis.on('scroll', ScrollTrigger.update);
          gsap.ticker.add(tick);
        }
        const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
        intro
          .from('.flight-scene', { scale: 1.15, duration: 1.65, ease: 'power2.out' })
          .from('.flight-hero', { clipPath: 'inset(38% 0% 38% 0%)', duration: 1.15 }, 0)
          .from('.flight-nav > *', { y: -22, opacity: 0, stagger: 0.1, duration: 0.7 }, 0.28)
          .from('.flight-copy p', { y: 12, opacity: 0, stagger: 0.38, duration: 0.75 }, 0.35)
          .from(
            '.flight h1 span',
            { yPercent: 52, rotationX: -85, opacity: 0, stagger: 0.04, duration: 0.78 },
            0.4,
          )
          .from('.flight-down,.flight-explore', { y: 12, opacity: 0, duration: 0.6 }, 0.92);
        gsap
          .timeline({
            scrollTrigger: { trigger: '.flight-track', start: 'top top', end: 'bottom top', scrub: 0.4 },
          })
          .to('.flight-copy', { yPercent: -130, scale: 0.8, opacity: 0, duration: 0.34 }, 0)
          .to('.flight-down,.flight-explore,.push', { autoAlpha: 0, duration: 0.22 }, 0)
          .to('.flight-hero', { scale: 1.24, transformOrigin: '50% 55%', duration: 1, ease: 'none' }, 0)
          .to('.flight-hero', { opacity: 0, duration: 0.54 }, 0.36);
        select('h2').forEach((el) => {
          gsap.from(el, {
            clipPath: 'inset(0 0 100% 0)',
            y: 42,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 95%', end: 'top 62%', scrub: 0.5 },
          });
        });
        const journey = { trigger: '.flight-journey', start: 'top 70%', end: 'bottom 40%', scrub: 0.6 };
        gsap.to('.flight-ring', { rotation: 320, ease: 'none', scrollTrigger: journey });
        gsap.from('.flight-planet', {
          scale: 0.68,
          yPercent: 20,
          scrollTrigger: { ...journey, end: 'top 10%' },
        });
        gsap.from('.flight-panel', {
          rotationY: -28,
          rotationX: 12,
          transformPerspective: 950,
          y: 65,
          scrollTrigger: { ...journey, start: 'top 95%', end: 'top 22%' },
        });
        gsap.from('.flight-meter i', {
          scaleX: 0,
          scrollTrigger: { trigger: '.flight-panel', start: 'top 78%' },
          duration: 1.2,
        });
        select('.flight-journey li').forEach((el) => {
          gsap.from(el.children, {
            x: 24,
            y: 24,
            opacity: 0.12,
            stagger: 0.14,
            scrollTrigger: { trigger: el, start: 'top 93%', end: 'top 52%', scrub: 0.45 },
          });
        });
        gsap.from('.flight-row', {
          y: 36,
          opacity: 0.25,
          stagger: 0.09,
          duration: 0.8,
          ease: 'power2.out',
          scrollTrigger: { trigger: '.flight-row', start: 'top 92%', once: true },
        });
        gsap.from('.flight-horizon', {
          yPercent: 26,
          scaleX: 0.72,
          ease: 'none',
          scrollTrigger: { trigger: '.flight-end', start: 'top 90%', end: 'bottom bottom', scrub: 0.6 },
        });
        const video = root.querySelector<HTMLVideoElement>('.head')!;
        const hero = root.querySelector<HTMLElement>('.flight-hero')!;
        const pointer = select('.flight-pointer')[0];
        const events = new AbortController();
        const options = { signal: events.signal };
        if (desktop) {
          let aim = 0.5;
          const seek = () => {
            if (!video.seeking && video.readyState >= 1 && Number.isFinite(video.duration)) {
              const time = aim * (video.duration - 0.04);
              if (Math.abs(time - video.currentTime) > 0.035) video.currentTime = time;
            }
          };
          video.addEventListener('loadedmetadata', seek, options);
          video.addEventListener(
            'seeked',
            () => {
              video.style.opacity = '1';
              seek();
            },
            options,
          );
          video.preload = 'auto';
          video.src = '/flight/head.mp4';
          video.load();
          const x = gsap.quickTo(pointer, 'x', { duration: 0.32, ease: 'power3.out' });
          const y = gsap.quickTo(pointer, 'y', { duration: 0.32, ease: 'power3.out' });
          hero.addEventListener(
            'pointermove',
            (e) => {
              aim = gsap.utils.clamp(0, 1, 0.5 + (e.clientX - innerWidth / 2) / (innerHeight * 1.28));
              seek();
              x(e.clientX);
              y(e.clientY);
              pointer.style.opacity = '.65';
            },
            options,
          );
          hero.addEventListener(
            'pointerleave',
            () => {
              aim = 0.5;
              seek();
              pointer.style.opacity = '0';
            },
            options,
          );
          window.addEventListener(
            'scroll',
            () => {
              pointer.style.opacity = '0';
            },
            options,
          );
          root.querySelectorAll<HTMLElement>('.magnetic').forEach((button) => {
            const moveX = gsap.quickTo(button, 'x', { duration: 0.32 });
            const moveY = gsap.quickTo(button, 'y', { duration: 0.32 });
            button.addEventListener(
              'pointermove',
              (e: PointerEvent) => {
                const rect = button.getBoundingClientRect();
                moveX((e.clientX - rect.left - rect.width / 2) * 0.14);
                moveY((e.clientY - rect.top - rect.height / 2) * 0.2);
              },
              options,
            );
            button.addEventListener(
              'pointerleave',
              () => {
                moveX(0);
                moveY(0);
              },
              options,
            );
          });
        }
        return () => {
          events.abort();
          video.removeAttribute('src');
          video.load();
          video.style.opacity = '0';
          pointer.style.opacity = '0';
          gsap.ticker.remove(tick);
          lenis?.destroy();
        };
      },
      root,
    );
    return () => media.revert();
  }, [ref]);
}
