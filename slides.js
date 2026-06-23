/**
 * slides.js
 * Carrega arquivos HTML e WAV da pasta `resources` e gera slides na seção main.
 * Nomeação esperada: 01.html / 01.wav, 02.html / 02.wav, etc.
 *
 * Cada HTML deve conter um elemento <div class="slide"> com o conteúdo visual.
 * Links externos presentes no <head> do HTML (ex: fontes, ícones) são
 * automaticamente injetados no documento principal na primeira ocorrência.
 *
 * Uso:
 *   <script src="slides.js" defer></script>
 *   Precisa de um elemento <main> na página.
 */

const RESOURCES_DIR = 'resources';
const PAD = 2; // zero-padding: 01, 02, ...

// ─── Descoberta de arquivos ─────────────────────────────────────────────────

async function fileExists(url) {
    try {
        const res = await fetch(url, { method: 'HEAD' });
        return res.ok;
    } catch {
        return false;
    }
}

async function discoverSlides() {
    const slides = [];
    let index = 1;

    while (true) {
        const num = String(index).padStart(PAD, '0');
        const htmlUrl = `${RESOURCES_DIR}/${num}.html`;
        const wavUrl = `${RESOURCES_DIR}/${num}.wav`;

        const exists = await fileExists(htmlUrl);
        if (!exists) break;

        const res = await fetch(htmlUrl);
        const content = await res.text();

        slides.push({ num, content: content.trim(), wavUrl });
        index++;
    }

    return slides;
}

// ─── Injeção de dependências externas ──────────────────────────────────────

/**
 * Extrai <link rel="stylesheet"> do HTML parseado e os adiciona ao <head>
 * do documento principal, evitando duplicatas pelo atributo href.
 */
function injectLinks(parsedDoc) {
    parsedDoc.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
        const href = link.getAttribute('href');
        if (href && !document.querySelector(`link[href="${href}"]`)) {
            const el = document.createElement('link');
            el.rel = 'stylesheet';
            el.href = href;
            document.head.appendChild(el);
        }
    });
}

// ─── Construção dos slides ──────────────────────────────────────────────────

const parser = new DOMParser();

function buildSlide(slide, index) {
    const doc = parser.parseFromString(slide.content, 'text/html');

    // injeta fontes/ícones referenciados no HTML (ex: remixicon) uma única vez
    injectLinks(doc);

    // extrai o <div class="slide"> do HTML; se não existir, usa o <body> inteiro
    const slideEl = doc.querySelector('.slide') || (() => {
        const fallback = document.createElement('div');
        fallback.className = 'slide';
        fallback.innerHTML = doc.body.innerHTML;
        return fallback;
    })();

    slideEl.dataset.index = index;

    const audio = document.createElement('audio');
    audio.src = slide.wavUrl;
    audio.preload = 'metadata';

    slideEl.appendChild(audio);

    return { el: slideEl, audio };
}

// ─── Player ─────────────────────────────────────────────────────────────────

class SlidePlayer {
    constructor(container, slidesData) {
        this.container = container;
        this.slidesData = slidesData; // [{ content, wavUrl }]
        this.built = [];         // [{ el, audio }]
        this.current = 0;
        this.paused = false;

        this._build();
        this._buildControls();
        this._show(0);
    }

    _build() {
        this.slidesData.forEach((slide, i) => {
            const built = buildSlide(slide, i);
            built.el.style.display = 'none';
            this.container.appendChild(built.el);
            this.built.push(built);

            // avança automaticamente ao terminar o áudio
            built.audio.addEventListener('ended', () => {
                if (!this.paused) this.next();
            });
        });
    }

    _buildControls() {
        const bar = document.createElement('div');
        bar.className = 'slide-controls';

        const prev = document.createElement('button');
        prev.textContent = '← Anterior';
        prev.className = 'slide-btn';
        prev.addEventListener('click', () => this.prev());

        const pauseBtn = document.createElement('button');
        pauseBtn.textContent = '⏸ Pausar';
        pauseBtn.className = 'slide-btn slide-btn--pause';
        pauseBtn.addEventListener('click', () => this.togglePause(pauseBtn));

        const next = document.createElement('button');
        next.textContent = 'Próximo →';
        next.className = 'slide-btn';
        next.addEventListener('click', () => this.next());

        this.counter = document.createElement('span');
        this.counter.className = 'slide-counter';

        bar.append(prev, pauseBtn, next, this.counter);
        this.container.parentElement.appendChild(bar);
        this.controls = { bar, pauseBtn };
    }

    _show(index) {
        if (index < 0 || index >= this.built.length) return;

        // esconde slide atual
        if (this.built[this.current]) {
            this.built[this.current].el.style.display = 'none';
            this.built[this.current].audio.pause();
            this.built[this.current].audio.currentTime = 0;
        }

        this.current = index;

        const { el, audio } = this.built[this.current];
        el.style.display = 'flex';

        // animação de entrada
        el.classList.remove('slide--in');
        void el.offsetWidth; // reflow
        el.classList.add('slide--in');

        // toca o áudio
        audio.play().catch(() => {
            // autoplay bloqueado: aguarda a primeira interação do usuário e tenta novamente.
            // o guard `this.current === index` evita tocar o áudio de um slide já abandonado.
            console.warn(`Slide ${index + 1}: autoplay bloqueado. Aguardando interação.`);
            const tryPlay = () => {
                if (this.current === index) audio.play().catch(() => { });
            };
            document.addEventListener('click', tryPlay, { once: true });
            document.addEventListener('keydown', tryPlay, { once: true });
        });

        this._updateCounter();
    }

    _updateCounter() {
        if (this.counter) {
            this.counter.textContent = `${this.current + 1} / ${this.built.length}`;
        }
    }

    next() {
        if (this.current < this.built.length - 1) {
            this._show(this.current + 1);
        }
    }

    prev() {
        if (this.current > 0) {
            this._show(this.current - 1);
        }
    }

    togglePause(btn) {
        const { audio } = this.built[this.current];
        if (this.paused) {
            audio.play();
            btn.textContent = '⏸ Pausar';
            this.paused = false;
        } else {
            audio.pause();
            btn.textContent = '▶ Continuar';
            this.paused = true;
        }
    }
}

// ─── Bootstrap ──────────────────────────────────────────────────────────────

async function init() {
    const main = document.querySelector('main');
    if (!main) {
        console.error('slides.js: nenhum elemento <main> encontrado na página.');
        return;
    }

    const slides = await discoverSlides();

    if (slides.length === 0) {
        main.innerHTML = '<p class="slide-empty">Nenhum slide encontrado em <code>resources/</code>.</p>';
        return;
    }

    window.__slidePlayer = new SlidePlayer(main, slides);
}

document.addEventListener('DOMContentLoaded', init);

// ─── Navegação por teclado ───────────────────────────────────────────────────

document.addEventListener('keydown', (e) => {
    const player = window.__slidePlayer;
    if (!player) return;
    if (e.key === 'ArrowRight' || e.key === ' ') player.next();
    if (e.key === 'ArrowLeft') player.prev();
    if (e.key === 'p' || e.key === 'P') player.controls.pauseBtn.click();
});