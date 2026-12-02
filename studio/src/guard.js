// The request guard: the recording browser may reach the demo hosts only.
// Every other request (klass8.com, the live API, the internet) is aborted, so
// a take can never touch the real product or real people's data. Fails
// closed: an empty allow-list blocks everything.

// "http://demo-web:8080" -> "demo-web:8080"
const hostOf = (u) => {
  try {
    return new URL(u).host.toLowerCase();
  } catch {
    return '';
  }
};

export function allowedHosts(env = process.env) {
  return String(env.STUDIO_DEMO_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

// true when the URL may be loaded: a demo host, or data you make in the page
export function allowed(url, hosts) {
  if (/^(data|blob|about):/i.test(url)) return true;
  if (!/^https?:/i.test(url)) return false;
  const h = hostOf(url);
  return Boolean(h) && hosts.includes(h);
}

// Installs the guard on a Playwright browser context. Blocked URLs are kept
// (for the failure message and the tests).
export async function guardContext(context, hosts) {
  const blocked = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (allowed(url, hosts)) return route.continue();
    blocked.push(url);
    return route.abort('blockedbyclient');
  });
  // service workers could fetch around the route handler
  context.on('serviceworker', () => blocked.push('serviceworker'));
  return blocked;
}
