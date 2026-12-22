'use strict';
function studyHead(title, summary) {
  return (
    '<div class="mast"><span class="spark"></span><h3 id="dialog-title">' +
    title +
    '</h3></div><p class="how">' +
    summary +
    '</p>'
  );
}
function external(url, label) {
  return (
    '<a class="inline" href="' +
    url +
    '" rel="noopener" target="_blank">' +
    label +
    '<i class="ne"></i></a>'
  );
}
function beat() {
  const ctx = contextForAudio();
  if (!ctx) return;
  content.innerHTML =
    studyHead(
      'ICY Studio',
      'Tap the squares to move the kick, thin out the hats, or change the melody. Hit play to hear your bar.',
    ) +
    `
    <div id="machine"><div id="beats"></div>
    <div class="tempo"><button id="start" class="solid">Play</button>
    <label><input type="range" id="bpm" min="65" max="155" value="90" step="1" aria-label="Tempo"><output>90 BPM</output></label></div></div>
    <div class="controls"><button class="outline" id="restore">Reset pattern</button><button class="outline" id="clear">Clear</button></div>
    <p class="postscript">I use ICY Studio to catch an idea while it’s still a rhythm in my head. This pocket version fits a bar into sixteen steps.</p>`;
  const lanes = ['Keys', 'Hat', 'Rim', 'Kick'];
  const defaults = [
    [0, 3, 6, 10, 12, 15],
    [0, 2, 4, 6, 7, 8, 10, 12, 14, 15],
    [4, 12],
    [0, 3, 7, 10, 14],
  ];
  const active = lanes.map(() => Array(16).fill(false));
  const out = ctx.createGain();
  out.gain.value = 0.51;
  out.connect(ctx.destination);
  const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.18), ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let j = 0; j < d.length; j++) d[j] = 2 * Math.random() - 1;
  const pitches = [
    293.66, 349.23, 440, 523.25, 392, 349.23, 440, 349.23, 261.63, 293.66, 392, 440, 349.23, 293.66, 220,
    261.63,
  ];
  function hit(lane, index, t) {
    function env(level, duration) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(level, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      g.connect(out);
      return g;
    }
    if (lane === 0 || lane === 3 || lane === 2) {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(lane === 0 ? pitches[index] : lane === 2 ? 370 : 164, t);
      if (lane === 3) osc.frequency.exponentialRampToValueAtTime(47, t + 0.067);
      if (lane === 0) osc.type = 'triangle';
      osc.connect(env([0.37, 0, 0.35, 0.82][lane], [0.88, 0, 0.08, 0.48][lane]));
      osc.start(t);
      osc.stop(t + 0.9);
    }
    if (lane === 1 || lane === 2) {
      const src = ctx.createBufferSource(),
        f = ctx.createBiquadFilter();
      src.buffer = noise;
      f.type = lane === 1 ? 'highpass' : 'bandpass';
      f.frequency.value = lane === 1 ? 7300 : 2200;
      src
        .connect(f)
        .connect(env(lane === 1 ? (index % 2 ? 0.105 : 0.195) : 0.43, lane === 1 ? 0.079 : 0.155));
      src.start(t);
    }
  }
  let timer,
    step = 0,
    at = 0;
  const clocks = new Set(),
    cells = [];
  lanes.forEach((lane, i) => {
    const l = document.createElement('div');
    l.textContent = lane;
    $('#beats').append(l);
    cells[i] = [];
    for (let j = 0; j < 16; j++) {
      const el = document.createElement('button');
      cells[i].push(el);
      $('#beats').append(el);
      el.setAttribute('aria-label', lane + ' step ' + (j + 1));
      el.style.setProperty('--c', ['#79b8ff', '#c6e8fc', '#96d7bf', '#f2ac79'][i]);
      el.onclick = () => {
        active[i][j] = !active[i][j];
        el.setAttribute('aria-pressed', active[i][j]);
        if (active[i][j] && !timer) hit(i, j, ctx.currentTime);
      };
    }
  });
  function pattern(reset) {
    cells.forEach((row, i) =>
      row.forEach((btn, j) => {
        active[i][j] = reset && defaults[i].includes(j);
        btn.setAttribute('aria-pressed', active[i][j]);
      }),
    );
  }
  pattern(true);
  function mark(n) {
    cells.forEach((row) => row.forEach((btn, i) => btn.classList.toggle('now', i === n)));
  }
  function schedule() {
    if (at < ctx.currentTime - 0.1) at = ctx.currentTime;
    while (at < ctx.currentTime + 0.08) {
      const n = step;
      active.forEach((row, i) => {
        if (row[n]) hit(i, n, at);
      });
      const id = setTimeout(
        () => {
          clocks.delete(id);
          mark(n);
        },
        Math.max(0, (at - ctx.currentTime) * 1000),
      );
      clocks.add(id);
      at += 15 / Number($('#bpm').value);
      step = (step + 1) % 16;
    }
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    clocks.forEach(clearTimeout);
    clocks.clear();
    mark(-1);
    $('#start').textContent = 'Play';
  }
  $('#start').onclick = () => {
    if (timer) return stop();
    ctx.resume();
    step = 0;
    at = ctx.currentTime + 0.015;
    schedule();
    timer = setInterval(schedule, 24);
    $('#start').textContent = 'Stop';
  };
  $('#restore').onclick = () => pattern(true);
  $('#clear').onclick = () => pattern(false);
  $('#bpm').oninput = (e) => ($('#machine output').textContent = e.target.value + ' BPM');
  const visibility = () => {
    if (document.hidden) stop();
  };
  document.addEventListener('visibilitychange', visibility);
  return () => {
    stop();
    document.removeEventListener('visibilitychange', visibility);
    ctx.close();
  };
}
function circleStudy() {
  content.innerHTML =
    studyHead(
      'Consilience',
      'The two blue dots always share a height. Watch a circle draw a sine wave, or pause and change the angle.',
    ) +
    `
    <div id="projection"><canvas id="circle" aria-label="Unit circle projected onto a sine curve"></canvas><output></output></div>
    <div class="controls"><button id="run" class="solid">Pause</button><label>Angle <input type="range" min="0" max="360" value="50" id="phase"></label>
    <label>Speed <input type="range" min="1" max="12" value="4" id="speed"></label></div>
    ` +
    external('https://consilience-generative-mathematics.vercel.app/', 'Open Consilience');
  let angle = 50,
    run = !reduced.matches,
    last;
  function setRun(state) {
    run = state;
    $('#run').textContent = run ? 'Pause' : 'Play';
  }
  setRun(run);
  $('#run').onclick = () => setRun(!run);
  $('#phase').oninput = (e) => {
    setRun(false);
    angle = Number(e.target.value);
  };
  const stop = surface(
    $('#circle'),
    (c, w, h, t) => {
      if (run) {
        angle = (angle + Math.min(0.07, t - (last ?? t)) * Number($('#speed').value) * 16) % 360;
        $('#phase').value = angle;
      }
      last = t;
      const a = (angle * Math.PI) / 180,
        r = Math.min(h * 0.362, w * 0.153),
        ox = r * 1.34,
        oy = h * 0.5,
        base = ox + 1.43 * r;
      const len = w - base - 0.38 * r,
        x = ox + r * Math.cos(a),
        y = oy - r * Math.sin(a);
      function line(x, y, u, v, color, width = 1) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(u, v);
        c.stroke();
      }
      function dot(x, y) {
        c.fillStyle = '#144fb4';
        c.beginPath();
        c.arc(x, y, 5, 0, tau);
        c.fill();
      }
      c.strokeStyle = '#6288ab35';
      c.lineWidth = 0.8;
      for (let i = 0; i < w; i += 22) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i, h);
        c.stroke();
      }
      for (let i = oy % 22; i < h; i += 22) {
        c.beginPath();
        c.moveTo(0, i);
        c.lineTo(w, i);
        c.stroke();
      }
      line(0, oy, w, oy, '#4e6984aa');
      line(ox, oy - r * 1.26, ox, oy + r * 1.26, '#4e6984aa');
      c.beginPath();
      c.arc(ox, oy, r, 0, tau);
      c.strokeStyle = '#375f83';
      c.lineWidth = 1.6;
      c.stroke();
      c.beginPath();
      c.strokeStyle = '#164da9';
      c.lineWidth = 2.2;
      for (let i = 0; i <= 300; i++)
        c.lineTo(base + (len * i) / 300, oy - r * Math.sin(a - (tau * 1.55 * i) / 300));
      c.stroke();
      c.setLineDash([5, 4]);
      line(x, y, base, y, '#164da9', 1.3);
      c.setLineDash([]);
      line(ox, oy, x, y, '#164da9', 2);
      dot(x, y);
      dot(base, y);
      $('#projection output').textContent = 'sin(' + angle.toFixed(1) + '°) = ' + Math.sin(a).toFixed(3);
    },
    'active',
    30,
  );
  return stop;
}
function framing() {
  content.innerHTML =
    studyHead(
      'Photogression',
      'I keep going back to the same water. Try moving the frame until you notice something different.',
    ) +
    `
    <div id="frame" class="guides"><img alt="An egret perched behind branches" draggable="false"></div>
    <div class="controls"><label>Zoom <input id="zoom" type="range" min="1" max="3" step=".01" value="1"></label>
    <button class="outline" id="guides" aria-pressed="true">Grid on</button><button class="outline" id="recenter">Reset</button></div>
    <div class="notice">Drag the photo or use the arrow keys to reframe it.</div>` +
    external('https://photogression.icyclearer.com/', 'Open Photogression');
  const frame = $('#frame'),
    img = $('#frame img');
  img.src = imgPath('egret-branches');
  frame.tabIndex = 0;
  let x = 0,
    y = 0,
    anchor;
  function update() {
    const scale = Number($('#zoom').value);
    const w = frame.clientWidth * scale,
      h = (w * 4) / 3;
    x = bounded(x, (frame.clientWidth - w) / 2, (w - frame.clientWidth) / 2);
    y = bounded(y, (frame.clientHeight - h) / 2, (h - frame.clientHeight) / 2);
    img.style.width = w + 'px';
    img.style.height = h + 'px';
    img.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }
  frame.onpointerdown = (e) => {
    anchor = [e.clientX - x, e.clientY - y];
    frame.setPointerCapture(e.pointerId);
  };
  frame.onpointermove = (e) => {
    if (anchor) {
      x = e.clientX - anchor[0];
      y = e.clientY - anchor[1];
      update();
    }
  };
  frame.onlostpointercapture = () => (anchor = null);
  frame.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    x += e.key === 'ArrowLeft' ? -14 : e.key === 'ArrowRight' ? 14 : 0;
    y += e.key === 'ArrowUp' ? -14 : e.key === 'ArrowDown' ? 14 : 0;
    update();
  };
  $('#recenter').onclick = () => {
    x = y = 0;
    $('#zoom').value = 1;
    update();
  };
  $('#guides').onclick = (e) => {
    const on = frame.classList.toggle('guides');
    e.target.textContent = on ? 'Grid on' : 'Grid off';
    e.target.setAttribute('aria-pressed', on);
  };
  $('#zoom').oninput = update;
  const ro = new ResizeObserver(update);
  ro.observe(frame);
  update();
  return () => ro.disconnect();
}
function lexicon() {
  const terms = [
    [
      'Attunement',
      'Becoming sensitive to a pattern or a change in your surroundings.',
      'After a few bars, I can feel where the snare belongs before I hear it.',
    ],
    [
      'Affordance',
      'An action that an environment makes possible for a particular person or animal.',
      'A low ledge gives me a place to sit. A skater sees a place to grind.',
    ],
    [
      'Parallax',
      'An apparent change in an object’s position as your viewpoint shifts.',
      'I take a step and a branch slides across the distant shoreline.',
    ],
    [
      'Resonance',
      'A strong response to a driving force near a system’s natural frequency.',
      'One bass note makes the window buzz. A half step up, it’s quiet.',
    ],
    [
      'Syncopation',
      'Emphasis on a beat or part of a beat you usually hear as weak.',
      'I move the kick just ahead of the beat and the whole loop leans forward.',
    ],
    [
      'Poiesis',
      'The act of making or bringing something into being.',
      'A question about a ringing piece of metal becomes a song.',
    ],
  ];
  content.innerHTML =
    studyHead(
      'ICY Lexicon',
      'I collect words for things I’ve already felt. Here are six I keep finding in my work.',
    ) +
    `
    <div id="entry" aria-live="polite"><span class="label"></span><h4></h4><p></p><blockquote></blockquote></div>
    <div class="controls"><span id="word-count"></span><div class="arrows"><button aria-label="Previous word"><i class="left"></i></button><button aria-label="Next word"><i class="right"></i></button></div></div>`;
  let n = 0;
  function display() {
    const [word, def, example] = terms[n];
    $('#entry .label').textContent = 'Noun';
    $('#entry h4').textContent = word;
    $('#entry p').textContent = def;
    $('#entry blockquote').textContent = example;
    $('#word-count').textContent = n + 1 + ' of ' + terms.length;
  }
  $$('.word .arrows button').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        n = (n + (i ? 1 : -1) + terms.length) % terms.length;
        display();
      }),
  );
  display();
}
