import { useState, useEffect } from 'react';

export function useScrollRestoration(containerId?: string) {
  useEffect(() => {
    // Com Hash History, o pathname do window é sempre "/", a rota real está no hash
    const currentRoute = window.location.hash || window.location.pathname;
    const key = `scroll_${containerId || 'window'}_${currentRoute}`;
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
  }, [containerId, window.location.hash, window.location.pathname]);
}
