/**
 * Character artwork: the pure part of the picker (no Foundry). File checks, the folder of a player, file names, and the crop / pan arithmetic.
 * The dialog is ui/art-picker.mjs; uploading and browsing always go through Foundry's own FilePicker and its permissions.
 */
export const ART_ROOT = 'dark-heresy-art';
export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_SIDE = 1024;
export const TYPES = Object.freeze(['image/png', 'image/jpeg', 'image/webp']);
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|avif|svg)$/i;
export const PORTRAIT_ASPECT = 3 / 4;
export const TOKEN_ASPECT = 1;

/** { ok, reason } reason: 'type' | 'size' | 'empty' */
export function checkFile(file, maxBytes = MAX_BYTES) {
    if (!file || !(Number(file.size) > 0)) return { ok: false, reason: 'empty' };
    if (!TYPES.includes(String(file.type).toLowerCase())) return { ok: false, reason: 'type' };
    if (Number(file.size) > maxBytes) return { ok: false, reason: 'size' };
    return { ok: true, reason: '' };
}

/** A safe path segment: lower case, no accents, letters and digits separated by single hyphens; 'x' when nothing is left */
export function slug(text, fallback = 'x') {
    const s = String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return s.slice(0, 48) || fallback;
}

/** The folder of one player: every player has their own, so nobody overwrites the pictures of another */
export const userFolder = (userName) => `${ART_ROOT}/${slug(userName, 'user')}`;

/** The name of an uploaded file: <character>-<portrait|token>-<stamp>.webp (the stamp keeps old pictures, nothing is overwritten) */
export const fileName = (actorName, kind, stamp) => `${slug(actorName, 'actor')}-${kind === 'token' ? 'token' : 'portrait'}-${String(stamp).replace(/\D/g, '') || '0'}.webp`;

export const isImagePath = (path) => IMAGE_EXT.test(String(path ?? '').split('?')[0]);

/** The size of the result: the longer side is at most `max`, the aspect is kept */
export function outputSize(aspect, max = MAX_SIDE) {
    return aspect >= 1 ? { w: max, h: Math.round(max / aspect) } : { w: Math.round(max * aspect), h: max };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * The part of the source image that the frame shows. zoom >= 1 (1 = the frame is just covered), (cx, cy) = the centre in 0..1 of the image.
 * @returns { sx, sy, sw, sh } in source pixels, always inside the image
 */
export function cropRect({ imgW, imgH, aspect, zoom = 1, cx = 0.5, cy = 0.5 }) {
    const z = Math.max(1, Number(zoom) || 1);
    let sw;
    let sh;
    if (imgW / imgH > aspect) { sh = imgH / z; sw = sh * aspect; } else { sw = imgW / z; sh = sw / aspect; }
    const sx = clamp(cx * imgW - sw / 2, 0, imgW - sw);
    const sy = clamp(cy * imgH - sh / 2, 0, imgH - sh);
    return { sx, sy, sw, sh };
}

/** Dragging by (dx, dy) screen pixels in a frame of frameW x frameH: the new centre (clamped by cropRect when used) */
export function panCentre({ imgW, imgH, aspect, zoom, cx, cy }, dx, dy, frameW, frameH) {
    const r = cropRect({ imgW, imgH, aspect, zoom, cx, cy });
    const nx = (r.sx + r.sw / 2 - (dx * r.sw) / frameW) / imgW;
    const ny = (r.sy + r.sh / 2 - (dy * r.sh) / frameH) / imgH;
    return { cx: clamp(nx, 0, 1), cy: clamp(ny, 0, 1) };
}

/** What the sheet sets: 'both' = one file for portrait and token (3:4 cut, the token shows its middle), 'portrait', 'token' (square cut) */
export const aspectFor = (target) => (target === 'token' ? TOKEN_ASPECT : PORTRAIT_ASPECT);

/** The document updates for a chosen path */
export function updatesFor(target, path) {
    const out = {};
    if (target === 'portrait' || target === 'both') out.img = path;
    if (target === 'token' || target === 'both') out['prototypeToken.texture.src'] = path;
    // the middle of a 3:4 picture in a round token: fit the picture to cover it
    if (target === 'both') out['prototypeToken.texture.fit'] = 'cover';
    return out;
}

/** Folders and files of a browse answer: only the pictures of the folder, sorted by name */
export const listImages = (files = []) => files.filter(isImagePath).map((p) => ({ path: p, name: decodeURIComponent(String(p).split('/').pop()) })).sort((a, b) => a.name.localeCompare(b.name));
