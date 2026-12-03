/* Baby Roulette : secousses du téléphone (message flou de l’annonce)
   Même réglage que l’œuf surprise : actif tout de suite sur Android ; sur iPhone, l’autorisation
   doit être demandée pendant un geste, donc au premier tap (ask()). */

const FORCE = 17;       // m/s², au-delà de la gravité
const GAP = 280;        // ms entre deux secousses comptées

export function shakeListener(onShake) {
  const touch = matchMedia("(pointer: coarse)").matches && typeof DeviceMotionEvent !== "undefined";
  const needsPermission = touch && typeof DeviceMotionEvent.requestPermission === "function";
  let on = false, asked = false, last = 0;

  function onMotion(e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    const force = Math.abs(Math.hypot(a.x, a.y, a.z) - 9.81);
    const now = Date.now();
    if (force > FORCE && now - last > GAP) {
      last = now;
      onShake();
    }
  }

  function listen() {
    if (on) return;
    on = true;
    window.addEventListener("devicemotion", onMotion);
  }

  if (touch && !needsPermission) listen();
  if (needsPermission) {
    DeviceMotionEvent.requestPermission().then(s => { if (s === "granted") listen(); }).catch(() => {});
  }

  return {
    touch,
    ask() {
      if (!needsPermission || on || asked) return;
      asked = true;
      DeviceMotionEvent.requestPermission().then(s => { if (s === "granted") listen(); }).catch(() => {});
    },
    stop() {
      window.removeEventListener("devicemotion", onMotion);
      on = false;
    }
  };
}
