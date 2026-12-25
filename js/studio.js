/* The dashboard. Hiding or showing things here is convenience only:
   Apps Script checks the session on every change, whatever this page does. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { esc, icon, zMark, photo, toast } = ZC;
  const MAX_PHOTOS = 6;

  // The session token lives only in this tab and disappears when it closes.
  const session = {
    get() { try { return sessionStorage.getItem('zcrafts-session') || ''; } catch (e) { return this.t || ''; } },
    set(t) { this.t = t; try { t ? sessionStorage.setItem('zcrafts-session', t) : sessionStorage.removeItem('zcrafts-session'); } catch (e) { /* kept in memory */ } }
  };

  let products = [], settings = {}, filter = 'all', query = '', loaded = false;

  /* ---------- Requests ---------- */
  async function send(action, payload, seconds) {
    try {
      return await ZC.post(action, Object.assign({ token: session.get() }, payload), seconds);
    } catch (err) {
      if (err.code === 'AUTH') { session.set(''); askPassword('Your session ended. Sign in again to carry on; nothing you typed is lost.'); }
      throw err;
    }
  }
  function report(err) { if (err.code !== 'AUTH') toast(err.message, true); }

  /* ---------- Sign in ---------- */
  function askPassword(note) {
    $('login-note').textContent = note || (ZC.DEMO ? 'Preview: type anything to look around. Changes stay in this browser.' : '');
    $('login-note').hidden = !$('login-note').textContent;
    $('login-problem').textContent = '';
    $('password').value = '';
    if (!$('login').open) $('login').showModal();
    $('password').focus();
  }
  $('login').addEventListener('cancel', e => e.preventDefault());
  $('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const button = e.submitter || $('login-form').querySelector('.btn');
    const password = $('password').value;
    if (!password) return;
    await working(button, 'Signing in', async () => {
      try {
        session.set((await ZC.post('login', { password })).token);
        $('password').value = '';
        $('login').close();
        if (!loaded) await refresh();
      } catch (err) {
        $('login-problem').textContent = err.message;
        $('password').select();
      }
    });
  });
  $('signout').addEventListener('click', async () => {
    try { await ZC.post('logout', { token: session.get() }); } catch (e) { /* the session expires by itself */ }
    session.set('');
    location.reload();
  });

  async function working(button, label, work) {
    const before = button.innerHTML;
    button.disabled = true;
    button.textContent = label;
    try { return await work(t => { button.textContent = t; }); }
    finally { button.disabled = false; button.innerHTML = before; }
  }

  /* ---------- List ---------- */
  async function refresh() {
    $('app').hidden = false;
    if (!loaded) $('rows').innerHTML = `<div class="nothing">${zMark('busy')}<p role="status">Loading products</p></div>`;
    try {
      const data = await send('list');
      products = data.products;
      settings = data.settings;
      loaded = true;
      paint();
      fillDetails();
    } catch (err) {
      if (err.code === 'AUTH') { $('app').hidden = true; return; }
      if (loaded) return report(err);
      $('rows').innerHTML = `<div class="nothing">${zMark()}<h3>The products did not load</h3><p>${esc(err.message)}</p><button class="btn" data-do="refresh">Try again</button></div>`;
    }
  }

  const FILTERS = {
    all: ['Total products', () => true],
    in: ['Available', p => p.available],
    out: ['Out of stock', p => !p.available],
    star: ['Featured', p => p.featured]
  };

  function paint() {
    $('stats').innerHTML = Object.entries(FILTERS).map(([k, [label, test]]) =>
      `<button data-filter="${k}" aria-pressed="${k === filter}"><b>${products.filter(test).length}</b>${label}</button>`).join('');
    const q = query.trim().toLowerCase();
    const list = products.filter(FILTERS[filter][1])
      .filter(p => !q || [p.name, p.category, p.id].join(' ').toLowerCase().includes(q))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || b.id.localeCompare(a.id));
    $('rows').innerHTML = list.map(row).join('') || (products.length
      ? `<div class="nothing">${zMark()}<h3>No products here</h3><p>Nothing matches this filter or search.</p><button class="btn quiet" data-do="reset">Show all products</button></div>`
      : `<div class="nothing">${zMark()}<h3>Add your first product</h3><p>It appears on the website as soon as you save it.</p><button class="btn" data-do="add">Add product</button></div>`);
    $('cats').innerHTML = [...new Set(products.map(p => p.category).filter(Boolean))].sort().map(c => `<option value="${esc(c)}">`).join('');
  }

  const row = p => `<div class="row" data-id="${esc(p.id)}">
    <div class="frame">${zMark()}${p.images[0] ? photo(p.images[0], 240, '') : ''}</div>
    <div class="info"><h3 dir="auto">${esc(p.name)}</h3><p class="sub">${esc(p.category)}, ${esc(p.id)}</p></div>
    <form class="price-form" novalidate><span class="cur">${esc(settings.currency)}</span><input name="price" inputmode="decimal" value="${esc(p.price)}" aria-label="Price of ${esc(p.name)}" autocomplete="off"><button>Save</button></form>
    <label class="flip"><input type="checkbox" role="switch" data-set="available" ${p.available ? 'checked' : ''} aria-label="${esc(p.name)} in stock"><span>${p.available ? 'In stock' : 'Out'}</span></label>
    <button class="starred" data-do="star" aria-pressed="${p.featured}" aria-label="Feature ${esc(p.name)}" title="Show in Featured pieces">${icon('star')}</button>
    <div class="edit"><button class="plain" data-do="edit">Edit</button><button class="plain" data-do="delete">Delete</button></div></div>`;

  const byId = id => products.find(p => p.id === id);
  function replace(p) {
    const i = products.findIndex(x => x.id === p.id);
    if (i < 0) products.push(p); else products[i] = p;
    paint();
  }

  /** Small one-field changes made straight from the list. */
  async function quick(id, changes, done) {
    const el = document.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
    if (el) el.classList.add('busy');
    try {
      replace((await send('update', { id, product: changes })).product);
      toast(done);
    } catch (err) {
      paint();                                  // puts the control back to the saved value
      report(err);
      if (err.code === 'NOT_FOUND') refresh();
    }
  }

  /** Accepts 1250, 1,250, 1,250.50, 1.250,50 and Arabic digits. */
  function readPrice(text) {
    let s = String(text).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[٬\s]/g, '');
    const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.');
    if (comma > -1 && dot > -1) s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (comma > -1) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }

  $('rows').addEventListener('input', e => {
    const f = e.target.closest('.price-form');
    if (f) f.classList.toggle('dirty', readPrice(e.target.value) !== byId(f.closest('.row').dataset.id).price);
  });
  $('rows').addEventListener('submit', e => {
    e.preventDefault();
    const id = e.target.closest('.row').dataset.id, price = readPrice(e.target.price.value);
    if (!(price >= 0)) return toast('Enter the price as a number, for example 1250.', true);
    if (price === byId(id).price) return;
    quick(id, { price }, 'Price saved');
  });
  $('rows').addEventListener('change', e => {
    if (e.target.dataset.set !== 'available') return;
    quick(e.target.closest('.row').dataset.id, { available: e.target.checked }, e.target.checked ? 'Marked in stock' : 'Marked out of stock');
  });
  $('stats').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) { filter = b.dataset.filter; paint(); $('stats').querySelector(`[data-filter=${filter}]`).focus(); }
  });
  $('q').addEventListener('input', e => { query = e.target.value; paint(); });

  /* ---------- Add and edit ---------- */
  const form = $('product-form');
  let editing = null, shots = [], startState = '', requestId = '';
  // A shot is {url} once stored, or {blob, preview} until it is uploaded on save.

  const state = () => JSON.stringify([form.elements.name.value, form.price.value, form.category.value, form.description.value,
    form.available.checked, form.featured.checked, shots.map(s => s.url || s.preview)]);

  function openEditor(p) {
    editing = p || null;
    requestId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    $('editor-h').textContent = p ? 'Edit product' : 'Add product';
    $('save').textContent = p ? 'Save changes' : 'Add product';
    $('cur').textContent = settings.currency;
    form.elements.name.value = p ? p.name : '';
    form.price.value = p ? p.price : '';
    form.category.value = p ? p.category : '';
    form.description.value = p ? p.description : '';
    form.available.checked = p ? p.available : true;
    form.featured.checked = p ? p.featured : false;
    shots = p ? p.images.map(url => ({ url })) : [];
    $('link').value = '';
    problem('');
    paintShots();
    startState = state();
    $('editor').showModal();
    $('editor').querySelector('.body').scrollTop = 0;
  }

  function problem(text, field) {
    $('editor-problem').textContent = text;
    form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
  }

  function paintShots() {
    $('shelf').innerHTML = shots.map((s, i) => `<div class="shot"><div class="frame">${zMark()}${photo(s.url || s.preview, 500, i ? 'Photo ' + (i + 1) : 'Cover photo')}</div>
      <div class="opts">${i ? `<button type="button" data-cover="${i}">Cover</button>` : ''}<button type="button" data-drop="${i}" aria-label="Remove photo ${i + 1}">${icon('close')}</button></div></div>`).join('') +
      (shots.length < MAX_PHOTOS ? `<button type="button" class="drop" data-do="pick">${icon('plus')}<span>${shots.length ? 'Add' : 'Choose photos'}</span></button>` : '');
  }

  /** Shrinks a photo in the browser: phone photos are 5 to 12 MB, the website needs about 300 KB. */
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d');
      g.fillStyle = '#e9dfd0';                 // behind cut-out PNG photos
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(), 'image/jpeg', .85));
    } finally { URL.revokeObjectURL(url); }
  }

  async function addFiles(files) {
    let bad = 0;
    const list = [...files], room = MAX_PHOTOS - shots.length;
    for (const file of list.slice(0, room)) {
      try {
        const blob = await shrink(file);
        shots.push({ blob, preview: URL.createObjectURL(blob) });
      } catch (e) { bad++; }
    }
    paintShots();
    if (bad) toast('Some files could not be opened. Use JPG, PNG or WebP photos.', true);
    else if (list.length > room) toast(`A product can have up to ${MAX_PHOTOS} photos.`, true);
  }
  $('files').addEventListener('change', async e => { await addFiles(e.target.files); e.target.value = ''; });
  const shelf = $('shelf');
  shelf.addEventListener('dragover', e => { e.preventDefault(); const d = shelf.querySelector('.drop'); if (d) d.classList.add('over'); });
  shelf.addEventListener('dragleave', () => { const d = shelf.querySelector('.drop'); if (d) d.classList.remove('over'); });
  shelf.addEventListener('drop', e => { e.preventDefault(); addFiles(e.dataTransfer.files); });
  shelf.addEventListener('click', e => {
    const cover = e.target.closest('[data-cover]'), drop = e.target.closest('[data-drop]');
    if (cover) shots.unshift(shots.splice(Number(cover.dataset.cover), 1)[0]);
    if (drop) {
      const gone = shots.splice(Number(drop.dataset.drop), 1)[0];
      if (gone.fresh) send('discardImage', { url: gone.url }).catch(() => {});
    }
    if (cover || drop) paintShots();
  });

  function addLink() {
    const url = $('link').value.trim();
    if (!/^https:\/\/\S+$/i.test(url)) return toast('Photo links must start with https://', true);
    if (shots.length >= MAX_PHOTOS) return toast(`A product can have up to ${MAX_PHOTOS} photos.`, true);
    shots.push({ url });
    $('link').value = '';
    paintShots();
  }
  $('link').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } });

  const base64 = blob => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = no;
    r.readAsDataURL(blob);
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    problem('');
    const name = form.elements.name.value.trim(), price = readPrice(form.price.value), category = form.category.value.trim();
    if (!name) return problem('Give the product a name.', form.elements.name);
    if (!(price >= 0)) return problem('Enter the price as a number, for example 1250.', form.price);
    if (!category) return problem('Choose or type a category.', form.category);

    await working($('save'), 'Saving', async say => {
      $('editor').inert = true;
      try {
        const waiting = shots.filter(s => !s.url);
        for (let i = 0; i < waiting.length; i++) {
          say(`Uploading photo ${i + 1} of ${waiting.length}`);
          const s = waiting[i];
          // The address is kept, so trying again after a failure does not upload it twice.
          s.url = (await send('uploadImage', { type: 'image/jpeg', data: await base64(s.blob) }, 120)).url;
          s.fresh = true;
        }
        say('Saving');
        const product = { name, price, category, description: form.description.value, available: form.available.checked,
          featured: form.featured.checked, images: shots.map(s => s.url) };
        const result = editing ? await send('update', { id: editing.id, product }) : await send('create', { product, requestId });
        shots = [];
        $('editor').close();
        if (!editing) { filter = 'all'; query = $('q').value = ''; }
        replace(result.product);
        toast(editing ? 'Changes saved' : 'Product added');
      } catch (err) {
        if (err.code !== 'AUTH') problem(err.message);
      } finally {
        $('editor').inert = false;
      }
    });
    $('save').textContent = editing ? 'Save changes' : 'Add product';
  });

  async function cancelEditor() {
    if (state() !== startState && !await confirm('Discard your changes?', 'What you typed and the photos you added will not be saved.', 'Discard', 'Keep editing')) return;
    shots.filter(s => s.fresh).forEach(s => send('discardImage', { url: s.url }).catch(() => {}));
    shots = [];
    $('editor').close();
  }
  $('editor').addEventListener('cancel', e => { e.preventDefault(); cancelEditor(); });

  /* ---------- Delete ---------- */
  function confirm(title, text, yes, no) {
    $('confirm-h').textContent = title;
    $('confirm-text').textContent = text;
    $('confirm-yes').textContent = yes;
    $('confirm-no').textContent = no;
    $('confirm').showModal();
    $('confirm-no').focus();
    return new Promise(done => {
      const end = v => () => { $('confirm').onclose = null; $('confirm').close(); done(v); };
      $('confirm-yes').onclick = end(true);
      $('confirm-no').onclick = end(false);
      $('confirm').onclose = () => done(false);
    });
  }

  async function remove(id) {
    const p = byId(id);
    if (!await confirm(`Delete ${p.name}?`, 'It leaves the website straight away. Its photos go to the bin in Google Drive.', 'Delete', 'Keep it')) return;
    const el = document.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
    if (el) el.classList.add('busy');
    try {
      await send('delete', { id });
      products = products.filter(x => x.id !== id);
      paint();
      toast('Product deleted');
    } catch (err) {
      paint();
      report(err);
      if (err.code === 'NOT_FOUND') refresh();
    }
  }

  /* ---------- Store details ---------- */
  const details = $('details-form');
  function fillDetails() {
    for (const key in settings) if (details.elements[key]) details.elements[key].value = settings[key];
  }
  details.addEventListener('submit', async e => {
    e.preventDefault();
    $('details-problem').textContent = '';
    await working(details.querySelector('.save .btn'), 'Saving', async () => {
      try {
        settings = (await send('saveSettings', { settings: Object.fromEntries(new FormData(details)) })).settings;
        fillDetails();
        paint();
        toast('Details saved');
      } catch (err) { if (err.code !== 'AUTH') $('details-problem').textContent = err.message; }
    });
  });

  /* ---------- Tabs and buttons ---------- */
  function tab(name) {
    ['products', 'details'].forEach(n => {
      $(n).hidden = n !== name;
      $('tab-' + n).setAttribute('aria-selected', n === name);
      $('tab-' + n).tabIndex = n === name ? 0 : -1;
    });
    scrollTo(0, 0);
  }
  document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) tab(b.id.slice(4)); });
  document.querySelector('.tabs').addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const other = document.querySelector('.tabs [aria-selected=false]');
    tab(other.id.slice(4)); other.focus();
  });
  $('add').addEventListener('click', () => openEditor());
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const holder = b.closest('.row'), id = holder && holder.dataset.id;
    ({
      add: () => openEditor(),
      edit: () => openEditor(byId(id)),
      delete: () => remove(id),
      star: () => quick(id, { featured: !byId(id).featured }, byId(id).featured ? 'Removed from Featured' : 'Added to Featured'),
      reset: () => { filter = 'all'; query = $('q').value = ''; paint(); },
      refresh, pick: () => $('files').click(), link: addLink, cancel: cancelEditor
    })[b.dataset.do]();
  });
  addEventListener('beforeunload', e => { if ($('editor').open && state() !== startState) e.preventDefault(); });

  /* ---------- Start ---------- */
  $('find-icon').innerHTML = icon('search');
  $('add').innerHTML = icon('plus') + 'Add product';
  document.querySelector('.editor .x').innerHTML = icon('close');
  if (session.get()) refresh(); else askPassword();
})();
