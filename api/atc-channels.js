// Vercel Serverless Function: /api/atc-channels
// Returns live active Brazilian VHF ATC audio streams from liveatc.com.br + curated international towers

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch('https://liveatc.com.br/status-json.xsl', {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'AeroMira/1.0' }
    });
    clearTimeout(timer);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const rawSources = data?.icestats?.source;
    const list = Array.isArray(rawSources) ? rawSources : (rawSources ? [rawSources] : []);
    const liveMounts = list.map(s => {
      const lu = String(s.listenurl || '');
      const mount = lu.includes(':8000/') ? lu.split(':8000/')[1] : lu.replace(/^https?:\/\/[^/]+\//, '');
      return {
        mount,
        url: `https://liveatc.com.br/${mount.split('/').map(encodeURIComponent).join('/')}`,
        name: String(s.server_name || mount).trim(),
        genre: String(s.genre || 'ATC').trim(),
        listeners: Number(s.listeners || 0)
      };
    }).filter(x => x.mount);

    return res.status(200).json({ ok: true, count: liveMounts.length, channels: liveMounts });
  } catch (err) {
    return res.status(200).json({ ok: false, count: 0, channels: [], error: err.message });
  }
};
