import { useEffect, useRef, useState } from 'react';
import { getAlerts } from '../api/client.js';

const POLL_MS = 1000; // how often we ask the backend for new alerts
const SHOW_MS = 7000; // how long a popup stays on screen

const TITLES = {
  STUDENT_AWAY: 'Student away',
  LOOKING_AWAY: 'Looking away',
  DROWSINESS: 'Drowsiness detected',
  PHONE: 'Phone detected',
  TOO_CLOSE: 'Too close to screen',
  POOR_POSTURE: 'Poor posture',
  TAB_SWITCH: 'Left study tab',
};

// What the computer says out loud (short and friendly).
const SPOKEN = {
  STUDENT_AWAY: 'You seem to be away from the screen.',
  LOOKING_AWAY: 'Please look at the screen.',
  DROWSINESS: 'You look sleepy. Take a short break.',
  PHONE: 'Please put your phone away.',
  TOO_CLOSE: 'You are too close to the screen. Please move back.',
  POOR_POSTURE: 'Please sit up straight.',
  TAB_SWITCH: 'Please stay on your study tab.',
};

const VOICE_ON = true; // set to false to turn the voice off

function speak(alert) {
  try {
    if (!VOICE_ON || !('speechSynthesis' in window)) return;
    const text = SPOKEN[alert.alert_type] ?? alert.message;
    window.speechSynthesis.cancel(); // don't pile up old sentences
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-IN';
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  } catch {
    /* voice is optional */
  }
}

function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
    osc.onended = () => ctx.close();
  } catch {
    /* sound is optional */
  }
}

export default function AlertToaster() {
  const [toasts, setToasts] = useState([]);
  const lastId = useRef(null); // highest alert id already seen

  const dismiss = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

  useEffect(() => {
    let alive = true;
    const timers = [];

    const poll = async () => {
      try {
        const rows = await getAlerts({ limit: 10 });
        if (!alive || !Array.isArray(rows)) return;

        const maxId = rows.reduce((m, a) => Math.max(m, a.id), 0);

        // First poll: just remember what already exists, don't pop old alerts.
        if (lastId.current === null) {
          lastId.current = maxId;
          return;
        }

        const fresh = rows
          .filter((a) => a.id > lastId.current)
          .sort((a, b) => a.id - b.id);
        if (fresh.length === 0) return;

        lastId.current = maxId;
        setToasts((prev) => [...prev, ...fresh].slice(-4));
        fresh.forEach((a) => timers.push(setTimeout(() => dismiss(a.id), SHOW_MS)));
                // Doosre tab / window mein ho to awaaz nahi bajegi
        if (!document.hidden && document.hasFocus()) {
          beep();
          speak(fresh[fresh.length - 1]); // say the newest alert
        }
      } catch {
        /* backend offline: Layout already shows that */
      }
    };

    poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
      timers.forEach(clearTimeout);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.severity === 'critical' ? 'critical' : 'warning'}`}>
          <div className="toast-body">
            <div className="toast-title">{TITLES[t.alert_type] ?? t.alert_type}</div>
            <div className="toast-msg">{t.message}</div>
          </div>
          <button className="toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss alert">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}