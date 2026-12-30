// Il telefono come volante: inclinarlo sterza, uno scossone fa saltare. I browser danno i sensori solo a una pagina sicura; su iPhone serve anche un
// permesso, che si può chiedere soltanto mentre si tocca lo schermo. Contratto: docs/CONTRATTI.md, sezione 19.
const RAD = Math.PI / 180, GRAVITY = 9.81;
/** Gradi per sterzare tutto, e quanti non contano. */
const FULL = 24, DEAD = 2.5;
/** Scossone: m/s² oltre la gravità, ms tra uno e l'altro, quanto resta premuto il salto e per quanto lo sterzo resta dov'era. */
const SHAKE = 11, REST = 450, PRESS = 110, STILL = 220;
const SILENT = 1500;   // ms: dopo tanto senza una lettura i sensori non ci sono

/** Di quanti gradi è girato verso destra (positivi): conta quanto un lato è più alto dell'altro, quindi vale tenendolo dritto o quasi piatto. */
export function leanOf(beta, gamma, screenAngle) {
  const b = beta * RAD, g = gamma * RAD, s = screenAngle * RAD;
  return Math.asin(Math.max(-1, Math.min(1, Math.cos(b) * Math.sin(g) * Math.cos(s) + Math.sin(b) * Math.sin(s)))) / RAD;
}

export function createMotion(win = globalThis, now = () => performance.now()) {
  let tilt = false, shake = false, listening = false, since = 0, lean = null, shookAt = -1e9, denied = false, asking = false;

  const turned = (e) => {
    if (e.beta === null || e.gamma === null) return;
    if (lean !== null && now() - shookAt < STILL) return;
    lean = leanOf(e.beta, e.gamma, win.screen?.orientation?.angle ?? win.orientation ?? 0);
  };
  const moved = (e) => {
    const a = e.acceleration, g = e.accelerationIncludingGravity, t = now();
    const force = a && a.x !== null ? Math.hypot(a.x, a.y, a.z) : g && g.x !== null ? Math.abs(Math.hypot(g.x, g.y, g.z) - GRAVITY) : 0;
    if (force > SHAKE && t - shookAt >= REST) shookAt = t;
  };
  function listen() {
    if (listening) return;
    listening = true; since = now();
    win.addEventListener('deviceorientation', turned); win.addEventListener('devicemotion', moved);
  }
  function stop() {
    win.removeEventListener?.('touchend', ask);
    if (listening) { win.removeEventListener('deviceorientation', turned); win.removeEventListener('devicemotion', moved); }
    listening = false; lean = null; shookAt = -1e9;
  }
  /** iPhone: alla prima volta che si alza il dito. Il permesso è uno solo per tutti e due i sensori, ma vanno chiesti entrambi. */
  function ask() {
    if (asking || listening) return;
    asking = true;
    Promise.all([win.DeviceOrientationEvent, win.DeviceMotionEvent].map((E) => E?.requestPermission?.() ?? 'granted')).then((all) => {
      denied = all.some((r) => r !== 'granted');
      win.removeEventListener('touchend', ask);
      if (!denied && (tilt || shake)) listen();
    }, () => { /* non era un tocco vero: si riprova al prossimo */ }).finally(() => { asking = false; });
  }

  return {
    /** Qui i sensori si possono avere? */
    get can() { return !!win.isSecureContext && !!win.DeviceOrientationEvent; },
    /** 'va' | 'attesa' | 'negato' | 'muto' (nessuna lettura: il telefono o il browser non li danno). */
    get state() { return lean !== null ? 'va' : denied ? 'negato' : listening && now() - since > SILENT ? 'muto' : 'attesa'; },
    want(options) {
      tilt = options?.tilt === true; shake = options?.shake === true;
      if (!this.can || !(tilt || shake)) stop();
      else if (win.DeviceOrientationEvent.requestPermission && !listening) { denied = false; win.addEventListener('touchend', ask); }
      else listen();
    },
    get tilting() { return tilt && lean !== null; },
    get steer() {
      if (!this.tilting) return 0;
      const a = Math.abs(lean);
      return Math.sign(lean) * Math.min(1, Math.max(0, (a - DEAD) / (FULL - DEAD)));
    },
    /** Il salto è premuto da uno scossone? */
    get hop() { return shake && now() - shookAt < PRESS; },
  };
}
