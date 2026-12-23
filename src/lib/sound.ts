let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  return audioCtx;
}

function unlock() {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
}

function tone(freq: number, start: number, duration: number, gainValue = 0.07, type: OscillatorType = 'sine') {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
    gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + duration + 0.03);
  } catch { /* audio is optional */ }
}

export function playChime(kind: 'new-order' | 'update' | 'success' | 'warning' = 'update') {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
  if (kind === 'new-order') {
    [0, 0.28, 0.56, 0.95, 1.23, 1.51].forEach((t, i) => {
      tone(i % 2 === 0 ? 880 : 1175, t, 0.18, 0.08, 'triangle');
    });
  } else if (kind === 'success') {
    tone(660, 0, 0.14, 0.06);
    tone(880, 0.13, 0.18, 0.06);
    tone(1100, 0.27, 0.22, 0.05);
  } else if (kind === 'warning') {
    tone(440, 0, 0.16, 0.06, 'square');
    tone(330, 0.18, 0.22, 0.05, 'square');
  } else {
    tone(740, 0, 0.12, 0.055);
    tone(980, 0.12, 0.16, 0.05);
  }
}

export async function askNotifications(): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch { /* ignore */ }
  }
}

export function browserNotify(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    if (document.hidden) {
      new Notification(title, { body, icon: '/icons/icon-192.png', tag: 'bottleroute-order' });
    }
  } catch { /* some mobile browsers allow notifications only from a service worker */ }
}
