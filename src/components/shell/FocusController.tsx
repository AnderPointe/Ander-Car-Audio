'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useUiStore } from '@/store/useBuildStore';

/**
 * After a warning navigates to a section, waits for the target control to
 * mount, then scrolls to it, focuses it and flashes an outline.
 */
export function FocusController() {
  const focus = useUiStore((s) => s.focus);
  const clear = useUiStore((s) => s.clearFocus);
  const pathname = usePathname();

  useEffect(() => {
    if (!focus) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const attempt = () => {
      const el = document.getElementById(focus.control);
      if (el) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
        el.focus({ preventScroll: true });
        const box = el.closest('label') ?? el;
        box.classList.add('aa-focus-flash');
        setTimeout(() => box.classList.remove('aa-focus-flash'), 1600);
        clear();
      } else if (tries++ < 40) {
        timer = setTimeout(attempt, 50);
      } else {
        clear();
      }
    };
    attempt();
    return () => clearTimeout(timer);
  }, [focus, pathname, clear]);

  return null;
}
