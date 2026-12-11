// Top page: the live figure in the hero, the three examples under it, and the CODE toggle.
// The figure is one of several TrussC sketches built for the web, picked at random on each load.
// They are served from wasm.trussc.org; a sketch that needs WebGPU is skipped where there is none.
// ?fig=<name> picks one by name.
const HERO = 'https://wasm.trussc.org/hero/';
const FIGURES = {
    attractor: { url: HERO + 'attractor/', name: 'heroAttractor', src: '/hero/src/attractor/', needsGpu: true,
        title: '131,072 PARTICLES ON THE GPU', hint: 'MOVE THE MOUSE TO BEND THE SHAPE',
        files: ['tcApp.cpp', 'tcApp.h', 'step.compute.glsl', 'particles.compute.glsl'] },
    pendulum: { url: HERO + 'pendulum/', name: 'heroPendulum', src: '/hero/src/pendulum/',
        title: 'DOUBLE PENDULUMS, LIGHT AND SHADOW', hint: 'MOVE THE MOUSE TO LOOK AROUND',
        files: ['tcApp.cpp', 'tcApp.h'] },
    blobs: { url: HERO + 'blobs/', name: 'heroBlobs', src: '/hero/src/blobs/',
        title: 'METABALLS, RAY MARCHED IN ONE SHADER', hint: 'MOVE THE MOUSE TO SLICE THEM OPEN',
        files: ['tcApp.cpp', 'tcApp.h', 'blobs.glsl'] },
};
const usable = k => !FIGURES[k].needsGpu || navigator.gpu;
// Shown in this order; the one shown first is random
const order = Object.keys(FIGURES).filter(usable);
const figNo = k => order.indexOf(k) + 1 || 1;
const asked = new URLSearchParams(location.search).get('fig');
let figure = null;      // key of the sketch now shown
let failed = new Set();
function showFigure(key) {
    const frame = document.getElementById('sketch');
    const pane = document.querySelector('.hero-r');
    pane.classList.remove('live', 'show-code');
    pane.classList.toggle('has-fig', !!FIGURES[key]);
    document.getElementById('codeToggle').textContent = 'CODE ›';
    figure = key;
    const f = FIGURES[key];
    document.querySelectorAll('#figPick button').forEach(b => b.classList.toggle('on', b.dataset.fig === key));
    document.querySelector('.fig-label').hidden = !f;
    if (!f) { if (frame) frame.remove(); return; }   // nothing can run: leave the frame empty
    frame.style.visibility = 'visible';
    frame.src = f.url + 'index.html';
    document.getElementById('figNo').textContent = 'FIG. ' + figNo(key);
    document.getElementById('figTitle').textContent = f.title;
    document.getElementById('figHint').textContent = f.hint;
    document.querySelector('#heroCode .codebox-head').innerHTML = f.files.map((name, n) =>
        `<button class="codebox-tab${n ? '' : ' on'}" data-src="${name}"><span>${name}</span></button>`).join('');
    document.getElementById('heroSrc').innerHTML = '';
}
// If a sketch fails to start, move on to one that has not failed
function nextFigure() {
    failed.add(figure);
    showFigure(order.find(k => !failed.has(k)) || null);
}
const pick = document.getElementById('figPick');
pick.innerHTML = '<i>FIG.</i>' + order.map((k, n) => `<button data-fig="${k}" title="${FIGURES[k].title}"><span>${n + 1}</span></button>`).join('');
pick.addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.fig !== figure) showFigure(b.dataset.fig); });
window.addEventListener('message', e => {
    // each shell reports under its own name, and may report a failure twice
    const name = figure && FIGURES[figure].name;
    if (e.origin !== 'https://wasm.trussc.org' || !e.data || !name) return;
    if (e.data[name] === 'failed') nextFigure();
    else if (e.data[name] === 'ready') document.querySelector('.hero-r').classList.add('live');
});
// The sketch beside the code in section 01 reports the same way
window.addEventListener('message', e => {
    if (e.origin === 'https://wasm.trussc.org' && e.data && e.data.mouseLine === 'ready') document.getElementById('tryLive')?.classList.add('live');
});
showFigure(FIGURES[asked] ? asked : order[Math.floor(Math.random() * order.length)] || null);

// Examples sheet: three from a hand-picked list, one per category, different on each load
(function () {
    const PICKS = ['graphics/strokeExample', 'graphics/curveVariationsExample', 'graphics/blendingExample', '3d/pbrSpheresExample', '3d/sunlightExample', '3d/pointCloudExample',
        'compute/computeParticlesExample', 'compute/computeTextureExample', 'shader/fullscreenShaderExample', 'node/uiExample', 'node/layoutModExample',
        'animation/tweenExample', 'math/noiseField2dExample', 'font/fontTategakiExample', 'sound/audioSynthExample', 'sound/soundPlayerFFTExample'];
    const seen = new Set();
    const six = PICKS.sort(() => Math.random() - 0.5).filter(p => { const g = p.split('/')[0]; if (seen.has(g)) return false; seen.add(g); return true; }).slice(0, 3);
    const title = n => n.replace(/Example$/, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2');
    document.getElementById('figs').insertAdjacentHTML('beforeend', six.map((p, i) => {
        const [group, name] = p.split('/');
        return `<a class="fig" href="/examples/player.html?type=examples&group=${group}&name=${name}">
            <span class="shot"><img src="https://wasm.trussc.org/thumbs/examples/${p}.webp?v=20261211" alt="${title(name)}" loading="lazy"></span>
            <span class="cap"><b><i>${String.fromCharCode(65 + i)}</i>${title(name)}</b><span>${group.replace('_', ' ')} ↗</span></span></a>`;
    }).join(''));
    // the count on the frame comes from the example list itself
    fetch('/examples/examples.json').then(r => r.json()).then(d => {
        const n = Object.values(d.examples).filter(g => g.visible !== false).reduce((n, g) => n + g.items.length, 0);
        if (n) document.getElementById('figsTotal').textContent = n;
    }).catch(() => {});
})();

// CODE toggle: swap the figure for the source that draws it, in place.
(function () {
    const pane = document.querySelector('.hero-r'), btn = document.getElementById('codeToggle');
    const out = document.getElementById('heroSrc'), head = document.querySelector('#heroCode .codebox-head');
    const KW = new Set('void int uint float double bool const auto for if else return struct class public private override using namespace vector true false this continue static constexpr vec2 vec4 in out uniform buffer readonly layout'.split(' '));
    const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const paint = src => esc(src).replace(/(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*")|(^[ \t]*#\w+)|\b(\d[\d.]*f?)\b|\b([A-Za-z_]\w*)(?=\()|\b([A-Za-z_]\w*)\b/gm,
        (m, com, str, pre, num, fn, word) =>
            com ? `<span class="code-comment">${m}</span>` : str ? `<span class="code-string">${m}</span>` :
            pre ? `<span class="code-preprocessor">${m}</span>` : num ? `<span class="code-number">${m}</span>` :
            KW.has(m) ? `<span class="code-keyword">${m}</span>` : fn ? `<span class="code-function">${m}</span>` : m);
    async function show(name) {
        head.querySelectorAll('.codebox-tab').forEach(t => t.classList.toggle('on', t.dataset.src === name));
        out.textContent = 'loading…';
        try { out.innerHTML = paint(await (await fetch(FIGURES[figure].src + name)).text()); }
        catch { out.textContent = 'Could not load ' + name; }
        out.parentElement.scrollTop = 0;
    }
    head.addEventListener('click', e => { const t = e.target.closest('.codebox-tab'); if (t) show(t.dataset.src); });
    btn.addEventListener('click', () => {
        const on = pane.classList.toggle('show-code');
        btn.textContent = on ? '‹ FIG. ' + figNo(figure) : 'CODE ›';
        btn.setAttribute('aria-pressed', on);
        if (on && !out.innerHTML) show('tcApp.cpp');
        document.getElementById('sketch')?.style.setProperty('visibility', on ? 'hidden' : 'visible');
    });
})();
