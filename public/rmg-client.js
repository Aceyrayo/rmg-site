/* RMG client helper: one place for the API URL, server wake-up, timeouts and readable errors. */
(() => {
  const apiBase = (document.documentElement.dataset.rmgApiBase || 'https://rmg-api-e46k.onrender.com').trim().replace(/\/+$/, '');
  window.RMG = {
    API: apiBase,
    safeNext(value) {
      if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
      try {
        const target = new URL(value, window.location.origin);
        const path = target.pathname.replace(/\/+$/, '').toLowerCase() || '/';
        if (target.origin !== window.location.origin || path === '/login' || path === '/signup') return null;
        return target.pathname + target.search + target.hash;
      } catch {
        return null;
      }
    },
    wake() { fetch(this.API + '/').catch(() => {}); },   // Render's free tier sleeps; poke it as soon as a page loads
    async call(path, opts = {}, onSlow) {
      const ctrl = new AbortController();
      const slow = setTimeout(() => onSlow && onSlow(), 5000);
      const stop = setTimeout(() => ctrl.abort(), 75000);
      try {
        const res = await fetch(this.API + path, { ...opts, credentials: 'omit', signal: ctrl.signal });
        let data = {}; try { data = await res.json(); } catch (e) {}
        let msg = data.detail;
        if (Array.isArray(msg)) msg = msg.map(d => (d.msg || '').replace(/^Value error, /, '')).join('. ');
        return { ok: res.ok, status: res.status, data, message: msg || (res.ok ? '' : 'Something went wrong (' + res.status + ').') };
      } catch (e) {
        return { ok: false, status: 0, data: {}, message: e.name === 'AbortError' ? 'The server took too long to respond. Please try again.' : 'Cannot reach the server. Check your connection and try again.' };
      } finally { clearTimeout(slow); clearTimeout(stop); }
    }
  };
  window.RMG.wake();
})();
