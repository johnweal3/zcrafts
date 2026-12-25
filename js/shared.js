/* Shared by the website and the dashboard. */
(function () {
  'use strict';
  const API = String(window.ZCRAFTS_API || '').trim();
  const DEMO = !API;

  /* ---------- Talking to Apps Script ---------- */
  function ApiError(code, message) {
    const e = new Error(message);
    e.code = code;
    return e;
  }

  async function read(url, options, seconds) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), seconds * 1000);
    let body;
    try {
      const res = await fetch(url, Object.assign({ signal: stop.signal, redirect: 'follow' }, options));
      body = await res.json();
    } catch (err) {
      throw ApiError('NETWORK', navigator.onLine === false
        ? 'You are offline. Check your connection and try again.'
        : 'The server did not answer. Try again in a moment.');
    } finally {
      clearTimeout(timer);
    }
    if (!body.ok) throw ApiError(body.code || 'SERVER', body.error || 'Something went wrong.');
    return body.data;
  }

  let demoReady;
  function demo(action, payload) {
    demoReady = demoReady || new Promise((done, fail) => {
      const s = document.createElement('script');
      s.src = 'js/demo.js';
      s.onload = done;
      s.onerror = () => fail(ApiError('NETWORK', 'The sample products could not be loaded.'));
      document.head.append(s);
    });
    return demoReady.then(() => window.ZDemo(action, payload || {}));
  }

  /** Public, read only. */
  async function catalog() {
    if (DEMO) return demo('list');
    try {
      return await read(API + '?action=catalog', {}, 25);
    } catch (err) {
      if (err.code !== 'NETWORK') throw err;
      await new Promise(r => setTimeout(r, 1200));
      return read(API + '?action=catalog', {}, 25);
    }
  }

  /** Admin actions. A plain-text body avoids a CORS preflight, which Apps Script cannot answer. */
  function post(action, payload, seconds) {
    if (DEMO) return demo(action, payload);
    return read(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({}, payload, { action }))
    }, seconds || 45);
  }

  /* ---------- Markup helpers ---------- */
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const Z_CUTS = ['265,202 505,187 518,223 251,247', '248,254 518,230 457,287 228,300',
    '522,233 541,280 467,287', '348,395 187,489 189,546',
    '537,286 389,366 349,398 201,552 618,515 591,471 307,485', '192,564 624,525 644,556 196,608'];
  const zMark = cls => `<svg class="z ${cls || ''}" viewBox="180 180 472 436" aria-hidden="true">` +
    Z_CUTS.map(p => `<polygon points="${p}"/>`).join('') + '</svg>';

  const ICONS = {
    whatsapp: '<path d="M4 20l1.2-3.9A8 8 0 1 1 8.2 19z"/><path d="M9 8.8c.3 3 2.6 5.4 5.7 6l1.2-1.6-2-1.1-.9.8c-.9-.4-1.6-1.1-2-2l.8-.9-1-2z"/>',
    share: '<path d="M12 15V4M8.5 7L12 3.5 15.5 7"/><path d="M6 11H5v9h14v-9h-1"/>',
    close: '<path d="M5 5l14 14M19 5L5 19"/>',
    prev: '<path d="M14.5 5l-7 7 7 7"/>', next: '<path d="M9.5 5l7 7-7 7"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    star: '<path d="M12 4L14.4 9L19.9 9.7L15.9 13.6L16.9 19L12 16.4L7.1 19L8.1 13.6L4.1 9.7L9.6 9z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    menu: '<path d="M4 8h16M4 16h16"/>'
  };
  const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

  /* ---------- Photos ---------- */
  const driveId = url => (String(url).match(/^https:\/\/lh3\.googleusercontent\.com\/d\/([\w-]+)/) ||
    String(url).match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|(?:open|uc|thumbnail)\?(?:[^#]*&)?id=)([\w-]+)/) || [])[1];
  const sized = (url, width) => {
    const id = driveId(url);
    return id ? `https://lh3.googleusercontent.com/d/${id}=w${width}` : url;
  };
  const photo = (url, width, alt, attrs) =>
    `<img src="${esc(sized(url, width))}" data-w="${width}" alt="${esc(alt)}" referrerpolicy="no-referrer" decoding="async" ${attrs || 'loading="lazy"'}>`;

  // Fade photos in. If Google's first address fails, try its second one, then leave the Z showing.
  document.addEventListener('load', e => {
    if (e.target.matches && e.target.matches('.frame>img')) e.target.classList.add('in');
  }, true);
  document.addEventListener('error', e => {
    const img = e.target;
    if (!img.matches || !img.matches('.frame>img')) return;
    const id = driveId(img.src);
    if (id && !img.dataset.second) {
      img.dataset.second = '1';
      img.src = `https://drive.google.com/thumbnail?id=${id}&sz=w${img.dataset.w || 1000}`;
    } else {
      img.closest('.frame').classList.add('noimg');
      img.remove();
    }
  }, true);

  /* ---------- Small things ---------- */
  const money = (n, currency) => (currency || 'EGP') + '\u00a0' +
    Number(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 });

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* nothing saved */ } }
  };

  let toastTimer;
  function toast(message, bad) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.setAttribute('role', 'status');
    }
    // An open dialog covers everything outside it, so the message has to live inside.
    const open = document.querySelectorAll('dialog[open]');
    (open.length ? open[open.length - 1] : document.body).append(el);
    el.className = 'toast' + (bad ? ' bad' : '');
    el.textContent = message;
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), bad ? 5500 : 2800);
  }

  window.ZC = { DEMO, catalog, post, esc, zMark, icon, photo, sized, money, store, toast };
})();
