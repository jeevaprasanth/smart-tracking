/**
 * Project Deep Linking & Shareable URL utilities for Smart Tracking.
 * Supports both custom protocol (`smarttracking://project/{projectId}`)
 * and HTTP(S) web routes (`/project/{projectId}` or `?project={projectId}`).
 */

export function parseDeepLinkString(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const cleaned = rawInput.trim().replace(/^["']|["']$/g, '');
  if (!cleaned) return null;

  try {
    const lower = cleaned.toLowerCase();
    if (lower.startsWith('smarttracking://')) {
      const parsed = new URL(cleaned);
      const host = decodeURIComponent(parsed.hostname || '').trim();
      const segments = parsed.pathname
        .split('/')
        .map((s) => decodeURIComponent(s).trim())
        .filter(Boolean);

      let projectRef = '';
      if (host.toLowerCase() === 'project' || host.toLowerCase() === 'projects') {
        projectRef = segments[0] || parsed.searchParams.get('project') || parsed.searchParams.get('id') || '';
      } else if (segments[0] && (segments[0].toLowerCase() === 'project' || segments[0].toLowerCase() === 'projects') && segments[1]) {
        projectRef = segments[1];
      } else if (host && host.toLowerCase() !== 'open') {
        projectRef = host;
      } else if (segments[0]) {
        projectRef = segments[0];
      } else {
        projectRef = parsed.searchParams.get('project') || parsed.searchParams.get('id') || '';
      }

      projectRef = projectRef.trim();
      if (!projectRef) return null;
      return {
        raw: cleaned,
        projectRef,
        tab: parsed.searchParams.get('tab') || null
      };
    }

    if (lower.startsWith('http://') || lower.startsWith('https://')) {
      const parsed = new URL(cleaned);
      return extractProjectRefFromLocation(parsed);
    }

    // Relative path or query e.g. "/project/8"
    if (cleaned.startsWith('/')) {
      const parsed = new URL(cleaned, 'http://localhost');
      return extractProjectRefFromLocation(parsed);
    }
  } catch {
    return null;
  }
  return null;
}

export function extractProjectRefFromLocation(loc = typeof window !== 'undefined' ? window.location : null) {
  if (!loc) return null;
  try {
    const pathname = String(loc.pathname || '');
    const search = String(loc.search || '');
    const hash = String(loc.hash || '');

    const params = new URLSearchParams(search);
    const tabParam = params.get('tab') || null;
    const queryRef = params.get('project') || params.get('projectId') || params.get('project_id');
    if (queryRef && queryRef.trim()) {
      return {
        raw: pathname + search,
        projectRef: decodeURIComponent(queryRef.trim()),
        tab: tabParam
      };
    }

    const segments = pathname
      .split('/')
      .map((s) => {
        try {
          return decodeURIComponent(s).trim();
        } catch {
          return s.trim();
        }
      })
      .filter(Boolean);
    const projIdx = segments.findIndex((s) => s.toLowerCase() === 'project' || s.toLowerCase() === 'projects');
    if (projIdx >= 0 && segments[projIdx + 1]) {
      return {
        raw: pathname + search,
        projectRef: segments[projIdx + 1],
        tab: tabParam
      };
    }

    if (hash) {
      const hashMatch = hash.match(/project[=/]([^&/?#]+)/i);
      if (hashMatch && hashMatch[1]) {
        return {
          raw: hash,
          projectRef: decodeURIComponent(hashMatch[1].trim()),
          tab: tabParam
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function getProjectShareLinks(dashboard) {
  if (!dashboard) return { desktopUrl: '', webUrl: '', primaryUrl: '' };
  const ref = dashboard.id !== undefined && dashboard.id !== null
    ? String(dashboard.id)
    : encodeURIComponent(String(dashboard.project_name || ''));

  const desktopUrl = dashboard.share_url || `smarttracking://project/${ref}`;
  let webUrl = '';
  if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.origin)) {
    webUrl = `${window.location.origin}/project/${ref}`;
  }

  return {
    desktopUrl,
    webUrl,
    primaryUrl: desktopUrl || webUrl
  };
}

export async function copyTextToClipboard(text) {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}
