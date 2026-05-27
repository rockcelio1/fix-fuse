import { useState, useEffect } from 'react';

export function useScrollRestoration(containerId?: string) {
  useEffect(() => {
    const key = `scroll_${containerId || 'window'}_${window.location.pathname}`;
    const savedPosition = localStorage.getItem(key);
    
    const container = containerId ? document.getElementById(containerId) : window;
    
    if (savedPosition && container) {
      const pos = JSON.parse(savedPosition);
      if (container === window) {
        window.scrollTo(pos.x, pos.y);
      } else {
        (container as HTMLElement).scrollLeft = pos.x;
        (container as HTMLElement).scrollTop = pos.y;
      }
    }

    const handleScroll = () => {
      const pos = container === window 
        ? { x: window.scrollX, y: window.scrollY }
        : { x: (container as HTMLElement).scrollLeft, y: (container as HTMLElement).scrollTop };
      
      localStorage.setItem(key, JSON.stringify(pos));
    };

    const target = containerId ? document.getElementById(containerId) : window;
    target?.addEventListener('scroll', handleScroll, { passive: true });
    
    return () => {
      target?.removeEventListener('scroll', handleScroll);
    };
  }, [containerId, window.location.pathname]);
}
