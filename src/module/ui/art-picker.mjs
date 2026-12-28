/**
 * Artwork picker for a character: upload (with crop and shrinking in the browser) or choose from the own pictures, sets the portrait and / or the
 * prototype token. Uploading and browsing use Foundry's FilePicker and its permissions (Upload files / Browse files); the normal file browser stays
 * reachable by a button. Rules and arithmetic: rules/art-picker.mjs.
 */
import { tr } from '../i18n.mjs';
import * as A from '../rules/art-picker.mjs';

const picker = () => foundry.applications.apps.FilePicker.implementation;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

class ArtPicker extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
        classes: ['dh-art-picker'],
        window: { title: 'DH2.ArtPicker.Title', resizable: false },
        position: { width: 880, height: 'auto' },
    };

    constructor(actor, options = {}) {
        super({ ...options, id: `dh-art-picker-${actor.uuid.replace(/\W/g, '-')}` });
        this.actor = actor;
        this.canUpload = game.user.can('FILES_UPLOAD');
        this.canBrowse = game.user.can('FILES_BROWSE');
        this.tab = this.canUpload ? 'upload' : 'mine';
        this.target = 'both';
        this.crop = { zoom: 1, cx: 0.5, cy: 0.5 };
        this.source = null; // ImageBitmap of the chosen file
        this.file = null;
        this.chosen = null; // { path, image }
        this.folder = A.userFolder(game.user.name);
    }

    get title() { return `${tr('DH2.ArtPicker.Title')} – ${this.actor.name}`; }

    async _renderHTML() {
        const t = (k, d) => tr(`DH2.ArtPicker.${k}`, d);
        return `<div class="dh-art">
<nav class="dh-art__tabs" role="tablist">
  <button type="button" role="tab" data-tab="upload" ${this.canUpload ? '' : 'disabled'}>${t('TabUpload')}</button>
  <button type="button" role="tab" data-tab="mine" ${this.canBrowse ? '' : 'disabled'}>${t('TabMine')}</button>
  <label class="dh-art__target">${t('Target')}
    <select data-role="target"><option value="both">${t('TargetBoth')}</option><option value="portrait">${t('TargetPortrait')}</option><option value="token">${t('TargetToken')}</option></select>
  </label>
</nav>
<div class="dh-art__body">
  <section class="dh-art__main" data-pane="upload">
    ${this.canUpload ? '' : `<p class="dh-art__warn">${t('NoUpload')}</p>`}
    <div class="dh-art__drop" data-role="drop" tabindex="0">
      <p>${t('DropHint')}</p><p class="dh-art__muted">${t('DropLimit', { mb: A.MAX_BYTES / 1048576 })}</p>
      <button type="button" data-role="choose" ${this.canUpload ? '' : 'disabled'}>${t('ChooseFile')}</button>
      <input type="file" hidden accept="image/png,image/jpeg,image/webp" data-role="file" />
    </div>
    <div class="dh-art__crop" data-role="cropbox" hidden>
      <canvas data-role="crop"></canvas>
      <label>${t('Zoom')} <input type="range" min="1" max="4" step="0.01" value="1" data-role="zoom" /></label>
      <p class="dh-art__muted">${t('CropHint')}</p>
    </div>
    <p class="dh-art__info" data-role="info" hidden></p>
  </section>
  <section class="dh-art__main" data-pane="mine" hidden>
    ${this.canBrowse ? '' : `<p class="dh-art__warn">${t('NoBrowse')}</p>`}
    <div class="dh-art__tools"><input type="search" data-role="search" placeholder="${t('Search')}" />${game.user.isGM ? '<select data-role="folder"></select>' : ''}</div>
    <div class="dh-art__grid" data-role="grid"></div>
    <p class="dh-art__muted" data-role="count"></p>
  </section>
  <aside class="dh-art__preview">
    <h3>${t('Preview')}</h3>
    <canvas data-role="pv-portrait" width="180" height="240" class="dh-art__pv-portrait"></canvas><small>${t('Portrait')}</small>
    <canvas data-role="pv-token" width="96" height="96" class="dh-art__pv-token"></canvas><small>${t('Token')}</small>
  </aside>
</div>
<footer class="dh-art__foot">
  <button type="button" data-role="browser">${t('OpenBrowser')}</button>
  <span class="dh-art__spacer"></span>
  <button type="button" data-role="cancel">${t('Cancel')}</button>
  <button type="button" class="dh-art__apply" data-role="apply" disabled>${t('Apply')}</button>
</footer>
</div>`;
    }

    _replaceHTML(result, content) {
        content.innerHTML = result;
        this.#wire(content);
    }

    #q(role) { return this.element.querySelector(`[data-role="${role}"]`); }

    #wire(root) {
        const q = (r) => root.querySelector(`[data-role="${r}"]`);
        root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => this.#setTab(b.dataset.tab)));
        q('target').addEventListener('change', (e) => { this.target = e.target.value; this.#redraw(); });
        const drop = q('drop');
        const fileInput = q('file');
        q('choose').addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', () => fileInput.files[0] && this.#loadFile(fileInput.files[0]));
        drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-over'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
        drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('is-over'); const f = e.dataTransfer?.files?.[0]; if (f) this.#loadFile(f); });
        root.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files ?? [])][0]; if (f) { e.preventDefault(); this.#loadFile(f); } });
        const crop = q('crop');
        crop.addEventListener('pointerdown', (e) => { crop.setPointerCapture(e.pointerId); crop._last = { x: e.clientX, y: e.clientY }; });
        crop.addEventListener('pointermove', (e) => {
            if (!crop._last || !this.source) return;
            const dx = e.clientX - crop._last.x;
            const dy = e.clientY - crop._last.y;
            crop._last = { x: e.clientX, y: e.clientY };
            Object.assign(this.crop, A.panCentre({ imgW: this.source.width, imgH: this.source.height, aspect: A.aspectFor(this.target), ...this.crop }, dx, dy, crop.clientWidth, crop.clientHeight));
            this.#redraw();
        });
        crop.addEventListener('pointerup', () => { crop._last = null; });
        crop.addEventListener('wheel', (e) => { e.preventDefault(); this.crop.zoom = Math.min(4, Math.max(1, this.crop.zoom - Math.sign(e.deltaY) * 0.1)); q('zoom').value = this.crop.zoom; this.#redraw(); }, { passive: false });
        q('zoom').addEventListener('input', (e) => { this.crop.zoom = Number(e.target.value); this.#redraw(); });
        q('search').addEventListener('input', () => this.#filterGrid());
        q('folder')?.addEventListener('change', (e) => { this.folder = e.target.value; this.#loadGrid(); });
        q('browser').addEventListener('click', () => this.#openBrowser());
        q('cancel').addEventListener('click', () => this.close());
        q('apply').addEventListener('click', () => this.#apply());
        this.#setTab(this.tab);
    }

    #setTab(tab) {
        this.tab = tab;
        this.element.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
        this.element.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
        if (tab === 'mine' && this.canBrowse) this.#loadGrid();
        this.#redraw();
    }

    /* ----------------------------------------------- upload tab ----------------------------------------------- */

    async #loadFile(file) {
        const check = A.checkFile(file);
        const info = this.#q('info');
        if (!check.ok) {
            info.hidden = false;
            info.textContent = tr(`DH2.ArtPicker.Err.${check.reason}`, { mb: A.MAX_BYTES / 1048576 });
            return;
        }
        try {
            this.source?.close?.();
            this.source = await createImageBitmap(file);
        } catch (e) {
            info.hidden = false;
            info.textContent = tr('DH2.ArtPicker.Err.read');
            return;
        }
        this.file = file;
        this.crop = { zoom: 1, cx: 0.5, cy: 0.5 };
        this.#q('zoom').value = 1;
        this.#q('drop').hidden = true;
        this.#q('cropbox').hidden = false;
        info.hidden = false;
        info.innerHTML = `<strong>${esc(file.name)}</strong> · ${kb(file.size)} · ${this.source.width} × ${this.source.height} px<br><span class="dh-art__muted">${esc(tr('DH2.ArtPicker.Shrink', { side: A.MAX_SIDE, folder: this.folder }))}</span>`;
        this.#redraw();
    }

    /* ------------------------------------------------ own pictures ------------------------------------------------ */

    async #loadGrid() {
        const grid = this.#q('grid');
        grid.innerHTML = '';
        let list = [];
        try {
            const res = await picker().browse('data', this.folder);
            list = A.listImages(res.files);
            if (game.user.isGM) await this.#fillFolders();
        } catch (e) {
            list = []; // the folder does not exist yet: it is made at the first upload
        }
        this.items = list;
        for (const item of list) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'dh-art__cell';
            b.dataset.path = item.path;
            b.title = item.name;
            b.innerHTML = `<img loading="lazy" src="${esc(item.path)}" alt="" /><span>${esc(item.name)}</span>`;
            b.addEventListener('click', () => this.#choose(item.path));
            b.addEventListener('dblclick', async () => { await this.#choose(item.path); this.#apply(); });
            grid.append(b);
        }
        this.#filterGrid();
    }

    async #fillFolders() {
        const sel = this.#q('folder');
        if (!sel || sel.options.length) return;
        const res = await picker().browse('data', A.ART_ROOT).catch(() => ({ dirs: [] }));
        const dirs = [A.userFolder(game.user.name), ...res.dirs.map((d) => decodeURIComponent(d))].filter((v, i, a) => a.indexOf(v) === i);
        sel.innerHTML = dirs.map((d) => `<option value="${esc(d)}" ${d === this.folder ? 'selected' : ''}>${esc(d.split('/').pop())}</option>`).join('');
    }

    #filterGrid() {
        const needle = this.#q('search').value.trim().toLowerCase();
        let shown = 0;
        this.element.querySelectorAll('.dh-art__cell').forEach((c) => {
            const hit = !needle || c.title.toLowerCase().includes(needle);
            c.hidden = !hit;
            if (hit) shown += 1;
        });
        this.#q('count').textContent = this.canBrowse ? tr('DH2.ArtPicker.Count', { n: shown }) : '';
    }

    async #choose(path) {
        const image = new Image();
        image.src = path;
        try { await image.decode(); } catch (e) { return; }
        this.chosen = { path, image };
        this.element.querySelectorAll('.dh-art__cell').forEach((c) => c.classList.toggle('is-selected', c.dataset.path === path));
        this.#redraw();
    }

    #openBrowser() {
        new (picker())({
            type: 'image',
            current: this.actor._source.img,
            callback: async (path) => { this.#setTab('mine'); await this.#choose(path); },
        }).render({ force: true });
    }

    /* ------------------------------------------------- drawing ------------------------------------------------- */

    /** The current picture and the part of it that is shown */
    #current() {
        if (this.tab === 'upload' && this.source) return { image: this.source, w: this.source.width, h: this.source.height, crop: this.crop };
        if (this.tab === 'mine' && this.chosen) return { image: this.chosen.image, w: this.chosen.image.naturalWidth, h: this.chosen.image.naturalHeight, crop: { zoom: 1, cx: 0.5, cy: 0.5 } };
        return null;
    }

    #draw(canvas, cur, aspect, middleSquare = false) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!cur) return;
        let r = A.cropRect({ imgW: cur.w, imgH: cur.h, aspect, ...cur.crop });
        if (middleSquare) {
            // the token of a 3:4 picture shows its middle part
            const side = Math.min(r.sw, r.sh);
            r = { sx: r.sx + (r.sw - side) / 2, sy: r.sy + (r.sh - side) / 2, sw: side, sh: side };
        }
        ctx.drawImage(cur.image, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
    }

    #redraw() {
        if (!this.element) return;
        const cur = this.#current();
        const aspect = A.aspectFor(this.target);
        const crop = this.#q('crop');
        if (crop) {
            const w = aspect >= 1 ? 300 : 270;
            const h = Math.round(w / aspect);
            if (crop.width !== w || crop.height !== h) { crop.width = w; crop.height = h; }
            if (this.tab === 'upload') this.#draw(crop, cur, aspect);
        }
        const portraitAspect = A.PORTRAIT_ASPECT;
        const pvPortrait = this.#q('pv-portrait');
        const pvToken = this.#q('pv-token');
        pvPortrait.style.opacity = this.target === 'token' ? 0.35 : 1;
        pvToken.style.opacity = this.target === 'portrait' ? 0.35 : 1;
        if (this.target === 'token') {
            this.#draw(pvToken, cur, A.TOKEN_ASPECT);
            this.#draw(pvPortrait, null, portraitAspect);
        } else {
            this.#draw(pvPortrait, cur && this.target === 'both' ? cur : cur, portraitAspect);
            this.#draw(pvToken, cur, portraitAspect, true);
        }
        this.#q('apply').disabled = !cur || (this.tab === 'upload' && !this.canUpload);
    }

    /* ------------------------------------------------- apply ------------------------------------------------- */

    async #ensureFolder() {
        for (const dir of [A.ART_ROOT, this.folder]) {
            try { await picker().createDirectory('data', dir); } catch (e) { /* exists already, or no right: the upload says so */ }
        }
    }

    async #uploadCropped() {
        const aspect = A.aspectFor(this.target);
        const size = A.outputSize(aspect);
        const canvas = document.createElement('canvas');
        canvas.width = size.w;
        canvas.height = size.h;
        const r = A.cropRect({ imgW: this.source.width, imgH: this.source.height, aspect, ...this.crop });
        canvas.getContext('2d').drawImage(this.source, r.sx, r.sy, r.sw, r.sh, 0, 0, size.w, size.h);
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', 0.85));
        if (!blob) throw new Error('The picture could not be converted');
        const name = A.fileName(this.actor.name, this.target === 'token' ? 'token' : 'portrait', Date.now());
        const file = new File([blob], name, { type: 'image/webp' });
        await this.#ensureFolder();
        const res = await picker().upload('data', this.folder, file, {}, { notify: false });
        if (!res?.path) throw new Error('Upload refused');
        return res.path;
    }

    /**
     * The token picture as a real circle: the middle square of the chosen picture, cut round, transparent outside (WebP with alpha),
     * uploaded as its own file. The preview always showed a round token; without this the token on the scene stayed a square picture.
     */
    async #uploadRoundToken() {
        const cur = this.#current();
        if (!cur) return null;
        const aspect = this.target === 'token' ? A.TOKEN_ASPECT : A.PORTRAIT_ASPECT;
        let r = A.cropRect({ imgW: cur.w, imgH: cur.h, aspect, ...cur.crop });
        const side = Math.min(r.sw, r.sh);
        r = { sx: r.sx + (r.sw - side) / 2, sy: r.sy + (r.sh - side) / 2, sw: side, sh: side };
        const size = Math.max(64, Math.min(512, Math.round(side)));
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(cur.image, r.sx, r.sy, r.sw, r.sh, 0, 0, size, size);
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', 0.9));
        if (!blob) throw new Error('The token picture could not be converted');
        const file = new File([blob], A.fileName(this.actor.name, 'token', Date.now()), { type: 'image/webp' });
        await this.#ensureFolder();
        const res = await picker().upload('data', this.folder, file, {}, { notify: false });
        if (!res?.path) throw new Error('Upload refused');
        return res.path;
    }

    async #apply() {
        const button = this.#q('apply');
        button.disabled = true;
        try {
            const path = this.tab === 'upload' ? await this.#uploadCropped() : this.chosen?.path;
            if (!path) return;
            const updates = A.updatesFor(this.target, path);
            let tokenPath = path;
            if (this.target !== 'portrait') {
                // the token is a round picture of its own; without the right to upload it keeps the square picture and the player is told
                if (this.canUpload) tokenPath = (await this.#uploadRoundToken()) ?? path;
                else ui.notifications.warn(tr('DH2.ArtPicker.TokenSquare'));
                updates['prototypeToken.texture.src'] = tokenPath;
            }
            await this.actor.update(updates);
            // a token on the scene that belongs to this character only (not linked): its own copy of the picture
            if (this.actor.isToken && this.target !== 'portrait') await this.actor.token.update({ 'texture.src': tokenPath });
            ui.notifications.info(tr('DH2.ArtPicker.Done'));
            this.close();
        } catch (e) {
            console.warn('Dark Heresy 2e | artwork', e);
            ui.notifications.error(tr('DH2.ArtPicker.Failed'));
            button.disabled = false;
        }
    }

    async close(options) {
        this.source?.close?.();
        return super.close(options);
    }
}

/** Open the picker for a character (owner or GM only) */
export function openArtPicker(actor) {
    if (!actor?.isOwner) return null;
    return new ArtPicker(actor).render({ force: true });
}
