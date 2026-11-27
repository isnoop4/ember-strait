// Keyboard, touch and pointer input, reduced to what the flight model asks for: pitch, roll, yaw and
// throttle change in -1..1, brakes, and one-shot actions such as flaps, camera, drop and pause.

const AXIS_KEYS = {
  pitchUp: ['ArrowDown', 'KeyS'],
  pitchDown: ['ArrowUp', 'KeyW'],
  rollLeft: ['ArrowLeft', 'KeyA'],
  rollRight: ['ArrowRight', 'KeyD'],
  yawLeft: ['KeyQ'],
  yawRight: ['KeyE'],
  throttleUp: ['KeyR', 'ShiftLeft', 'ShiftRight', 'Equal'],
  throttleDown: ['KeyF', 'ControlLeft', 'ControlRight', 'Minus'],
  brakes: ['KeyB'],
};

const ACTION_KEYS = {
  KeyG: 'flaps', KeyC: 'camera', Space: 'drop', KeyM: 'mute', KeyP: 'pause', Escape: 'pause', KeyH: 'help', Enter: 'confirm', KeyT: 'restart',
};

export function createInput(target, touchRoot) {
  const held = new Set();
  const actions = [];
  const stick = { x: 0, y: 0, active: false };
  const touchHeld = new Set();
  const smooth = { pitch: 0, roll: 0, yaw: 0 };
  const drag = { dx: 0, dy: 0, wheel: 0, active: false };

  target.addEventListener('keydown', (event) => {
    if (event.repeat) return event.preventDefault();
    held.add(event.code);
    if (ACTION_KEYS[event.code]) actions.push(ACTION_KEYS[event.code]);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  target.addEventListener('keyup', (event) => held.delete(event.code));
  target.addEventListener('blur', () => held.clear());

  if (touchRoot) wireTouch(touchRoot, stick, touchHeld, actions);

  const any = (name) => AXIS_KEYS[name].some((code) => held.has(code)) || touchHeld.has(name);
  const pair = (positive, negative) => (any(positive) ? 1 : 0) - (any(negative) ? 1 : 0);

  return {
    actions,
    drag,
    // Keys are eased towards full deflection so a tap is a nudge and a hold is a firm input.
    read(dt) {
      const want = {
        pitch: stick.active ? stick.y : pair('pitchUp', 'pitchDown'),
        roll: stick.active ? stick.x : pair('rollRight', 'rollLeft'),
        yaw: pair('yawRight', 'yawLeft'),
      };
      for (const axis of ['pitch', 'roll', 'yaw']) {
        const rate = want[axis] === 0 ? 7 : 4.5;
        smooth[axis] += (want[axis] - smooth[axis]) * (1 - Math.exp(-rate * dt));
        if (Math.abs(smooth[axis]) < 0.002) smooth[axis] = 0;
      }
      return { pitch: smooth.pitch, roll: smooth.roll, yaw: smooth.yaw, throttle: pair('throttleUp', 'throttleDown'), brakes: any('brakes') };
    },
    takeActions() {
      return actions.splice(0, actions.length);
    },
    reset() {
      smooth.pitch = smooth.roll = smooth.yaw = 0;
      actions.length = 0;
    },
  };
}

// On-screen stick and buttons. Elements carry data-hold="throttleUp" or data-action="flaps".
function wireTouch(root, stick, touchHeld, actions) {
  const pad = root.querySelector('[data-stick]');
  const knob = pad && pad.querySelector('i');
  if (pad) {
    const move = (event) => {
      const box = pad.getBoundingClientRect();
      const x = ((event.clientX - box.left) / box.width) * 2 - 1;
      const y = ((event.clientY - box.top) / box.height) * 2 - 1;
      const size = Math.max(1, Math.hypot(x, y));
      stick.x = x / size;
      stick.y = y / size; // pulling the stick down the screen raises the nose
      stick.active = true;
      knob.style.transform = `translate(${stick.x * 38}px, ${stick.y * 38}px)`;
    };
    const release = () => {
      stick.x = stick.y = 0;
      stick.active = false;
      knob.style.transform = '';
    };
    pad.addEventListener('pointerdown', (event) => {
      pad.setPointerCapture(event.pointerId);
      move(event);
    });
    pad.addEventListener('pointermove', (event) => stick.active && move(event));
    pad.addEventListener('pointerup', release);
    pad.addEventListener('pointercancel', release);
  }
  for (const button of root.querySelectorAll('[data-hold]')) {
    const name = button.dataset.hold;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      touchHeld.add(name);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => touchHeld.delete(name));
  }
  for (const button of root.querySelectorAll('[data-action]')) {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      actions.push(button.dataset.action);
    });
  }
}

// Dragging on the view looks around; the wheel zooms the chase camera.
export function wireLookAround(surface, drag) {
  surface.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') return;
    drag.active = true;
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove', (event) => {
    if (!drag.active) return;
    drag.dx += event.movementX;
    drag.dy += event.movementY;
  });
  const stop = () => (drag.active = false);
  surface.addEventListener('pointerup', stop);
  surface.addEventListener('pointercancel', stop);
  surface.addEventListener('wheel', (event) => {
    drag.wheel += Math.sign(event.deltaY);
    event.preventDefault();
  }, { passive: false });
}
