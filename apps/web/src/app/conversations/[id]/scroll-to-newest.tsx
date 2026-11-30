'use client';

import { useEffect } from 'react';

/** Fallback for browsers without `scroll-initial-target`: open the thread on the newest message. */
export function ScrollToNewest() {
  useEffect(() => {
    if (CSS.supports('scroll-initial-target', 'nearest')) return;
    document.querySelector('.messages > li:last-child')?.scrollIntoView({ behavior: 'instant', block: 'end' });
  }, []);
  return null;
}
