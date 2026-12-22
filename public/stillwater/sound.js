'use strict';
// Use one graph for listening and rendering. The recorder keeps gestures locally.
function engine(ctx) {
  const out = ctx.createGain(),
    comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 8;
  comp.attack.value = 0.004;
  comp.release.value = 0.17;
  out.gain.value = 0.62;
  out.connect(comp).connect(ctx.destination);
  const echo = ctx.createDelay(),
    wet = ctx.createGain(),
    damp = ctx.createBiquadFilter();
  echo.delayTime.value = 0.32;
  wet.gain.value = 0.26;
  damp.frequency.value = 2650;
  out.connect(echo).connect(damp).connect(wet);
  wet.connect(echo);
  wet.connect(comp);
  function play({ hz, tone, bright }, time) {
    const adsr = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    filter.Q.value = 0.62;
    filter.frequency.value = 500 + bright * 5800;
    filter.connect(adsr).connect(out);
    const partials = [
      [
        [1, 1],
        [2.002, 0.27],
        [3.01, 0.18],
        [5.016, 0.128],
        [7.041, 0.082],
      ],
      [
        [1, 0.77],
        [0.996, 0.34],
        [2, 0.28],
        [3, 0.14],
        [4, 0.062],
      ],
      [
        [1, 0.95],
        [1.005, 0.2],
        [2, 0.26],
        [3, 0.13],
        [4, 0.085],
        [5, 0.03],
      ],
    ][tone];
    const sources = partials.map(([harm, amp], j) => {
      const osc = ctx.createOscillator(),
        level = ctx.createGain();
      osc.frequency.value = harm * hz;
      level.gain.setValueAtTime(amp, time);
      if (j > 0 && tone !== 1) level.gain.exponentialRampToValueAtTime(0.002, time + 1.7 / j);
      osc.connect(level).connect(filter);
      osc.start(time);
      return osc;
    });
    const attack = [0.008, 0.046, 0.013][tone],
      level = [0.195, 0.165, 0.28][tone];
    const gain = adsr.gain;
    gain.setValueAtTime(0, time);
    gain.linearRampToValueAtTime(level, time + attack);
    gain.setTargetAtTime(level * (tone === 0 ? 0.21 : 0.58), time + attack, 0.35);
    return {
      slide(b, at) {
        filter.frequency.setTargetAtTime(500 + b * 5800, at, 0.019);
      },
      release(at) {
        at = Math.max(at, time + attack + 0.018);
        const fade = [0.31, 0.19, 0.095][tone];
        gain.setTargetAtTime(0, at, fade);
        sources.forEach((o) => o.stop(at + fade * 6));
      },
    };
  }
  return play;
}
function contextForAudio() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch {
    content.innerHTML =
      '<h3 id="dialog-title">Sound is unavailable</h3><p>Open this page in a browser with Web Audio enabled.</p>';
    return null;
  }
}
function wavFile(buffer) {
  const frames = buffer.length,
    rate = buffer.sampleRate,
    samples = buffer.getChannelData(0);
  const bytes = new ArrayBuffer(44 + frames * 2),
    dv = new DataView(bytes);
  function str(i, s) {
    for (let j = 0; j < s.length; j++) dv.setUint8(i + j, s.charCodeAt(j));
  }
  const u16 = (i, n) => dv.setUint16(i, n, true),
    u32 = (i, n) => dv.setUint32(i, n, true);
  str(0, 'RIFF');
  u32(4, bytes.byteLength - 8);
  str(8, 'WAVEfmt ');
  u32(16, 16);
  u16(20, 1);
  u16(22, 1);
  u32(24, rate);
  u32(28, rate * 2);
  u16(32, 2);
  u16(34, 16);
  str(36, 'data');
  u32(40, frames * 2);
  let peak = 0.001;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = Math.min(6, 0.89 / peak);
  for (let i = 0; i < frames; i++) dv.setInt16(44 + 2 * i, Math.round(samples[i] * gain * 32767), true);
  return new Blob([bytes], { type: 'audio/wav' });
}
function instrument() {
  const ctx = contextForAudio();
  if (!ctx) return;
  const play = engine(ctx);
  content.innerHTML = `
  <div class="mast"><span class="spark"></span><h3 id="dialog-title">Stillwater</h3></div>
  <p class="how">Slide across for pitch, up for brightness. Play chords with multiple fingers or the A–K keys.</p>
  <div class="instrument">
    <div class="pad" id="pad" aria-label="Touch instrument, low notes on the left and high notes on the right">
      <canvas id="strings" aria-hidden="true"></canvas>
      <span class="note">D4</span><span id="hz">293.7 Hz</span>
      <span class="axis">D minor pentatonic</span>
    </div>
    <div class="keys"></div>
  </div>
  <div class="controls">
    <div class="tones" role="group" aria-label="Voice">
      <button aria-pressed="true">Glass</button><button aria-pressed="false">Velvet</button><button aria-pressed="false">Bass</button>
    </div>
    <div class="actions"><button id="rec"><i></i>Record</button><button id="loop" disabled>Loop</button><a class="save" aria-disabled="true" download="Stillwater.wav">Save WAV <i class="down"></i></a></div>
  </div>
  <span class="notice" role="status">Record up to 12 seconds. Closing the instrument clears the take.</span>`;
  const letters = 'ASDFGHJK',
    steps = [0, 3, 5, 7, 10, 12, 15, 17],
    labels = ['D', 'F', 'G', 'A', 'C', 'D', 'F', 'G'];
  const keys = $('.keys'),
    pad = $('#pad'),
    rec = $('#rec'),
    loop = $('#loop'),
    save = $('.save'),
    notice = $('.notice');
  let tone = 0,
    chosen = 0,
    lastY = 0.63,
    recording = false,
    begin = 0,
    take = [],
    timer,
    buffer,
    player,
    url,
    disposed = false;
  const held = new Map(),
    traces = [];
  const hz = (i) => 293.6647679 * Math.pow(2, steps[i] / 12 - [0, 1, 2][tone]);
  const label = (i) => labels[i] + (4 + (i >= 4 ? 1 : 0) - [0, 1, 2][tone]);
  function refresh() {
    const active = new Set([...held.values()].map((data) => data.i));
    [...keys.children].forEach((key, i) => {
      key.classList.toggle('on', active.has(i));
      key.firstChild.textContent = label(i);
      key.setAttribute('aria-label', 'Play ' + label(i) + ' with ' + letters[i]);
    });
    $('.note').textContent = label(chosen);
    $('#hz').textContent = hz(chosen).toFixed(1) + ' Hz';
  }
  function end(id) {
    const item = held.get(id);
    if (!item) return;
    held.delete(id);
    item.voice.release(ctx.currentTime);
    item.ev.end = ctx.currentTime;
    refresh();
  }
  const releaseAll = () => [...held.keys()].forEach(end);
  function touch(id, i, b = 0.63, x = (i + 0.5) / 8) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    let item = held.get(id);
    const t = ctx.currentTime;
    if (!item || item.i !== i) {
      end(id);
      const ev = { hz: hz(i), tone, bright: b, start: t, changes: [] };
      const voice = play(ev, t);
      if (recording) take.push(ev);
      item = { i, ev, voice };
      held.set(id, item);
      traces.push({ x, y: 1 - b, t: performance.now() / 1000 });
      if (traces.length > 32) traces.shift();
    } else {
      item.voice.slide(b, t);
      if (recording) item.ev.changes.push([t, b]);
    }
    item.x = x;
    item.y = 1 - b;
    lastY = b;
    chosen = i;
    refresh();
  }
  function handle(e) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = bounded((e.clientX - box.left) / box.width, 0, 0.999);
    const y = e.currentTarget === keys ? 0.67 : bounded(1 - (e.clientY - box.top) / box.height, 0, 1);
    touch(e.pointerId, Math.floor(x * 8), y, x);
  }
  [pad, keys].forEach((el) => {
    el.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      handle(e);
    };
    el.onpointermove = (e) => {
      if (held.has(e.pointerId)) handle(e);
    };
    el.onlostpointercapture = el.onpointercancel = el.onpointerup = (e) => end(e.pointerId);
  });
  function pluck(i, at, duration) {
    const v = play({ hz: hz(i), bright: 0.59, tone }, at);
    v.release(at + duration);
  }
  [...letters].forEach((letter, i) => {
    const key = document.createElement('button');
    key.innerHTML = '<span></span><kbd>' + letter + '</kbd>';
    key.setAttribute('aria-keyshortcuts', letter);
    key.onclick = (e) => {
      if (e.detail === 0) {
        touch(letter, i);
        setTimeout(() => end(letter), 250);
      }
    };
    keys.append(key);
  });
  refresh();
  $$('.tones button').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        releaseAll();
        tone = i;
        $$('.tones button').forEach((b) => b.setAttribute('aria-pressed', b === btn));
        refresh();
        if (!recording) pluck(chosen, ctx.currentTime, 0.28);
      }),
  );
  function keyboard(e) {
    const letter = e.key.toUpperCase();
    if (e.ctrlKey || e.altKey || e.metaKey || !letters.includes(letter) || letter.length !== 1) return;
    if (e.type === 'keyup') end(letter);
    else if (!e.repeat) touch(letter, letters.indexOf(letter));
  }
  document.addEventListener('keydown', keyboard);
  document.addEventListener('keyup', keyboard);
  window.addEventListener('blur', releaseAll);
  function stopLoop() {
    if (player) player.stop();
    player = null;
    loop.textContent = 'Loop';
    loop.classList.remove('on');
  }
  loop.onclick = () => {
    if (player) return stopLoop();
    player = ctx.createBufferSource();
    player.buffer = buffer;
    player.loop = true;
    player.connect(ctx.destination);
    player.start();
    loop.textContent = 'Stop loop';
    loop.classList.add('on');
  };
  async function finish() {
    if (!recording) return;
    recording = false;
    clearInterval(timer);
    releaseAll();
    rec.innerHTML = '<i></i>Record';
    rec.classList.remove('on');
    if (!take.length) {
      notice.textContent = 'No notes yet. Press Record and play a few.';
      return;
    }
    rec.disabled = true;
    notice.textContent = 'Rendering your take…';
    const start = take[0].start,
      duration = Math.max(0.35, Math.min(12, ctx.currentTime - start));
    try {
      const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const offline = new Offline(1, Math.ceil((duration + 2.3) * 44100), 44100),
        render = engine(offline);
      take.forEach((ev) => {
        const v = render(ev, ev.start - start);
        ev.changes.forEach(([t, y]) => v.slide(y, t - start));
        v.release(ev.end - start);
      });
      const full = await offline.startRendering();
      if (disposed) return;
      const raw = full.getChannelData(0);
      const frames = Math.round(duration * 44100);
      buffer = ctx.createBuffer(1, frames, 44100);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < raw.length; i++) data[i % frames] += raw[i];
      url = URL.createObjectURL(wavFile(full));
      save.href = url;
      save.setAttribute('aria-disabled', 'false');
      loop.disabled = false;
      rec.disabled = false;
      notice.textContent =
        duration.toFixed(1) +
        ' s take · Loop to play along. Save WAV includes the echo tail. Record replaces this take.';
    } catch {
      rec.disabled = false;
      notice.textContent = 'Your browser couldn’t render this take. Try again with a shorter phrase.';
    }
  }
  rec.onclick = () => {
    if (recording) return finish();
    stopLoop();
    releaseAll();
    take = [];
    loop.disabled = true;
    if (url) URL.revokeObjectURL(url);
    save.removeAttribute('href');
    save.setAttribute('aria-disabled', 'true');
    rec.innerHTML = '<i></i>Stop';
    rec.classList.add('on');
    recording = true;
    begin = ctx.currentTime;
    notice.textContent = 'Recording · 0.0 / 12 s';
    timer = setInterval(() => {
      const elapsed = ctx.currentTime - begin;
      if (elapsed >= 12 || take.length >= 320) finish();
      else notice.textContent = 'Recording · ' + elapsed.toFixed(1) + ' / 12 s';
    }, 80);
  };
  // A torus knot drawn in projection. Vertical movement changes the tube's twist.
  const stopDraw = surface(
    $('#strings'),
    (c, w, h, t) => {
      const r = Math.min(w * 0.39, h * 0.436);
      for (let k = 1; k < 8; k++) {
        c.strokeStyle = '#c9e1ff30';
        c.beginPath();
        c.moveTo((w * k) / 8, 0);
        c.lineTo((w * k) / 8, h);
        c.stroke();
      }
      held.forEach(({ i, x, y }) => {
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#6db9ff00');
        g.addColorStop(1, '#7bd9ff7a');
        c.fillStyle = g;
        c.fillRect((i * w) / 8, 0, w / 8, h);
        c.fillStyle = 'white';
        c.beginPath();
        c.arc(x * w, y * h, 4.5, 0, tau);
        c.fill();
      });
      if (reduced.matches) t = 0;
      const spin = Math.cos(t * 0.24) * 0.35 + 0.42,
        twist = lastY * 0.58;
      c.save();
      c.translate(w * 0.5, h * 0.5);
      c.rotate(-0.37 + Math.sin(0.33 * t) * 0.18);
      c.globalCompositeOperation = 'lighter';
      c.lineWidth = 0.78;
      for (let k = 0; k < 46; k++) {
        const v = (k * tau) / 46;
        c.strokeStyle =
          'hsla(' +
          (198 + 20 * Math.sin(v)) +
          ',90%,' +
          (70 + 18 * Math.sin(v + 0.4)) +
          '%,' +
          (0.27 + 0.51 * Math.max(0, Math.cos(2 * v))) +
          ')';
        c.beginPath();
        for (let i = 0; i <= 245; i++) {
          const a = (i * tau) / 245,
            b = v + 4 * a + twist + 0.3 * t;
          const radius = 0.592 + 0.281 * Math.cos(3 * a) + 0.14 * Math.cos(b);
          const x = radius * Math.cos(2 * a),
            y = radius * Math.sin(2 * a),
            z = 0.37 * Math.sin(3 * a) + 0.14 * Math.sin(b);
          const scale = r / (1 + (y * Math.sin(spin) + z * Math.cos(spin)) * 0.17);
          c.lineTo(x * scale, (y * Math.cos(spin) - z * Math.sin(spin)) * scale);
        }
        c.stroke();
      }
      c.restore();
      if (!reduced.matches)
        for (const p of traces) {
          const age = t - p.t;
          if (age < 0 || age > 1.2) continue;
          c.strokeStyle = 'rgba(215,249,255,' + (0.8 - age / 1.5) + ')';
          c.lineWidth = 1.35;
          c.beginPath();
          c.arc(p.x * w, p.y * h, age * 180 + 6, 0, tau);
          c.stroke();
        }
    },
    'active',
    36,
  );
  [0, 3, 4, 6].forEach((i, j) => pluck(i, ctx.currentTime + j * 0.114, 0.28));
  return () => {
    disposed = true;
    clearInterval(timer);
    stopLoop();
    stopDraw();
    releaseAll();
    document.removeEventListener('keydown', keyboard);
    document.removeEventListener('keyup', keyboard);
    window.removeEventListener('blur', releaseAll);
    if (url) URL.revokeObjectURL(url);
    ctx.close();
  };
}
