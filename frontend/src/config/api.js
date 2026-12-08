/**
 * Smart Tracking API Configuration & Fetch Client
 * Dynamically resolves backend URL across Web, Dev, and Packaged Electron Desktop modes.
 * Supports Multi-PC Shared Central Server architecture.
 */

function isLocalhostUrl(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return true;
  try {
    const parsed = new URL(urlStr.startsWith('http') ? urlStr : `http://${urlStr}`);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return urlStr.includes('127.0.0.1') || urlStr.includes('localhost');
  }
}

export function getApiBase() {
  if (typeof window !== 'undefined') {
    // 1. Runtime Global Window Variable (updated dynamically by Electron backend-status IPC or runtime server switch)
    if (window.__SMARTTRACKING_API_BASE__) {
      return window.__SMARTTRACKING_API_BASE__;
    }
    if (window.__SMARTSPOOLING_API_BASE__) {
      return window.__SMARTSPOOLING_API_BASE__;
    }
    if (window.__DIATRACK_API_BASE__) {
      return window.__DIATRACK_API_BASE__;
    }

    // 2. User/Admin Configured Remote Central Server URL (never let stale localhost cache shadow Electron dynamic ports)
    try {
      const customUrl = localStorage.getItem('smart_tracking_server_url') || localStorage.getItem('smartspooling_server_url') || localStorage.getItem('diatrack_server_url');
      if (customUrl && customUrl.trim()) {
        const clean = customUrl.trim().replace(/\/+$/, '');
        const resolved = clean.endsWith('/api') ? clean : `${clean}/api`;
        if (!window.electronAPI?.isDesktop || !isLocalhostUrl(resolved)) {
          return resolved;
        }
      }
    } catch {}

    // 3. Electron Synchronous / Preload API Base
    if (window.electronAPI?.apiBase) {
      return window.electronAPI.apiBase;
    }

    // 4. Vite Environment Variable
    if (import.meta?.env?.VITE_API_URL) {
      const cleanEnv = import.meta.env.VITE_API_URL.trim().replace(/\/+$/, '');
      return cleanEnv.endsWith('/api') ? cleanEnv : `${cleanEnv}/api`;
    }

    // 5. URL Query Parameter (?port=... or ?apiBase=... or ?server=...)
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const serverParam = urlParams.get('server');
      if (serverParam) {
        const clean = serverParam.trim().replace(/\/+$/, '');
        const full = clean.endsWith('/api') ? clean : `${clean}/api`;
        if (!isLocalhostUrl(full)) {
          try {
            localStorage.setItem('smart_tracking_server_url', full);
            localStorage.setItem('smartspooling_server_url', full);
            localStorage.setItem('diatrack_server_url', full);
          } catch {}
        }
        return full;
      }
      const portParam = urlParams.get('port');
      if (portParam) {
        try {
          localStorage.setItem('smart_tracking_cached_port', portParam);
          localStorage.setItem('smartspooling_cached_port', portParam);
          localStorage.setItem('diatrack_cached_port', portParam);
        } catch {}
        return `http://127.0.0.1:${portParam}/api`;
      }
      const apiParam = urlParams.get('apiBase');
      if (apiParam) {
        return apiParam;
      }
    } catch {
      // ignore
    }

    // 6. File protocol in Electron: Never use relative '/api' which fails with file:///api/
    if (window.location?.protocol === 'file:') {
      let cachedPort = '8001';
      try {
        cachedPort = localStorage.getItem('smart_tracking_cached_port') || localStorage.getItem('smartspooling_cached_port') || localStorage.getItem('diatrack_cached_port') || '8001';
      } catch {}
      return `http://127.0.0.1:${cachedPort}/api`;
    }
  }
  return '/api';
}

/**
 * Synchronize runtime API base URL across dynamic Electron port resolution or server changes.
 */
export function syncRuntimeApiBase(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || typeof window === 'undefined') return null;
  let clean = rawUrl.trim().replace(/\/+$/, '');
  if (!clean) return null;
  const full = clean.endsWith('/api') ? clean : `${clean}/api`;
  window.__SMARTTRACKING_API_BASE__ = full;
  window.__SMARTSPOOLING_API_BASE__ = full;
  window.__DIATRACK_API_BASE__ = full;
  try {
    if (isLocalhostUrl(full)) {
      localStorage.removeItem('smart_tracking_server_url');
      localStorage.removeItem('smartspooling_server_url');
      localStorage.removeItem('diatrack_server_url');
    }
    const parsed = new URL(full);
    if ((parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') && parsed.port) {
      localStorage.setItem('smart_tracking_cached_port', parsed.port);
      localStorage.setItem('smartspooling_cached_port', parsed.port);
      localStorage.setItem('diatrack_cached_port', parsed.port);
    }
  } catch {}
  return full;
}

/**
 * Universal API Fetch with full timing, optional timeoutMs, and diagnostics logging
 */
export async function apiFetch(endpoint, options = {}) {
  const base = getApiBase();
  // Strip duplicate '/api' if endpoint already begins with '/api' and base ends with '/api'
  let cleanEndpoint = endpoint;
  if (base.endsWith('/api') && cleanEndpoint.startsWith('/api/')) {
    cleanEndpoint = cleanEndpoint.slice(4);
  }
  const url = cleanEndpoint.startsWith('http')
    ? cleanEndpoint
    : `${base}${cleanEndpoint.startsWith('/') ? '' : '/'}${cleanEndpoint}`;

  const startTime = performance.now();
  const { timeoutMs, silent = false, ...fetchOptions } = options || {};
  const method = fetchOptions.method || 'GET';

  let timeoutController = null;
  let timeoutId = null;
  if (timeoutMs && Number(timeoutMs) > 0 && !fetchOptions.signal) {
    timeoutController = new AbortController();
    fetchOptions.signal = timeoutController.signal;
    timeoutId = setTimeout(() => {
      try { timeoutController.abort(); } catch {}
    }, Number(timeoutMs));
  }

  try {
    const response = await fetch(url, fetchOptions);
    const elapsed = Math.round(performance.now() - startTime);
    if (!silent || response.ok) {
      console.log(`[API ${method}] ${url} | Status: ${response.status} | Duration: ${elapsed}ms`);
    }
    return response;
  } catch (err) {
    const elapsed = Math.round(performance.now() - startTime);
    if (!silent) {
      if (err.name === 'AbortError' || err.message?.toLowerCase().includes('aborted')) {
        console.log(`[API ${method} TIMEOUT/ABORTED] ${url} | Duration: ${elapsed}ms`);
      } else {
        console.error(`[API ERROR] ${method} ${url} | Duration: ${elapsed}ms | Message: ${err.message}`);
      }
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

/**
 * Diagnostic health check for central server connectivity
 */
export async function checkServerHealth(timeoutMs = 3000) {
  try {
    const base = getApiBase();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(`${base}/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    return res.ok;
  } catch (e) {
    return false;
  }
}

/**
 * Update Central Server URL across localStorage and Electron IPC
 */
export async function setCentralServerUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let clean = rawUrl.trim().replace(/\/+$/, '');
  if (!clean) return false;
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
    clean = `http://${clean}`;
  }
  try {
    const parsed = new URL(clean);
    if (!parsed.hostname) return false;
  } catch {
    return false;
  }
  const apiBase = clean.endsWith('/api') ? clean : `${clean}/api`;
  syncRuntimeApiBase(apiBase);

  try {
    if (isLocalhostUrl(apiBase)) {
      localStorage.removeItem('smart_tracking_server_url');
      localStorage.removeItem('smartspooling_server_url');
      localStorage.removeItem('diatrack_server_url');
    } else {
      localStorage.setItem('smart_tracking_server_url', apiBase);
      localStorage.setItem('smartspooling_server_url', apiBase);
      localStorage.setItem('diatrack_server_url', apiBase);
    }
  } catch {}

  if (typeof window !== 'undefined' && window.electronAPI?.setServerConfig) {
    try {
      const res = await window.electronAPI.setServerConfig(clean);
      if (res?.apiBase) {
        syncRuntimeApiBase(res.apiBase);
      }
    } catch (e) {
      console.warn('Failed to call electronAPI.setServerConfig:', e);
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('smart_tracking:server-changed', { detail: { url: getApiBase() } }));
    window.dispatchEvent(new CustomEvent('smartspooling:server-changed', { detail: { url: getApiBase() } }));
    window.dispatchEvent(new CustomEvent('diatrack:server-changed', { detail: { url: getApiBase() } }));
  }
  return true;
}

/**
 * Test connectivity to any candidate server URL
 */
export async function testServerUrl(candidateUrl, timeoutMs = 3000) {
  try {
    let clean = (candidateUrl || '').trim().replace(/\/+$/, '');
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = `http://${clean}`;
    }
    const testEndpoint = clean.endsWith('/api') ? `${clean}/health` : `${clean}/api/health`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(testEndpoint, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, status: res.status };
    const json = await res.json().catch(() => ({}));
    return {
      ok: true,
      status: res.status,
      version: json.version || '4.3.0',
      app: json.app || 'Smart Tracking'
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
