const RESOURCES_DIR = 'resources';
const PAD = 2;

async function fileExists(url) {
    try {
        const r = await fetch(url, { method: 'HEAD' });
        return r.ok;
    } catch { return false; }
}

async function discoverChunks() {
    const chunks = [];
    let i = 1;
    while (true) {
        const num = String(i).padStart(PAD, '0');
        const wavUrl = `${RESOURCES_DIR}/${num}.wav`;
        const jsonUrl = `${RESOURCES_DIR}/${num}_timestamps.json`;
        if (!(await fileExists(wavUrl))) break;
        const ts = await fetch(jsonUrl).then(r => r.json());
        const words = ts.segments.flatMap(seg => seg.words);
        chunks.push({ wavUrl, words });
        i++;
    }
    return chunks;
}

function buildParagraph(chunk) {
    const p = document.createElement('p');
    p.className = 'read-para';
    chunk.words.forEach((w, i) => {
        const span = document.createElement('span');
        span.className = 'read-word';
        span.textContent = w.text;
        w.span = span;
        p.appendChild(span);
        if (i < chunk.words.length - 1) {
            p.appendChild(document.createTextNode(' '));
        }
    });
    chunk.el = p;
    return p;
}

class ReadPlayer {
    constructor(chunks) {
        this.chunks = chunks;
        this.idx = -1;
        this.playing = false;
        this.audio = new Audio();
        this._rafId = null;
        this.onEnd = null;

        this.audio.addEventListener('ended', () => {
            this._stopRaf();
            this._clearHighlight();
            const next = this.idx + 1;
            if (next < this.chunks.length) {
                this._playChunk(next);
            } else {
                this.playing = false;
                this.idx = -1;
                if (this.onEnd) this.onEnd();
            }
        });
    }

    start() {
        if (this.idx === -1) {
            this._playChunk(0);
        } else if (!this.playing) {
            this.audio.play();
            this.playing = true;
            this._startRaf();
        }
    }

    pause() {
        if (this.playing) {
            this.audio.pause();
            this.playing = false;
            this._stopRaf();
        }
    }

    resume() {
        if (!this.playing && this.idx >= 0) {
            this.audio.play();
            this.playing = true;
            this._startRaf();
        }
    }

    _playChunk(index) {
        this._clearHighlight();
        this.idx = index;
        this.audio.src = this.chunks[index].wavUrl;
        this.audio.currentTime = 0;
        this.audio.play().catch(() => {});
        this.playing = true;
        this._startRaf();
        this.chunks[index].el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    _clearHighlight() {
        if (this.idx >= 0 && this.idx < this.chunks.length) {
            this.chunks[this.idx].words.forEach(w =>
                w.span.classList.remove('read-word--active')
            );
        }
    }

    _startRaf() {
        this._stopRaf();
        const tick = () => {
            const chunk = this.chunks[this.idx];
            if (!chunk) return;
            const t = this.audio.currentTime;
            chunk.words.forEach(w => {
                w.span.classList.toggle('read-word--active', t >= w.start && t <= w.end);
            });
            this._rafId = requestAnimationFrame(tick);
        };
        this._rafId = requestAnimationFrame(tick);
    }

    _stopRaf() {
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }
}

async function init() {
    const main = document.querySelector('main');
    if (!main) return;

    const chunks = await discoverChunks();
    if (!chunks.length) {
        main.innerHTML = '<p>Nenhum arquivo encontrado em <code>resources/</code>.</p>';
        return;
    }

    chunks.forEach(chunk => main.appendChild(buildParagraph(chunk)));

    const player = new ReadPlayer(chunks);
    window.__readPlayer = player;

    const btnPlay = document.getElementById('btnPlay');
    const btnPause = document.getElementById('btnPause');

    btnPlay?.addEventListener('click', () => {
        player.start();
        btnPlay.disabled = true;
        btnPause.disabled = false;
    });

    btnPause?.addEventListener('click', () => {
        if (player.playing) {
            player.pause();
            btnPause.textContent = '▶ Continuar';
        } else {
            player.resume();
            btnPause.textContent = '⏸ Pausar';
        }
    });

    player.onEnd = () => {
        if (btnPlay) btnPlay.disabled = false;
        if (btnPause) {
            btnPause.disabled = true;
            btnPause.textContent = '⏸ Pausar';
        }
    };
}

document.addEventListener('DOMContentLoaded', init);
