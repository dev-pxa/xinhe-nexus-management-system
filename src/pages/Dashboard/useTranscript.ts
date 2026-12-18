import type { Message } from '@/services/aiTypes';
import { useLayoutEffect, useRef, useState } from 'react';

export function useTranscript(
  messages: Message[],
  loading: boolean,
  storage: string,
  conversation: string,
) {
  const frame = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const restoreScroll = useRef<string | null>(null);
  const lastSeen = useRef('');
  const [away, setAway] = useState(false);
  const remaining = (el: HTMLElement) =>
    el.scrollHeight - el.clientHeight - el.scrollTop;
  const remember = (el: HTMLElement) => {
    stick.current = remaining(el) < 48;
    setAway(!stick.current);
    if (conversation && !loading)
      sessionStorage.setItem(
        storage + '.scroll.' + conversation,
        String(el.scrollTop),
      );
  };
  const bottom = () => {
    const el = scroller.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      remember(el);
    }
  };
  function reset(id: string) {
    restoreScroll.current = id
      ? sessionStorage.getItem(storage + '.scroll.' + id)
      : null;
    lastSeen.current = '';
    stick.current = true;
    setAway(false);
  }
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || loading || !messages.length) return;
    const last = messages[messages.length - 1];
    const changed = lastSeen.current !== last.id;
    lastSeen.current = last.id;
    if (restoreScroll.current !== null) {
      el.scrollTop = Number(restoreScroll.current);
      restoreScroll.current = null;
    } else if (stick.current) {
      const card = el.querySelector<HTMLElement>('.ai-message:last-child');
      if (
        changed &&
        card &&
        last.role === 'assistant' &&
        card.offsetHeight > el.clientHeight - 32
      ) {
        el.scrollTop +=
          card.getBoundingClientRect().top -
          el.getBoundingClientRect().top -
          10;
      } else el.scrollTop = el.scrollHeight;
    }
    remember(el);
  }, [messages, loading, conversation]);

  useLayoutEffect(() => {
    const box = frame.current,
      el = scroller.current;
    if (!box || !el) return;
    const vv = window.visualViewport;
    let raf = 0;
    const align = () => {
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        el.contains(active) &&
        active.matches('input,textarea,[contenteditable=true]')
      ) {
        const r = active.getBoundingClientRect(),
          area = el.getBoundingClientRect();
        if (r.bottom > area.bottom - 12)
          el.scrollTop += r.bottom - area.bottom + 12;
        else if (r.top < area.top + 12) el.scrollTop += r.top - area.top - 12;
      } else if (stick.current) el.scrollTop = el.scrollHeight;
      setAway(remaining(el) >= 48);
    };
    const size = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (vv && vv.scale === 1) {
          // Only lift the content obscured by a keyboard. Some browsers already
          // shrink 100dvh, while others resize only the visual viewport.
          const bottom = box.getBoundingClientRect().bottom;
          const inset = Math.max(
            0,
            Math.round(bottom - vv.offsetTop - vv.height),
          );
          box.style.setProperty('--ai-keyboard-inset', inset + 'px');
        } else box.style.removeProperty('--ai-keyboard-inset');
        align();
      });
    };
    const observer = new ResizeObserver(align);
    observer.observe(el);
    vv?.addEventListener('resize', size);
    vv?.addEventListener('scroll', size);
    window.addEventListener('resize', size);
    box.addEventListener('focusin', size);
    size();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      vv?.removeEventListener('resize', size);
      vv?.removeEventListener('scroll', size);
      window.removeEventListener('resize', size);
      box.removeEventListener('focusin', size);
    };
  }, []);
  return {
    frame,
    scroller,
    stick,
    reset,
    away,
    bottom,
    onScroll: () => {
      if (!loading && scroller.current) remember(scroller.current);
    },
  };
}
