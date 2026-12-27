'use client';

import { useEffect } from 'react';

/**
 * Blocks pinch-zoom for the whole app.
 *
 * iOS Safari has ignored `user-scalable=no` / `maximum-scale` since iOS 10, so
 * the viewport meta alone cannot stop a pinch. Safari still fires its own
 * `gesturestart` / `gesturechange` events for a two-finger pinch, and every
 * other mobile browser can be stopped at the touch events. Double-tap zoom is
 * handled in CSS with `touch-action: manipulation`.
 */
export function NoZoom() {
  useEffect(() => {
    const stop = (event: Event) => {
      if (event.cancelable) event.preventDefault();
    };

    // iOS Safari (and iPadOS) proprietary pinch events.
    document.addEventListener('gesturestart', stop, { passive: false });
    document.addEventListener('gesturechange', stop, { passive: false });
    document.addEventListener('gestureend', stop, { passive: false });

    // Anywhere else: a second finger on the glass never magnifies the page.
    const onTouch = (event: TouchEvent) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    };
    document.addEventListener('touchstart', onTouch, { passive: false });
    document.addEventListener('touchmove', onTouch, { passive: false });

    return () => {
      document.removeEventListener('gesturestart', stop);
      document.removeEventListener('gesturechange', stop);
      document.removeEventListener('gestureend', stop);
      document.removeEventListener('touchstart', onTouch);
      document.removeEventListener('touchmove', onTouch);
    };
  }, []);

  return null;
}
