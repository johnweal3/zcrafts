/* Preview mode only. Loaded when config.js has no API address; the live site never uses it.
   Changes made in the dashboard preview stay in this browser. */
(function () {
  'use strict';
  const KEY = 'zcrafts-preview-v1';
  const S = n => 'assets/samples/' + n + '.jpg';
  const P = (n, name, price, category, images, description, available, featured) => ({
    id: 'ZC-000' + n, name, price, category, images: images.map(S), description, available, featured,
    createdAt: new Date(Date.UTC(2026, 10, n)).toISOString()
  });
  const start = () => ({
    products: [
      P(1, 'Classic Bifold', 950, 'Wallets', ['bifold', 'bifold-open'], 'A two-fold wallet in caramel leather with contrast stitching.\n\nSix card pockets and a full-length note section.', true, true),
      P(2, 'Angle Card Holder', 520, 'Card holders', ['card-holder', 'card-holder-detail'], 'Slim, black, and cut on the slant so each card is easy to reach.\n\nThree front slots and a centre pocket.', true, true),
      P(3, 'Long Snap Wallet', 1350, 'Wallets', ['long-wallet', 'long-wallet-detail'], 'A tall wallet in oxblood with a snap strap. Fits a phone, notes laid flat, and cards.', true, true),
      P(4, 'Passport Cover', 680, 'Travel', ['passport-cover', 'passport-cover-detail'], 'Keeps a passport flat and a boarding pass within reach.', true, true),
      P(5, 'Key Loop', 240, 'Accessories', ['key-fob', 'key-fob-detail'], 'A stitched strap with a brass-tone ring. Easy to find at the bottom of a bag.', false, false),
      P(6, 'Everyday Belt', 890, 'Belts', ['belt', 'belt-detail'], 'Black, 35 mm wide, with a square brass-tone buckle.', true, true)
    ],
    settings: {
      currency: 'EGP', whatsapp: '', phone: '', email: '',
      instagram: 'https://www.instagram.com/zcrafts_4436', facebook: '', tiktok: '', location: '',
      tagline: 'Crafted with character. Designed to last.',
      intro: 'Wallets and leather accessories, made for the things you carry every day.',
      story: 'A wallet is handled more than almost anything else you own. So we care about the parts your hands notice first: the fold, the edge, the line of stitching.\n\nZCrafts makes pieces with a clear shape and nothing extra on them. We want them to look right on the first day, and better once they have picked up some character of their own.'
    },
    last: 6
  });
  let data = ZC.store.get(KEY) || start();
  const save = () => ZC.store.set(KEY, data);
  const copy = v => JSON.parse(JSON.stringify(v));
  const find = id => {
    const i = data.products.findIndex(p => p.id === id);
    if (i < 0) throw Object.assign(new Error('That product no longer exists. Refresh the list.'), { code: 'NOT_FOUND' });
    return i;
  };
  const act = {
    list: () => ({ products: data.products, settings: data.settings }),
    login: () => ({ token: 'preview', expires: Date.now() + 8 * 36e5 }),
    session: () => ({ valid: true }),
    logout: () => ({ signedOut: true }),
    create: r => {
      const p = Object.assign({}, r.product, { id: 'ZC-' + String(++data.last).padStart(4, '0'), createdAt: new Date().toISOString() });
      data.products.push(p); save(); return { product: p };
    },
    update: r => { const i = find(r.id); Object.assign(data.products[i], r.product); save(); return { product: data.products[i] }; },
    delete: r => { data.products.splice(find(r.id), 1); save(); return { id: r.id }; },
    uploadImage: r => ({ url: 'data:' + r.type + ';base64,' + r.data }),
    discardImage: () => ({ discarded: true }),
    saveSettings: r => { Object.assign(data.settings, r.settings); save(); return { settings: data.settings }; }
  };
  window.ZDemo = async (action, payload) => {
    await new Promise(r => setTimeout(r, 350));
    return copy(act[action](payload));
  };
})();
