import { useEffect } from 'react';
import { reportTabSwitch } from '../api/client.js';

const MIN_SECONDS_AWAY = 3; // isse kam time ko ignore karo (galti se click)

export default function TabWatcher() {
  useEffect(() => {
    let leftAt = null;

    const left = () => {
      if (leftAt !== null) return;
      leftAt = Date.now();
    };

    const back = () => {
      if (leftAt === null) return;
      const seconds = Math.round((Date.now() - leftAt) / 1000);
      leftAt = null;
      if (seconds >= MIN_SECONDS_AWAY) {
        console.log(`[TabWatcher] away ${seconds}s -> reporting`);
        reportTabSwitch(seconds).catch(() => {});
      }
    };

    const onVisibility = () => (document.hidden ? left() : back());

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', left);
    window.addEventListener('focus', back);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', left);
      window.removeEventListener('focus', back);
    };
  }, []);

  return null;
}