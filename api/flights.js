// Vercel Serverless Function: /api/flights?lat=-23.5505&lon=-46.6333&dist=120
// Aggregates live ADS-B positions from adsb.fi and adsb.lol (bypassing browser CORS limits)

const HELI_TYPES = new Set([
  'R22', 'R44', 'R66', 'AS50', 'AS55', 'AS65', 'AS32', 'AS3B',
  'EC20', 'EC25', 'EC30', 'EC35', 'EC45', 'EC55', 'EC75',
  'H125', 'H130', 'H135', 'H145', 'H155', 'H160', 'H175', 'H225', 'H500', 'H60', 'H47',
  'B06', 'B06T', 'B212', 'B222', 'B230', 'B407', 'B412', 'B427', 'B429', 'B430', 'B505', 'B525', 'UH1',
  'A109', 'A119', 'A139', 'A169', 'A189', 'AW09', 'AW39', 'AW69', 'AW89',
  'S76', 'S92', 'S70', 'S61', 'S300', 'S330', 'UH60', 'BK17', 'MD52', 'MD60', 'MD90',
  'EXPL', 'MI8', 'MI17', 'MI24', 'NH90', 'CH47', 'EH10', 'GAZL', 'LYNX', 'PUMA', 'TIGR', 'EN48', 'EN28', 'CABR', 'G2CA'
]);

const HELI_CALLSIGN_RE = /^(AGUIA|ARCANJO|PEGASUS|BOMBEIRO|GUARDIAO|FALCAO|HARPIA|HELI|OMNI|CAVEX|MARINHA|PRH|PTH|PPH)/i;

function isHelicopter(ac) {
  if (ac.category === 'A7') return true;
  const t = (ac.t || '').toUpperCase().trim();
  if (HELI_TYPES.has(t)) return true;
  const desc = (ac.desc || '').toUpperCase();
  if (desc.includes('HELI') || desc.includes('ROBINSON') || desc.includes('SIKORSKY') || desc.includes('EUROCOPTER') || desc.includes('AGUSTA') || desc.includes('BELL 4') || desc.includes('BELL 206') || desc.includes('BELL 505') || desc.includes('ESQUILO')) {
    return true;
  }
  const flt = (ac.flight || '').trim();
  if (HELI_CALLSIGN_RE.test(flt) && (ac.alt_baro === 'ground' || (typeof ac.alt_baro === 'number' && ac.alt_baro < 12000))) {
    return true;
  }
  return false;
}

async function fetchJsonWithTimeout(url, timeoutMs = 5500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'AeroMira/1.0 (https://github.com/FunesBR)',
        'Accept': 'application/json'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 's-maxage=4, stale-while-revalidate=6');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const lat = parseFloat(req.query.lat);
  const lon = parseFloat(req.query.lon);
  const dist = Math.min(250, Math.max(15, parseInt(req.query.dist || '120', 10) || 120));

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return res.status(400).json({ error: 'Invalid lat/lon coordinates' });
  }

  const latStr = lat.toFixed(4);
  const lonStr = lon.toFixed(4);

  const [fiRes, lolRes] = await Promise.allSettled([
    fetchJsonWithTimeout(`https://opendata.adsb.fi/api/v3/lat/${latStr}/lon/${lonStr}/dist/${dist}`),
    fetchJsonWithTimeout(`https://api.adsb.lol/v2/point/${latStr}/${lonStr}/${dist}`)
  ]);

  const byHex = new Map();
  const sources = [];

  const ingest = (list, srcName) => {
    if (!Array.isArray(list)) return;
    sources.push(srcName);
    for (const ac of list) {
      if (!ac || !ac.hex || typeof ac.lat !== 'number' || typeof ac.lon !== 'number') continue;
      const hex = String(ac.hex).toLowerCase();
      const prev = byHex.get(hex);
      const merged = prev ? {
        ...prev,
        ...ac,
        flight: (ac.flight || prev.flight || '').trim(),
        r: ac.r || prev.r || '',
        t: ac.t || prev.t || '',
        desc: ac.desc || prev.desc || '',
        ownOp: ac.ownOp || prev.ownOp || '',
        category: ac.category || prev.category || ''
      } : {
        ...ac,
        flight: (ac.flight || '').trim()
      };
      byHex.set(hex, merged);
    }
  };

  if (fiRes.status === 'fulfilled') ingest(fiRes.value.ac || fiRes.value.aircraft, 'adsb.fi');
  if (lolRes.status === 'fulfilled') ingest(lolRes.value.ac || lolRes.value.aircraft, 'adsb.lol');

  if (!sources.length) {
    return res.status(502).json({ error: 'ADS-B upstream unavailable', ac: [] });
  }

  const acList = [];
  for (const raw of byHex.values()) {
    const altBaro = raw.alt_baro === 'ground' ? 0 : (typeof raw.alt_baro === 'number' ? raw.alt_baro : (typeof raw.alt_geom === 'number' ? raw.alt_geom : 0));
    const isGround = raw.alt_baro === 'ground' || (altBaro <= 100 && (raw.gs || 0) < 40);
    acList.push({
      hex: String(raw.hex).toLowerCase(),
      flight: (raw.flight || '').trim(),
      r: (raw.r || '').trim(),
      t: (raw.t || '').trim(),
      desc: (raw.desc || '').trim(),
      ownOp: (raw.ownOp || '').trim(),
      category: raw.category || '',
      isHeli: isHelicopter(raw),
      isGround,
      lat: raw.lat,
      lon: raw.lon,
      altFt: Math.round(altBaro),
      altGeomFt: typeof raw.alt_geom === 'number' ? Math.round(raw.alt_geom) : Math.round(altBaro),
      gsKt: typeof raw.gs === 'number' ? Math.round(raw.gs) : 0,
      track: typeof raw.track === 'number' ? Number(raw.track.toFixed(1)) : 0,
      vrateFpm: typeof raw.baro_rate === 'number' ? Math.round(raw.baro_rate) : (typeof raw.geom_rate === 'number' ? Math.round(raw.geom_rate) : 0),
      squawk: raw.squawk || '',
      emergency: raw.emergency && raw.emergency !== 'none' ? raw.emergency : '',
      seenPos: typeof raw.seen_pos === 'number' ? Number(raw.seen_pos.toFixed(1)) : 0
    });
  }

  return res.status(200).json({
    now: Date.now(),
    sources,
    total: acList.length,
    ac: acList
  });
};
