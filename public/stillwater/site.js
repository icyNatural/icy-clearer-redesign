'use strict';
const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const tau = Math.PI * 2;
const bounded = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const imgPath = (name) => 'horizon/m/' + name + '.webp';
const modal = $('#viewer');
const content = $('#content');
let cleanup;
const setMenu = (show) => {
  $('#nav').classList.toggle('open', show);
  $('#hamburger').setAttribute('aria-expanded', show);
  $('#hamburger').setAttribute('aria-label', show ? 'Close menu' : 'Open menu');
};
$('#hamburger').onclick = () => setMenu(!$('#nav').classList.contains('open'));
document.addEventListener('click', (e) => {
  if (!e.target.closest('#hamburger')) setMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#nav').classList.contains('open')) {
    setMenu(false);
    $('#hamburger').focus();
  }
});
document.addEventListener('focusin', (e) => {
  if (!e.target.closest('header')) setMenu(false);
});
const dallas = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Chicago',
});
function tick() {
  const t = dallas.format(new Date());
  $('#clock').textContent = t;
  const [h, m] = t.match(/\d+/g).map(Number);
  $('.clock').style.cssText = '--h:' + (h * 30 + m / 2) + 'deg;--m:' + m * 6 + 'deg';
}
tick();
setInterval(tick, 15000);
$('#year').textContent = new Date().getFullYear();
let dismiss;
$('.copy').onclick = async () => {
  const address = $('.email a').textContent;
  let copied = false;
  try {
    await navigator.clipboard.writeText(address);
    copied = true;
  } catch {
    const tmp = document.createElement('textarea');
    tmp.value = address;
    tmp.style.cssText = 'position:fixed;top:1px;opacity:0';
    document.body.append(tmp);
    tmp.select();
    try {
      copied = document.execCommand('copy');
    } finally {
      tmp.remove();
      $('.copy').focus();
    }
  }
  $('.toast').textContent = copied ? 'Email copied' : 'Select the email address to copy';
  clearTimeout(dismiss);
  dismiss = setTimeout(() => ($('.toast').textContent = ''), 2400);
};
$$('.switch button').forEach(
  (btn) =>
    (btn.onclick = () => {
      $('#projects').classList.toggle('as-list', btn.id === 'list');
      $$('.switch button').forEach((other) => other.setAttribute('aria-pressed', btn === other));
    }),
);
function openStudy(which, init) {
  setMenu(false);
  modal.className = which;
  modal.showModal();
  modal.scrollTop = 0;
  document.documentElement.classList.add('viewing');
  cleanup = init();
  $('.close').focus({ preventScroll: true });
}
$('.close').onclick = () => modal.close();
modal.onclick = (e) => {
  if (e.target === modal) modal.close();
};
modal.onclose = () => {
  if (cleanup) cleanup();
  cleanup = null;
  content.replaceChildren();
  document.documentElement.classList.remove('viewing');
};
const studies = {
  stillwater: instrument,
  studio: beat,
  math: circleStudy,
  photo: framing,
  word: lexicon,
};
$$('[data-open]').forEach(
  (el) => (el.onclick = () => openStudy(el.dataset.open, studies[el.dataset.open])),
);
$('.touch-knot').onpointerenter = () => $('.play').classList.add('live');
$('.touch-knot').onpointerleave = () => $('.play').classList.remove('live');
const moments = [
  ['feet-in-frame', 'Last light', 'The sunset between my knees at the water’s edge'],
  ['treeline-mirror', 'Double take', 'Trees reflected in a still lake', 4 / 3],
  ['moonflower', 'A visitor', 'A bee inside a white flower'],
  [
    'hesi-pull',
    'Hesitation pull-up',
    'Basketball clip on an indoor court',
    9 / 16,
    'media/home/life/64675-basketball.mp4',
  ],
  ['red-sun', 'A sliver of red', 'A strip of sunlight under the clouds'],
  ['glitter', 'Liquid gold', 'Sunlight glinting on the rocks and water'],
  ['night-clouds', 'After dark', 'Clouds in the night sky', 4 / 3],
  ['dawn-clouds', 'First light', 'Clouds at dawn'],
  ['squirrel-close', 'Eye level', 'A close look at a squirrel', 738 / 1600],
  ['egret-branches', 'Through the branches', 'An egret perched at the shoreline'],
  ['night-leaves', 'In the dark', 'Leaves illuminated at night'],
  ['lake-surface', 'Ripples', 'A wide view over the lake', 16 / 9],
];
function lightbox(index) {
  content.innerHTML =
    '<div class="display"></div><div class="viewbar"><div><h3 id="dialog-title" aria-live="polite"></h3><div class="count"></div></div><div class="arrows"><button aria-label="Previous moment"><i class="left"></i></button><button aria-label="Next moment"><i class="right"></i></button></div></div>';
  function show(step) {
    index = (index + step + moments.length) % moments.length;
    const [id, title, alt, , src] = moments[index];
    $('.display video')?.pause();
    $('.display').innerHTML = src
      ? '<video aria-label="' +
        alt +
        '" playsinline autoplay controls loop poster="' +
        imgPath(id) +
        '" src="' +
        src +
        '"></video>'
      : '<img src="' + imgPath(id) + '" alt="' + alt + '">';
    const clip = $('.display video');
    if (clip)
      clip.onerror = () => {
        const link = document.createElement('a');
        link.href = src;
        link.download = 'Hesi-pull.mp4';
        link.textContent = 'Download clip · MP4';
        $('.display').append(link);
      };
    $('#dialog-title').textContent = title;
    $('.count').textContent = index + 1 + ' / ' + moments.length;
  }
  show(0);
  $$('.viewbar button').forEach((el, i) => (el.onclick = () => show(i ? 1 : -1)));
  const onKey = (e) => {
    if (e.target.tagName !== 'VIDEO' && ['ArrowLeft', 'ArrowRight'].includes(e.key))
      show(e.key === 'ArrowLeft' ? -1 : 1);
  };
  let start;
  $('.display').onpointerdown = (e) => {
    start = e.clientX;
  };
  $('.display').onpointerup = (e) => {
    if (e.target.tagName === 'IMG' && Math.abs(start - e.clientX) > 55) show(start > e.clientX ? 1 : -1);
  };
  document.addEventListener('keydown', onKey);
  return () => {
    $('.display video')?.pause();
    document.removeEventListener('keydown', onKey);
  };
}
const gallery = $('#gallery');
moments.forEach(([id, title, alt, aspect, src], i) => {
  const el = document.createElement('button');
  el.setAttribute('aria-label', (src ? 'Play ' : 'View ') + title);
  el.style.aspectRatio = aspect || 0.75;
  el.innerHTML =
    '<img src="' +
    imgPath(id) +
    '" loading="lazy" alt="' +
    alt +
    '">' +
    (src ? '<span class="cover-icon"><i class="triangle"></i></span>' : '');
  el.onclick = () => openStudy('lightbox', () => lightbox(i));
  gallery.append(el);
});
function checkEdges() {
  $('#prev').disabled = gallery.scrollLeft < 2;
  $('#next').disabled = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 2;
}
function shift(dir) {
  const list = [...gallery.children];
  const offsets = list.map((el) => el.offsetLeft - list[0].offsetLeft);
  const x = gallery.scrollLeft;
  const pos = dir === 1 ? offsets.find((n) => n > x + 3) : offsets.reverse().find((n) => n < x - 3);
  gallery.scrollTo({
    left: pos ?? (dir === 1 ? gallery.scrollWidth : 0),
    behavior: reduced.matches ? 'instant' : 'smooth',
  });
}
$('#prev').onclick = () => shift(-1);
$('#next').onclick = () => shift(1);
gallery.onscroll = checkEdges;
new ResizeObserver(checkEdges).observe(gallery);
checkEdges();

// Draw at the physical pixel density of the visible surface only.
function surface(el, paint, continuous = true, fps = 30) {
  const ctx = el.getContext('2d');
  let w,
    h,
    frame = 0,
    then = -100,
    visible = false;
  function draw(time) {
    frame = 0;
    if (!visible || !w || !h) return;
    if (time - then >= 1000 / fps - 1) {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      paint(ctx, w, h, time / 1000);
      ctx.restore();
      then = time;
    }
    if (continuous && (!reduced.matches || continuous === 'active')) frame = requestAnimationFrame(draw);
  }
  function refresh() {
    const px = Math.min(2, devicePixelRatio || 1);
    w = el.clientWidth;
    h = el.clientHeight;
    el.width = Math.round(w * px);
    el.height = Math.round(h * px);
    ctx.scale(px, px);
    then = -100;
    cancelAnimationFrame(frame);
    draw(performance.now());
  }
  const ro = new ResizeObserver(refresh);
  ro.observe(el);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  io.observe(el);
  reduced.addEventListener('change', refresh);
  return () => {
    io.disconnect();
    ro.disconnect();
    cancelAnimationFrame(frame);
    reduced.removeEventListener('change', refresh);
  };
}
surface(
  $('#ripples'),
  (c, w, h, t) => {
    if (reduced.matches) return;
    c.translate(0.723 * w, 0.744 * h);
    c.scale(1, 0.132);
    for (let n = 0; n < 3; n++) {
      let p = (t * 0.16 + n / 3) % 1;
      c.strokeStyle = 'rgba(255,255,255,' + 0.55 * Math.sin(Math.PI * p) + ')';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(0, 0, w * (0.052 + p * 0.21), 0, tau);
      c.stroke();
    }
  },
  true,
  18,
);
surface(
  $('#ribbon'),
  (c, w, h, t) => {
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) {
      const a = i / 89;
      c.beginPath();
      c.strokeStyle =
        'hsla(' + (219 - 38 * a) + ',100%,' + (56 + 31 * a) + '%,' + (0.31 + 0.53 * a ** 5) + ')';
      c.lineWidth = Math.max(0.62, w * 0.0014);
      for (let k = 0; k <= 154; k++) {
        let x = k / 154;
        let bend = Math.sin(4.5 * x + a * 3 + t * 0.38);
        const y =
          0.5 +
          Math.sin(tau * (1.18 * x + 0.39 * a) + t * 0.34) *
            (0.115 + 0.28 * Math.sin(x * Math.PI) ** 3) *
            Math.cos(1.9 * a + 3 * x + t * 0.14) +
          0.072 * bend +
          0.065 * Math.sin(16 * x + a * 5 + t * 0.25);
        c.lineTo(x * w, y * h);
      }
      c.stroke();
    }
  },
  true,
  24,
);
surface(
  $('#orbit'),
  (c, w, h, t) => {
    c.translate(w * 0.5, h * 0.5);
    const r = 0.409 * Math.min(h, w);
    c.strokeStyle = '#557fa45c';
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(-w, 0);
    c.lineTo(w, 0);
    c.moveTo(0, -h);
    c.lineTo(0, h);
    c.stroke();
    for (let i = 0; i < 96; i++) {
      c.rotate(tau / 96);
      c.beginPath();
      c.moveTo(r * 1.11, 0);
      c.lineTo(r * (i % 4 ? 1.13 : 1.165), 0);
      c.stroke();
    }
    c.rotate(t * 0.065);
    c.lineWidth = Math.max(0.55, r * 0.0058);
    for (let i = 0; i < 74; i++) {
      c.rotate(tau / 74);
      c.strokeStyle = 'rgba(18,68,137,' + (0.43 + 0.27 * Math.sin(i * 0.0857 + t * 0.1)) + ')';
      c.beginPath();
      c.ellipse(r * 0.29, 0, r * 0.69, r * (0.32 + Math.sin(t * 0.28 + i * 0.17) * 0.1), 0.4, 0, tau);
      c.stroke();
    }
    c.rotate(t * 0.23 + 0.58);
    c.fillStyle = '#1458c9';
    c.beginPath();
    c.arc(r * 1.105, 0, r * 0.051, 0, tau);
    c.fill();
  },
  true,
  18,
);
