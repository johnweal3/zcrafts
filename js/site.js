(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { esc, icon, zMark, photo, money, store } = ZC;
  const CACHE = 'zcrafts-catalog';
  const PAGE = 24;
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;

  let products = [], settings = {}, loadedAt = 0, ready = false, shown = PAGE;
  const view = { q: '', cat: '', sort: 'new' };

  /* ---------- Load ---------- */
  function use(data) {
    products = data.products || [];
    settings = data.settings || {};
    ready = true;
    paintSettings();
    paintFeatured();
    paintChips();
    paintGrid();
    describe();
    route();
  }

  async function load() {
    const saved = ZC.DEMO ? null : store.get(CACHE);
    if (saved && !ready) use(saved);       // show the last known products at once
    if (!ready) skeleton();
    try {
      const fresh = await ZC.catalog();
      loadedAt = Date.now();
      $('stale').hidden = true;
      if (!ready || JSON.stringify(fresh) !== JSON.stringify({ products, settings })) use(fresh);
      else if (!piece.open) route();
      if (!ZC.DEMO) store.set(CACHE, fresh);
    } catch (err) {
      if (ready) $('stale').hidden = false;
      else failed(err);
    }
  }

  function skeleton() {
    $('grid').setAttribute('aria-busy', 'true');
    $('grid').innerHTML = Array(8).fill(`<div class="card ghost" aria-hidden="true"><div class="frame">${zMark('busy')}</div><div class="bar"></div><div class="bar"></div></div>`).join('');
    $('count').textContent = 'Loading products';
  }

  function failed(err) {
    $('count').textContent = '';
    $('grid').removeAttribute('aria-busy');
    $('grid').innerHTML = `<div class="empty">${zMark()}<h3>The collection did not load</h3><p>${esc(err.message)}</p><button class="btn" data-do="retry">Try again</button></div>`;
  }

  /* ---------- Cards ---------- */
  function card(p, i, width) {
    const [first, second] = p.images;
    return `<a class="card wipe${p.available ? '' : ' out'}" style="--i:${i % 8}" href="#${esc(p.id)}">
      <div class="frame">${zMark()}${first ? photo(first, width, p.name) : ''}${second ? photo(second, width, '').replace('<img src=', '<img class="alt" data-later=') : ''}${p.available ? '' : '<span class="tag">Out of stock</span>'}</div>
      <div class="txt"><h3 dir="auto">${esc(p.name)}</h3><span class="price">${esc(money(p.price, settings.currency))}</span><span class="cat" dir="auto">${esc(p.category)}</span></div></a>`;
  }

  function paintFeatured() {
    const list = products.filter(p => p.featured).sort((a, b) => b.available - a.available || byNew(a, b)).slice(0, 5);
    $('featured').hidden = !list.length;
    $('spread').dataset.n = list.length;
    $('spread').innerHTML = list.map((p, i) => card(p, i, i ? 700 : 1200)).join('');
  }

  const byNew = (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || b.id.localeCompare(a.id);
  const plain = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').toLowerCase();

  function matches() {
    const words = plain(view.q).split(/\s+/).filter(Boolean);
    const list = products.filter(p => {
      if (view.cat && p.category !== view.cat) return false;
      const text = plain([p.name, p.category, p.description, p.id].join(' '));
      return words.every(w => text.includes(w));
    });
    const order = {
      new: byNew,
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
      name: (a, b) => a.name.localeCompare(b.name)
    }[view.sort];
    return list.sort(order);
  }

  function paintChips() {
    const names = [...new Set(products.map(p => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (view.cat && !names.includes(view.cat)) view.cat = '';
    $('tools').hidden = !products.length;
    $('chips').hidden = names.length < 2;
    $('chips').innerHTML = ['', ...names].map(n =>
      `<button type="button" data-cat="${esc(n)}" aria-pressed="${n === view.cat}" dir="auto">${esc(n || 'All')}</button>`).join('');
  }

  function paintGrid() {
    const grid = $('grid'), list = matches();
    grid.removeAttribute('aria-busy');
    $('more').hidden = list.length <= shown;
    if (list.length) {
      $('count').textContent = list.length + (list.length === 1 ? ' piece' : ' pieces');
      grid.innerHTML = list.slice(0, shown).map((p, i) => card(p, i, 700)).join('');
    } else if (products.length) {
      $('count').textContent = 'No matches';
      grid.innerHTML = `<div class="empty">${zMark()}<h3>Nothing matches your search</h3><p>Try a shorter word, or look through every category.</p><button class="btn" data-do="clear">Show all pieces</button></div>`;
    } else {
      $('count').textContent = '';
      grid.innerHTML = `<div class="empty">${zMark()}<h3>The first pieces are on their way</h3><p>There is nothing to show yet. Contact us to hear what is coming.</p><a class="btn" href="#contact">Contact us</a></div>`;
    }
  }

  /* ---------- Store details ---------- */
  const waLink = text => settings.whatsapp && `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(text)}`;
  const web = url => /^https:\/\//i.test(url || '') ? url : '';

  function paintSettings() {
    document.querySelectorAll('[data-text]').forEach(el => {
      const value = settings[el.dataset.text];
      if (!value) return;
      if (el.id === 'story') el.innerHTML = value.split(/\n{2,}/).map(t => `<p dir="auto">${esc(t)}</p>`).join('');
      else { el.textContent = value; el.dir = 'auto'; }
    });
    const hello = waLink('Hello ZCrafts, I have a question about your products.');
    const wa = $('wa');
    wa.hidden = !hello;
    if (hello) { wa.href = hello; wa.innerHTML = icon('whatsapp') + '<span class="sr">Message us on WhatsApp</span>'; external(wa); }

    const ways = [];
    if (hello) ways.push([hello, icon('whatsapp') + 'WhatsApp']);
    if (web(settings.instagram)) ways.push([settings.instagram, 'Instagram']);
    if (settings.phone) ways.push(['tel:' + settings.phone.replace(/[^\d+]/g, ''), esc(settings.phone)]);
    if (settings.email) ways.push(['mailto:' + settings.email, esc(settings.email)]);
    $('ways').innerHTML = ways.map(([href, label], i) => `<a class="btn${i ? ' quiet' : ''}" href="${esc(href)}"${/^http/.test(href) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`).join('');

    const links = [['Instagram', settings.instagram], ['Facebook', settings.facebook], ['TikTok', settings.tiktok]].filter(l => web(l[1]));
    $('links').innerHTML = links.map(([n, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${n}</a></li>`).join('') +
      (settings.location ? `<li dir="auto" style="padding:10px 0">${esc(settings.location)}</li>` : '');
    document.querySelectorAll('[data-link]').forEach(a => {
      const u = web(settings[a.dataset.link]);
      a.hidden = !u;
      if (u) { a.href = u; external(a); }
    });
  }
  function external(a) { a.target = '_blank'; a.rel = 'noopener'; }

  /* ---------- Product view ---------- */
  const piece = $('piece');
  const pageTitle = document.title;
  let current = '', opener = null;

  const shareUrl = p => location.href.split('#')[0] + '#' + p.id;

  function open(p) {
    current = p.id;
    const many = p.images.length > 1;
    const text = `Hello ZCrafts, I am interested in ${p.name} (${p.id}), ${money(p.price, settings.currency)}.\n${shareUrl(p)}`;
    const ask = waLink(text) || web(settings.instagram);
    piece.innerHTML = `
      <button class="x" data-do="close" aria-label="Close">${icon('close')}</button>
      <div class="shots"><div class="reel" id="reel" tabindex="${many ? 0 : -1}" aria-label="Photos of ${esc(p.name)}">
        ${(p.images.length ? p.images : ['']).map((u, i) => `<div class="frame">${zMark()}${u ? photo(u, 1400, p.name + (many ? `, photo ${i + 1} of ${p.images.length}` : ''), i ? 'loading="lazy"' : '') : ''}</div>`).join('')}
      </div>${many ? `<div class="arrows"><span class="at" id="at">1 / ${p.images.length}</span><button data-go="-1" aria-label="Previous photo">${icon('prev')}</button><button data-go="1" aria-label="Next photo">${icon('next')}</button></div>` : ''}</div>
      <div class="about">
        <p class="cat" dir="auto">${esc(p.category)}</p>
        <h2 id="piece-name" dir="auto">${esc(p.name)}</h2>
        <p class="price">${esc(money(p.price, settings.currency))}</p>
        <p class="state${p.available ? '' : ' no'}">${p.available ? 'Available' : 'Out of stock'}</p>
        ${p.description ? `<p class="desc" dir="auto">${esc(p.description)}</p>` : ''}
        <div class="do">
          ${ask ? `<a class="btn" href="${esc(ask)}" target="_blank" rel="noopener">${settings.whatsapp ? icon('whatsapp') + 'Ask on WhatsApp' : 'Ask on Instagram'}</a>` : ''}
          <button class="btn quiet" data-do="share">${icon('share')}Share</button>
        </div>
        <p class="ref">Product ID ${esc(p.id)}</p>
      </div>`;
    if (!piece.open) piece.showModal();
    piece.scrollTop = 0;
    document.title = `${p.name} | ZCrafts`;
    const reel = $('reel');
    if (many) reel.addEventListener('scroll', () => {
      $('at').textContent = (Math.round(reel.scrollLeft / reel.clientWidth) + 1) + ' / ' + p.images.length;
    }, { passive: true });
  }

  function step(by) {
    const reel = $('reel');
    if (!reel) return;
    const n = reel.children.length, at = Math.round(reel.scrollLeft / reel.clientWidth);
    reel.scrollTo({ left: ((at + by + n) % n) * reel.clientWidth, behavior: reduced ? 'auto' : 'smooth' });
  }

  function route() {
    const id = decodeURIComponent(location.hash.slice(1)).toUpperCase();
    if (/^ZC-/.test(id) && ready) {
      const p = products.find(x => x.id.toUpperCase() === id);
      if (p) return open(p);
      if (!loadedAt) return;               // saved copy only: wait for the fresh list
      clearHash();
      ZC.toast('That product is no longer in the collection.', true);
    }
    if (piece.open) piece.close();
  }
  function clearHash() {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = 'collection'; }
  }
  piece.addEventListener('close', () => {
    current = '';
    document.title = pageTitle;
    if (/^#zc-/i.test(location.hash)) clearHash();
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    piece.innerHTML = '';
  });

  async function share() {
    const p = products.find(x => x.id === current);
    if (!p) return;
    const url = shareUrl(p);
    if (navigator.share) {
      try { return await navigator.share({ title: p.name + ' | ZCrafts', text: `${p.name}, ${money(p.price, settings.currency)}`, url }); }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); ZC.toast('Link copied'); }
    catch (e) { ZC.toast('Copy the link from the address bar to share it.', true); }
  }

  /* ---------- Search engines ---------- */
  function describe() {
    let tag = $('ld');
    if (!tag) { tag = document.createElement('script'); tag.type = 'application/ld+json'; tag.id = 'ld'; document.head.append(tag); }
    const base = location.href.split('#')[0];
    tag.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Store', name: 'ZCrafts', url: base,
      sameAs: [settings.instagram, settings.facebook, settings.tiktok].filter(web),
      hasOfferCatalog: {
        '@type': 'OfferCatalog', name: 'ZCrafts collection',
        itemListElement: products.slice(0, 100).map(p => ({
          '@type': 'Offer', price: p.price, priceCurrency: settings.currency,
          availability: 'https://schema.org/' + (p.available ? 'InStock' : 'OutOfStock'),
          itemOffered: { '@type': 'Product', name: p.name, sku: p.id, category: p.category, description: p.description, image: p.images }
        }))
      }
    });
  }

  /* ---------- Events ---------- */
  // The second photo is fetched only when a mouse reaches the card, so phones never download it.
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const c = e.target.closest('.card'), later = c && c.querySelector('img[data-later]');
    if (later) { later.loading = 'eager'; later.src = later.dataset.later; later.removeAttribute('data-later'); }
  });

  let typing;
  $('q').addEventListener('input', e => {
    clearTimeout(typing);
    typing = setTimeout(() => { view.q = e.target.value; shown = PAGE; paintGrid(); }, 140);
  });
  $('sort').addEventListener('change', e => { view.sort = e.target.value; shown = PAGE; paintGrid(); });
  $('chips').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    view.cat = b.dataset.cat; shown = PAGE;
    $('chips').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    paintGrid();
  });
  $('more').addEventListener('click', () => {
    const from = shown;
    shown += PAGE;
    paintGrid();
    const next = $('grid').children[from];
    if (next) next.focus({ preventScroll: true });
  });
  $('again').addEventListener('click', load);

  document.addEventListener('click', e => {
    const link = e.target.closest('a.card');
    if (link) opener = link;
    const go = e.target.closest('[data-go]');
    if (go) step(Number(go.dataset.go));
    const act = e.target.closest('[data-do]');
    if (act) ({
      retry: load,
      close: () => piece.close(),
      share,
      clear: () => { view.q = view.cat = ''; $('q').value = ''; paintChips(); paintGrid(); }
    })[act.dataset.do]();
    if (e.target === piece) piece.close();   // the backdrop
  });
  piece.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });
  addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - loadedAt > 60000) load();
  });

  // Menu
  const burger = $('burger'), nav = $('nav');
  const menu = on => { nav.classList.toggle('open', on); burger.setAttribute('aria-expanded', on); document.documentElement.style.overflow = on ? 'hidden' : ''; $('top').classList.toggle('solid', on || scrollY > 40); };
  burger.addEventListener('click', () => menu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) menu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { menu(false); burger.focus(); } });
  addEventListener('scroll', () => { if (!nav.classList.contains('open')) $('top').classList.toggle('solid', scrollY > 40); }, { passive: true });

  /* ---------- The lamp: relights the grain of the real logo photo ---------- */
  function lamp() {
    const disc = $('disc'), canvas = $('lamp'), img = disc.querySelector('img');
    const gl = canvas.getContext('webgl', { premultipliedAlpha: false, antialias: false });
    if (!gl) return;
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `precision highp float;
      varying vec2 v;uniform sampler2D t;uniform vec2 l;uniform float on;
      float g(vec2 q){return dot(texture2D(t,q).rgb,vec3(.4,.4,.2));}
      void main(){
        vec4 c=texture2D(t,v);float e=1.6/766.;
        vec2 d=vec2(g(v+vec2(e,0.))-g(v-vec2(e,0.)),g(v+vec2(0.,e))-g(v-vec2(0.,e)));
        vec3 n=normalize(vec3(-d*3.2,.42));
        vec3 L=normalize(vec3(l-v,.36));
        float dist=length(l-v);
        float pool=exp(-dist*dist*2.1);
        float dif=max(dot(n,L),0.);
        float spec=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),22.);
        vec3 lit=c.rgb*(.62+1.5*dif*pool*on)+vec3(1.,.86,.68)*spec*pool*on*(.05+.34*g(v));
        gl_FragColor=vec4(lit,c.a);
      }`));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(prog, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(a => gl.texParameteri(gl.TEXTURE_2D, a[0], a[1]));
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } catch (e) { return; }
    const uL = gl.getUniformLocation(prog, 'l'), uOn = gl.getUniformLocation(prog, 'on');

    const at = { x: -.15, y: .1, on: 0 }, to = { x: .38, y: .3, on: 1 };
    let running = false, seen = true;
    const fit = () => {
      const s = Math.min(1100, Math.round(disc.clientWidth * Math.min(devicePixelRatio || 1, 2)));
      if (canvas.width !== s) { canvas.width = canvas.height = s; gl.viewport(0, 0, s, s); }
    };
    function draw() {
      const k = .055;
      let moving = 0;
      for (const key in at) { const d = to[key] - at[key]; at[key] += d * k; moving += Math.abs(d); }
      fit();
      gl.uniform2f(uL, at.x, at.y);
      gl.uniform1f(uOn, at.on);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // The loop stops as soon as the light settles, so an idle page costs nothing.
      if (moving > .002 && seen) requestAnimationFrame(draw); else running = false;
    }
    const wake = () => { if (!running && seen) { running = true; requestAnimationFrame(draw); } };
    if (reduced) { Object.assign(at, to); draw(); }
    else {
      draw();
      addEventListener('pointermove', e => {
        if (e.pointerType === 'touch' || !seen) return;
        const r = disc.getBoundingClientRect();
        to.x = Math.max(-.25, Math.min(1.25, (e.clientX - r.left) / r.width));
        to.y = Math.max(-.25, Math.min(1.25, (e.clientY - r.top) / r.height));
        wake();
      }, { passive: true });
      // On phones the lamp travels across the leather as you scroll.
      if (matchMedia('(hover:none)').matches) addEventListener('scroll', () => {
        const t = Math.min(1, scrollY / (innerHeight * .7));
        to.x = .38 + t * .55; to.y = .3 + t * .45; wake();
      }, { passive: true });
      new IntersectionObserver(es => { seen = es[0].isIntersecting; wake(); }).observe(disc);
      addEventListener('resize', wake);
      wake();
    }
    disc.classList.add('lit');
    canvas.addEventListener('webglcontextlost', () => disc.classList.remove('lit'));
  }

  /* ---------- Start ---------- */
  $('find-icon').innerHTML = icon('search');
  $('year').textContent = new Date().getFullYear();
  $('preview').hidden = !ZC.DEMO;
  load();
  const mark = $('disc').querySelector('img');
  if (mark.complete && mark.naturalWidth) lamp(); else mark.addEventListener('load', lamp, { once: true });
})();
