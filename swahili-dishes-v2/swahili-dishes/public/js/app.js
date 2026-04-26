/**
 * Swahili Dishes — Shared Frontend Utilities
 * Loaded by all pages. Provides: theme management, auth state, API client,
 * toast notifications, XSS escaping, and cart helpers.
 */
'use strict';

/* ─────────────────────────────────────────
   XSS-SAFE HTML ESCAPE
───────────────────────────────────────── */
window.escH = function escH(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

/* ─────────────────────────────────────────
   AUTH STATE
───────────────────────────────────────── */
window.SD = window.SD || {};

SD.auth = {
  get user()  { return JSON.parse(localStorage.getItem('sd_user')  || 'null'); },
  get token() { return localStorage.getItem('sd_token') || null; },

  save(user, token) {
    localStorage.setItem('sd_user', JSON.stringify(user));
    if (token) localStorage.setItem('sd_token', token);
  },

  clear() {
    localStorage.removeItem('sd_user');
    localStorage.removeItem('sd_token');
  },

  isLoggedIn() { return !!this.user && !!this.token; },

  hasRole(...roles) {
    return roles.includes(this.user?.role);
  },
};

/* ─────────────────────────────────────────
   THEME MANAGEMENT
───────────────────────────────────────── */
SD.theme = {
  THEMES: ['modern-coastal', 'swahili-sands', 'sultans-feast', 'midnight-munch', 'spice-route'],

  current() {
    return localStorage.getItem('sd_theme') || 'modern-coastal';
  },

  apply(theme) {
    if (!this.THEMES.includes(theme)) return;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sd_theme', theme);
    document.dispatchEvent(new CustomEvent('sd:themechange', { detail: { theme } }));
  },

  init() {
    this.apply(this.current());
  },
};

/* ─────────────────────────────────────────
   API CLIENT
───────────────────────────────────────── */
SD.api = {
  BASE: '/api/v1',

  headers() {
    const h = { 'Content-Type': 'application/json' };
    const token = SD.auth.token;
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  },

  async request(method, path, body) {
    const opts = {
      method,
      headers: this.headers(),
      credentials: 'include',
    };
    if (body && method !== 'GET') {
      opts.body = JSON.stringify(body);
    }

    const res  = await fetch(this.BASE + path, opts);
    const data = await res.json();

    // Auto-handle 401 → redirect to login
    if (res.status === 401) {
      SD.auth.clear();
      if (!window.location.pathname.includes('index') && window.location.pathname !== '/') {
        window.location.href = '/?expired=true';
      }
    }

    if (!data.success) {
      const err = new Error(data.message || 'Request failed');
      err.status = res.status;
      err.data   = data;
      throw err;
    }

    return data;
  },

  get(path)          { return this.request('GET', path); },
  post(path, body)   { return this.request('POST', path, body); },
  patch(path, body)  { return this.request('PATCH', path, body); },
  delete(path)       { return this.request('DELETE', path); },
};

/* ─────────────────────────────────────────
   TOAST NOTIFICATIONS
───────────────────────────────────────── */
SD.toast = (() => {
  let el   = null;
  let timer;

  function ensure() {
    if (el) return;
    el = document.createElement('div');
    el.id = 'sd-toast';
    el.style.cssText = [
      'position:fixed', 'bottom:24px', 'left:50%',
      'transform:translateX(-50%) translateY(80px)',
      'background:var(--color-text-primary)', 'color:var(--color-bg)',
      'padding:13px 22px', 'border-radius:14px', 'font-size:14px',
      'font-weight:500', 'box-shadow:0 8px 32px rgba(0,0,0,.2)',
      'z-index:99999', 'transition:transform 380ms cubic-bezier(0.34,1.56,0.64,1)',
      'white-space:nowrap', 'pointer-events:none', 'font-family:var(--font-body)',
    ].join(';');
    document.body.appendChild(el);
  }

  return {
    show(msg, duration = 2800) {
      ensure();
      el.textContent = msg;
      el.style.transform = 'translateX(-50%) translateY(0)';
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (el) el.style.transform = 'translateX(-50%) translateY(80px)';
      }, duration);
    },
  };
})();

/* ─────────────────────────────────────────
   CART HELPERS
───────────────────────────────────────── */
SD.cart = {
  get items() { return JSON.parse(localStorage.getItem('sd_cart') || '[]'); },
  save(items) { localStorage.setItem('sd_cart', JSON.stringify(items)); },

  add(id, name, price, emoji) {
    const items = this.items;
    const ex = items.find(i => i.id === id);
    if (ex) { ex.qty++; } else { items.push({ id, name, price, emoji, qty: 1 }); }
    this.save(items);
    document.dispatchEvent(new CustomEvent('sd:cartupdate', { detail: { items } }));
    SD.toast.show(`✓ ${name} added to cart!`);
  },

  remove(id) {
    const items = this.items.filter(i => i.id !== id);
    this.save(items);
    document.dispatchEvent(new CustomEvent('sd:cartupdate', { detail: { items } }));
  },

  updateQty(id, qty) {
    const items = this.items;
    const item = items.find(i => i.id === id);
    if (!item) return;
    item.qty = Math.max(0, qty);
    this.save(items.filter(i => i.qty > 0));
    document.dispatchEvent(new CustomEvent('sd:cartupdate', { detail: { items: this.items } }));
  },

  clear() { this.save([]); document.dispatchEvent(new CustomEvent('sd:cartupdate', { detail: { items: [] } })); },

  count()    { return this.items.reduce((s, i) => s + i.qty, 0); },
  subtotal() { return this.items.reduce((s, i) => s + i.price * i.qty, 0); },
  delivery() { return this.subtotal() >= 1500 ? 0 : 150; },
  total()    { return this.subtotal() + this.delivery(); },
};

/* ─────────────────────────────────────────
   FORMAT HELPERS
───────────────────────────────────────── */
SD.fmt = {
  currency: (n, currency = 'KES') => `${currency} ${Math.round(n).toLocaleString('en-KE')}`,
  date:     (d) => new Date(d).toLocaleDateString('en-KE', { dateStyle: 'medium' }),
  datetime: (d) => new Date(d).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }),
  ago: (d) => {
    const secs = Math.floor((Date.now() - new Date(d)) / 1000);
    if (secs < 60)   return 'just now';
    if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
    if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
    return SD.fmt.date(d);
  },
};

/* ─────────────────────────────────────────
   INIT — runs on every page
───────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  SD.theme.init();
});
