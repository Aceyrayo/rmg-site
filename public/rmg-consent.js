(() => {
  const KEY = 'rmg_cookie_consent_v1';
  const POLICY_VERSION = 2;
  const categories = ['preferences', 'analytics', 'marketing'];
  const essentialKeys = new Set([
    KEY,
    'rmg_token',
    'rmg_role',
    'rmg_name',
    'rmg_email',
    'rmg_gamer_tag',
    'rmg_next',
    'rmg_plan',
    'verify_email',
    'rmg_gaming_next',
    'bank_vault_token',
    'bank_lock_reason',
    'defense_gate_passed',
    'biz_from_outside',
    'klyntar_access_token',
    'klyntar_session',
  ]);
  const preferenceKeys = new Set([
    'rmg_theme',
    'rmg_sidebar_collapsed',
    'klyntar-sidebar-collapsed',
    'rmg_portal_prefs',
    'rmg_portal_prefs_v1',
    'rmg_avatar_url',
    'biz_ws',
    'biz_ws_id',
    'rmg_env_mode',
    'bank_hide',
    'bk_statement_views',
    'rmg_watch',
    'rmg_rg_sfx',
    'rmg_rg_compact',
  ]);
  const storageCategory = (key) => {
    if (essentialKeys.has(key)) return null;
    if (/^(?:_ga|_gid|_gat|_gcl_|_fbp|_fbc|amplitude|mp_|ajs_|mixpanel|ph_|rmg_analytics)/i.test(key)) return 'analytics';
    if (/^(?:rmg_marketing|_mkto|hubspotutk|_hssc|_hssrc|__hstc)/i.test(key)) return 'marketing';
    if (preferenceKeys.has(key) || key.startsWith('biz_prefs_')) return 'preferences';
    return 'preferences';
  };
  const readConsent = () => {
    try {
      const record = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (
        !record ||
        record.version !== POLICY_VERSION ||
        typeof record.updatedAt !== 'string' ||
        !Number.isFinite(Date.parse(record.updatedAt)) ||
        !record.categories ||
        categories.some((category) => typeof record.categories[category] !== 'boolean')
      ) return null;
      return {
        version: POLICY_VERSION,
        updatedAt: record.updatedAt,
        categories: { essential: true, ...record.categories },
      };
    } catch {
      return null;
    }
  };
  const getConsent = () => readConsent();
  const hasConsent = (category) => {
    if (category === 'essential') return true;
    const record = getConsent();
    return Boolean(record && categories.includes(category) && record.categories[category]);
  };
  const onConsentChange = (callback) => {
    const listener = (event) => callback(event.detail || null);
    window.addEventListener('rmg:consent', listener);
    return () => window.removeEventListener('rmg:consent', listener);
  };
  const setConsent = (choices = {}) => {
    const record = {
      version: POLICY_VERSION,
      updatedAt: new Date().toISOString(),
      categories: {
        essential: true,
        preferences: choices.preferences === true,
        analytics: choices.analytics === true,
        marketing: choices.marketing === true,
      },
    };
    localStorage.setItem(KEY, JSON.stringify(record));
    window.dispatchEvent(new CustomEvent('rmg:consent', { detail: record }));
    return record;
  };
  const setStorage = (category, key, value, storage = 'local') => {
    if (!hasConsent(category)) {
      window.dispatchEvent(new CustomEvent('rmg:storage-blocked', { detail: { category, key } }));
      return false;
    }
    authorizedStorageCategory = category;
    try {
      (storage === 'session' ? sessionStorage : localStorage).setItem(key, value);
    } finally {
      authorizedStorageCategory = null;
    }
    return true;
  };
  const loadScript = (src, category, attributes = {}) => {
    if (!hasConsent(category)) return null;
    const script = document.createElement('script');
    script.src = src;
    script.dataset.consentCategory = category;
    Object.entries(attributes).forEach(([name, value]) => script.setAttribute(name, value));
    document.head.appendChild(script);
    return script;
  };
  const setCookie = (category, name, value, options = {}) => {
    if (!hasConsent(category)) {
      window.dispatchEvent(new CustomEvent('rmg:storage-blocked', { detail: { category, key: name } }));
      return false;
    }
    const attributes = Object.entries(options)
      .filter(([, option]) => option !== false && option != null)
      .map(([key, option]) => option === true ? key : `${key}=${option}`);
    authorizedCookieCategory = category;
    try {
      document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}${attributes.length ? `; ${attributes.join('; ')}` : ''}`;
    } finally {
      authorizedCookieCategory = null;
    }
    return true;
  };

  const originalGetItem = Storage.prototype.getItem;
  const originalSetItem = Storage.prototype.setItem;
  const originalRemoveItem = Storage.prototype.removeItem;
  const originalClear = Storage.prototype.clear;
  let authorizedStorageCategory = null;
  let authorizedCookieCategory = null;
  Storage.prototype.getItem = function (key) {
    const category = storageCategory(String(key));
    if (category && !hasConsent(category)) return null;
    return originalGetItem.call(this, key);
  };
  Storage.prototype.setItem = function (key, value) {
    const category = authorizedStorageCategory || storageCategory(String(key));
    if (category && !hasConsent(category)) {
      window.dispatchEvent(new CustomEvent('rmg:storage-blocked', { detail: { category, key: String(key) } }));
      return;
    }
    return originalSetItem.call(this, key, value);
  };
  Storage.prototype.clear = function () {
    const storedConsent = this === localStorage ? originalGetItem.call(this, KEY) : null;
    originalClear.call(this);
    if (storedConsent) originalSetItem.call(this, KEY, storedConsent);
  };
  const cookieDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  if (cookieDescriptor?.configurable && cookieDescriptor.get && cookieDescriptor.set) {
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get() {
        return cookieDescriptor.get.call(document);
      },
      set(value) {
        const name = decodeURIComponent(String(value).split(';', 1)[0].split('=', 1)[0].trim());
        const category = authorizedCookieCategory || storageCategory(name);
        if (category && !hasConsent(category)) {
          window.dispatchEvent(new CustomEvent('rmg:storage-blocked', { detail: { category, key: name } }));
          return;
        }
        cookieDescriptor.set.call(document, value);
      },
    });
  }

  window.RMGConsent = { getConsent, hasConsent, onConsentChange, setConsent, setStorage, loadScript, setCookie };
  onConsentChange((record) => {
    categories.forEach((category) => {
      if (record?.categories?.[category]) return;
      for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
        const key = window.localStorage.key(index);
        if (key && storageCategory(key) === category) originalRemoveItem.call(window.localStorage, key);
      }
      document.querySelectorAll(`script[data-consent-category="${category}"]`).forEach((script) => script.remove());
    });
  });
})();
