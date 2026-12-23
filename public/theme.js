// Themes: colors live in style.css under body[data-theme=...]; this file adds the moving
// background scene (bubbles, snow, leaves...) behind the game. Used by the TV and phones.
(() => {
  const THEMES = [
    { key: 'night', label: 'Night', icon: '🌙' },
    { key: 'sea', label: 'Under the Sea', icon: '🐠' },
    { key: 'desert', label: 'Desert', icon: '🌵' },
    { key: 'tundra', label: 'Tundra', icon: '🦌' },
    { key: 'arctic', label: 'Arctic', icon: '🐧' },
    { key: 'jungle', label: 'Jungle', icon: '🌴' },
    { key: 'city', label: 'City', icon: '🌆' },
    { key: 'space', label: 'Outer Space', icon: '🚀' },
    { key: 'halloween', label: 'Halloween', icon: '🎃' },
  ];
  const isPhone = document.body.classList.contains('phone');
  const r = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  // One moving thing: kind sets the animation, extra sets inline styles
  function part(kind, content, { x = r(0, 100), y = r(0, 100), size = 10, dur = 10, delay = -r(0, 10), extra = '' } = {}) {
    return `<span class="fxp ${kind}" style="--x:${x}vw;--y:${y}vh;--s:${size}px;--d:${dur}s;animation-delay:${delay}s;${extra}">${content}</span>`;
  }
  const many = (n, fn) => Array.from({ length: isPhone ? Math.ceil(n / 2) : n }, fn).join('');

  function skyline() {
    // Random buildings with lit windows, drawn once
    let x = 0, rects = '', wins = '';
    while (x < 1600) {
      const w = r(50, 130), h = r(120, 420);
      rects += `<rect x="${x}" y="${500 - h}" width="${w}" height="${h}"/>`;
      for (let wy = 500 - h + 16; wy < 480; wy += 26) for (let wx = x + 10; wx < x + w - 12; wx += 20) {
        if (Math.random() < 0.28) wins += `<rect class="win" x="${wx}" y="${wy}" width="8" height="12" style="animation-delay:-${r(0, 8).toFixed(1)}s"/>`;
      }
      x += w + r(4, 18);
    }
    return `<svg class="skyline" viewBox="0 0 1600 500" preserveAspectRatio="xMidYMax slice"><g class="bldg">${rects}</g><g>${wins}</g></svg>`;
  }

  const SCENES = {
    night: () => many(40, () => part('twinkle', '', { size: r(1.5, 3.5), dur: r(2, 5) })),
    sea: () =>
      many(26, () => part('rise', '', { size: r(6, 22), dur: r(8, 18), extra: '' })) +
      many(5, () => part('swim', pick(['🐠', '🐟', '🐡', '🐢', '🦈']), { size: r(22, 42), dur: r(22, 40), delay: -r(0, 40) })) +
      '<div class="rays"></div>',
    desert: () =>
      many(30, () => part('drift', '', { size: r(2, 4), dur: r(10, 20) })) +
      many(4, () => part('roll', '🌾', { size: r(22, 34), dur: r(14, 24), y: r(80, 92), delay: -r(0, 24) })) +
      '<div class="dunes"></div><div class="sun"></div>',
    tundra: () =>
      many(30, () => part('fall', '', { size: r(2, 5), dur: r(12, 22) })) +
      '<div class="hills"></div>',
    arctic: () =>
      many(60, () => part('fall', '', { size: r(2, 7), dur: r(8, 16) })) +
      '<div class="aurora"></div><div class="ice"></div>',
    jungle: () =>
      many(16, () => part('leaf', pick(['🍃', '🌿', '🍂']), { size: r(18, 30), dur: r(10, 18) })) +
      many(12, () => part('glow', '', { size: r(3, 6), dur: r(3, 6), y: r(40, 95) })) +
      '<div class="canopy"></div>',
    city: () => many(30, () => part('twinkle', '', { size: r(1.5, 3), dur: r(2, 6), y: r(0, 45) })) + skyline(),
    space: () =>
      many(90, () => part('twinkle', '', { size: r(1, 3.5), dur: r(1.5, 5) })) +
      many(3, () => part('shoot', '', { size: r(80, 140), x: r(20, 100), y: r(0, 40), dur: r(6, 11), delay: -r(0, 11) })) +
      many(3, () => part('swim', pick(['🚀', '🛸', '🧑‍🚀', '🛰️', '☄️']), { size: r(24, 40), y: r(10, 85), dur: r(30, 55), delay: -r(0, 55) })) +
      '<div class="nebula"></div><div class="planet"><i></i></div>',
    halloween: () =>
      many(30, () => part('twinkle', '', { size: r(1, 2.5), dur: r(2, 5), y: r(0, 50) })) +
      many(5, () => part('swim', '🦇', { size: r(20, 34), y: r(5, 45), dur: r(14, 26), delay: -r(0, 26) })) +
      many(4, () => part('bob', '👻', { size: r(26, 40), y: r(30, 80), dur: r(5, 9), extra: 'opacity:.35' })) +
      '<div class="moon"></div><div class="fog"></div>' +
      '<div class="pumpkins">' + ['0.5%', '36%', '55%', '70%'].map((x, i) => `<span style="left:${x};font-size:${i % 2 ? 26 : 34}px">🎃</span>`).join('') + '</div>',
  };

  let current = null;
  function applyTheme(key) {
    if (!SCENES[key]) key = 'night';
    if (key === current) return;
    current = key;
    document.body.dataset.theme = key;
    let fx = document.getElementById('fx');
    if (!fx) { fx = document.createElement('div'); fx.id = 'fx'; fx.setAttribute('aria-hidden', 'true'); document.body.prepend(fx); }
    fx.innerHTML = SCENES[key]();
  }

  window.BBTheme = { THEMES, applyTheme };
  applyTheme('night');
})();
