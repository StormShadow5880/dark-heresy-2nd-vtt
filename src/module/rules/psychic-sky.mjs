/**
 * The sky behind a psychic discipline (pure, no Foundry): a star chart.
 * - a figure per discipline ("zodiac sign"): stars joined by lines, with a ghost outline, a Latin name and a cartouche text;
 * - an astrolabe grid: dashed rings, spokes and a ring of degree ticks;
 * - a band of star dust (the milky way) and a few shooting stars;
 * Everything is drawn from code (SVG units of the tree map); the same discipline always gets the same sky (seeded).
 * Figures are defined in a 1000 x 700 box and placed into the map by `placeFigure`.
 */

export const FIGURE_BOX = Object.freeze({ width: 1000, height: 700 });

// star = [x, y, magnitude 1 (bright) .. 3 (faint)]; line = [from index, to index]
const FIGURES = {
    // the serpent around the staff
    biomancy: {
        latin: 'Anguis Medicus',
        title: 'The Serpent and the Staff',
        stars: [
            [500, 50, 2], [500, 190, 3], [500, 370, 2], [500, 520, 3], [500, 650, 2], // staff 0-4
            [395, 120, 1], [450, 150, 3], [585, 200, 2], [420, 270, 3], [590, 340, 2], [410, 420, 3], [585, 480, 2], [440, 550, 3], [545, 600, 2], // serpent 5-13
        ],
        lines: [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13]],
        outline: [[395, 120], [450, 150], [585, 200], [420, 270], [590, 340], [410, 420], [585, 480], [440, 550], [545, 600]],
    },
    // the all-seeing eye
    divination: {
        latin: 'Oculus Fati',
        title: 'The Eye of Fate',
        stars: [
            [180, 350, 2], [290, 262, 3], [410, 212, 2], [500, 198, 1], [590, 212, 2], [710, 262, 3], [820, 350, 2], // upper lid 0-6
            [710, 438, 3], [590, 488, 2], [500, 502, 3], [410, 488, 2], [290, 438, 3], // lower lid 7-11
            [500, 350, 1], [570, 350, 3], [550, 400, 3], [500, 420, 3], [450, 400, 3], [430, 350, 3], [450, 300, 3], [500, 280, 3], [550, 300, 3], // pupil 12, iris 13-20
            [500, 90, 3], [500, 610, 3], // brow and tear
        ],
        lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 0], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18], [18, 19], [19, 20], [20, 13], [3, 21], [9, 22]],
        outline: [[180, 350], [290, 262], [410, 212], [500, 198], [590, 212], [710, 262], [820, 350], [710, 438], [590, 488], [500, 502], [410, 488], [290, 438], [180, 350]],
    },
    // the flame
    pyromancy: {
        latin: 'Flamma Ardens',
        title: 'The Burning Flame',
        stars: [
            [500, 60, 1], [470, 160, 3], [435, 240, 2], [375, 320, 3], [405, 400, 2], [345, 470, 3], [380, 560, 2], [500, 645, 2], // left edge 0-7
            [620, 560, 2], [655, 470, 3], [600, 400, 2], [632, 320, 3], [565, 240, 2], [535, 160, 3], // right edge 8-13
            [500, 540, 3], [455, 470, 3], [500, 390, 2], [520, 310, 3], [495, 235, 3], // inner flame 14-18
        ],
        lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 0], [14, 15], [15, 16], [16, 17], [17, 18]],
        outline: [[500, 60], [435, 240], [405, 400], [345, 470], [380, 560], [500, 645], [620, 560], [655, 470], [600, 400], [565, 240], [500, 60]],
    },
    // the scales
    telekinesis: {
        latin: 'Libra Vis',
        title: 'The Scales of Force',
        stars: [
            [180, 250, 2], [500, 220, 1], [820, 250, 2], // beam 0-2
            [500, 420, 3], [500, 600, 2], [390, 650, 3], [610, 650, 3], // pillar and base 3-6
            [110, 400, 3], [185, 450, 2], [260, 400, 3], // left pan 7-9
            [740, 400, 3], [815, 450, 2], [890, 400, 3], // right pan 10-12
            [500, 120, 3], // crown
        ],
        lines: [[0, 1], [1, 2], [1, 3], [3, 4], [5, 4], [4, 6], [0, 7], [0, 9], [7, 8], [8, 9], [2, 10], [2, 12], [10, 11], [11, 12], [1, 13]],
        outline: [[110, 400], [185, 450], [260, 400], [185, 450]],
    },
    // the twins joined by thought
    telepathy: {
        latin: 'Gemini Mentis',
        title: 'The Twins of the Mind',
        stars: [
            [330, 150, 1], [270, 255, 3], [390, 255, 2], [300, 440, 3], [365, 440, 2], [270, 630, 3], [385, 630, 2], // left twin 0-6
            [670, 150, 1], [610, 255, 2], [730, 255, 3], [635, 440, 2], [700, 440, 3], [615, 630, 3], [730, 630, 2], // right twin 7-13
            [500, 225, 2], [500, 120, 3], // the link and the shared thought
        ],
        lines: [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [7, 8], [7, 9], [8, 10], [9, 11], [10, 12], [11, 13], [2, 14], [8, 14], [0, 15], [7, 15], [1, 2], [8, 9]],
        outline: [[330, 150], [390, 255], [365, 440], [385, 630], [500, 225], [615, 630], [635, 440], [610, 255], [670, 150]],
    },
};

export const SKY_IDS = Object.freeze(Object.keys(FIGURES));

/** Small seeded generator (same sky every time) */
export function seeded(text) {
    let h = 1779033703;
    for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
    let a = h >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A soft closed or open curve through the points (Catmull-Rom as cubic Beziers) */
export function smoothPath(points) {
    const p = points.map(([x, y]) => [x, y]);
    if (p.length < 2) return '';
    const f = (n) => Math.round(n * 10) / 10;
    let d = `M ${f(p[0][0])} ${f(p[0][1])}`;
    for (let i = 0; i < p.length - 1; i++) {
        const p0 = p[i - 1] ?? p[i];
        const p1 = p[i];
        const p2 = p[i + 1];
        const p3 = p[i + 2] ?? p2;
        d += ` C ${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d;
}

/**
 * The figure of a discipline placed into the map (width x height SVG units): centred, as large as fits with a margin.
 * @returns {{ latin, title, stars: [{x, y, r, big}], lines: string[] (path data), outline: string, label: {x, y} } | null}
 */
export function placeFigure(disciplineId, width, height) {
    const fig = FIGURES[disciplineId];
    if (!fig) return null;
    const k = Math.min(width / FIGURE_BOX.width, height / FIGURE_BOX.height) * 0.92;
    const ox = (width - FIGURE_BOX.width * k) / 2;
    const oy = (height - FIGURE_BOX.height * k) / 2;
    const at = ([x, y]) => [Math.round((ox + x * k) * 10) / 10, Math.round((oy + y * k) * 10) / 10];
    const stars = fig.stars.map(([x, y, m]) => { const [px, py] = at([x, y]); return { x: px, y: py, r: m === 1 ? 3.6 : m === 2 ? 2.6 : 1.8, big: m === 1 }; });
    const lines = fig.lines.map(([a, b]) => `M ${stars[a].x} ${stars[a].y} L ${stars[b].x} ${stars[b].y}`);
    return {
        latin: fig.latin,
        title: fig.title,
        stars,
        lines,
        outline: smoothPath(fig.outline.map(at)),
        label: { x: Math.round(ox + 40), y: Math.round(oy + FIGURE_BOX.height * k - 6) },
    };
}

/** The astrolabe: dashed rings, twelve spokes and a ring of degree ticks around the centre of the map */
export function chartGrid(width, height) {
    const cx = width / 2;
    const cy = height / 2;
    const base = Math.min(width, height) * 0.5;
    const rings = [0.45, 0.8, 1.15, 1.5].map((f) => Math.round(base * f));
    const outer = rings[rings.length - 1];
    const at = (deg, r) => [Math.round((cx + Math.cos((deg * Math.PI) / 180) * r) * 10) / 10, Math.round((cy + Math.sin((deg * Math.PI) / 180) * r) * 10) / 10];
    const spokes = [];
    for (let i = 0; i < 12; i++) {
        const [x1, y1] = at(i * 30, rings[0]);
        const [x2, y2] = at(i * 30, outer);
        spokes.push(`M ${x1} ${y1} L ${x2} ${y2}`);
    }
    let ticks = '';
    for (let deg = 0; deg < 360; deg += 5) {
        const long = deg % 30 === 0;
        const [x1, y1] = at(deg, outer);
        const [x2, y2] = at(deg, outer - (long ? 16 : deg % 10 === 0 ? 10 : 6));
        ticks += `M ${x1} ${y1} L ${x2} ${y2} `;
    }
    const labels = Array.from({ length: 12 }, (_, i) => { const [x, y] = at(i * 30, outer - 30); return { x, y, text: String(i * 30) }; });
    return { cx, cy, rings, spokes, ticks: ticks.trim(), labels };
}

/** The milky way: fine dust along a slanted band */
export function dustBand(disciplineId, width, height, count = 240) {
    const rnd = seeded(`dust:${disciplineId}`);
    const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 0.58;
    const ax = -150, ay = height * 0.95, bx = width + 150, by = height * 0.05;
    const len = Math.hypot(bx - ax, by - ay);
    const nx = -(by - ay) / len, ny = (bx - ax) / len;
    return Array.from({ length: count }, () => {
        const t = rnd();
        const off = gauss() * 70;
        return {
            x: Math.round(ax + (bx - ax) * t + nx * off),
            y: Math.round(ay + (by - ay) * t + ny * off),
            r: Math.round((0.35 + rnd() * 0.7) * 10) / 10,
            o: Math.round((0.1 + rnd() * 0.35) * 100) / 100,
        };
    });
}

/** Background stars: magnitude classes; bright ones get diffraction spikes and a tint */
export function skyStars(disciplineId, width, height, count = 130) {
    const rnd = seeded(`sky:${disciplineId}`);
    const tints = ['#f4ecd8', '#cfe0ff', '#ffe2b8', '#f4ecd8'];
    return Array.from({ length: count }, () => {
        const m = rnd();
        const big = m > 0.93;
        const mid = !big && m > 0.78;
        const star = {
            x: Math.round(-300 + rnd() * (width + 600)),
            y: Math.round(-200 + rnd() * (height + 400)),
            r: Math.round((big ? 1.8 + rnd() * 1.2 : mid ? 1 + rnd() * 0.7 : 0.45 + rnd() * 0.7) * 10) / 10,
            o: Math.round((0.28 + rnd() * 0.62) * 100) / 100,
            twinkle: rnd() > 0.65,
            spike: big || (mid && rnd() > 0.5),
            spikePath: '',
            tint: tints[Math.floor(rnd() * tints.length)],
            delay: Math.round(rnd() * 60) / 10,
        };
        star.spikePath = spikeOf(star.r * (big ? 7 : 4.5));
        return star;
    });
}

/** Four-point diffraction spike of a given length (long vertical and horizontal rays, thin waist) */
export function spikeOf(len) {
    const L = Math.round(len * 10) / 10;
    const w = Math.round(len * 0.09 * 10) / 10;
    return `M 0 ${-L} L ${w} ${-w} L ${L} 0 L ${w} ${w} L 0 ${L} L ${-w} ${w} L ${-L} 0 L ${-w} ${-w} Z`;
}

/** Two shooting stars with a long pause: start point, length and delay (the animation lives in the stylesheet) */
export function shootingStars(disciplineId, width, height) {
    const rnd = seeded(`shoot:${disciplineId}`);
    return [0, 1].map((i) => ({
        x: Math.round(width * (0.1 + rnd() * 0.5)),
        y: Math.round(height * (0.05 + rnd() * 0.3)),
        delay: Math.round((3 + i * 9 + rnd() * 4) * 10) / 10,
    }));
}
