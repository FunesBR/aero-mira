// Vercel Serverless Function: /api/flight-info?callsign=GLO1000&hex=e80260
// Enriches an aircraft with Airline, Origin, Destination, Model, Registration, Owner & Photo via adsbdb.com + hexdb.io

async function fetchJson(url, timeoutMs = 4500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'AeroMira/1.0',
        'Accept': 'application/json'
      }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=600');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const callsign = String(req.query.callsign || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const hex = String(req.query.hex || '').trim().toLowerCase().replace(/[^a-f0-9]/g, '');

  if (!callsign && !hex) {
    return res.status(400).json({ error: 'Provide callsign or hex' });
  }

  const [routeData, acData, hexData] = await Promise.all([
    callsign ? fetchJson(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(callsign)}`) : Promise.resolve(null),
    hex ? fetchJson(`https://api.adsbdb.com/v0/aircraft/${encodeURIComponent(hex)}`) : Promise.resolve(null),
    hex ? fetchJson(`https://hexdb.io/api/v1/aircraft/${encodeURIComponent(hex)}`) : Promise.resolve(null)
  ]);

  const fr = routeData?.response?.flightroute || null;
  const ac = acData?.response?.aircraft || null;

  const result = {
    callsign,
    hex,
    callsignIata: fr?.callsign_iata || null,
    airline: fr?.airline ? {
      name: fr.airline.name || null,
      icao: fr.airline.icao || null,
      iata: fr.airline.iata || null,
      country: fr.airline.country || null,
      radioCallsign: fr.airline.callsign || null
    } : null,
    origin: fr?.origin ? {
      iata: fr.origin.iata_code || '',
      icao: fr.origin.icao_code || '',
      name: fr.origin.name || '',
      city: fr.origin.municipality || '',
      country: fr.origin.country_name || '',
      lat: fr.origin.latitude,
      lon: fr.origin.longitude
    } : null,
    destination: fr?.destination ? {
      iata: fr.destination.iata_code || '',
      icao: fr.destination.icao_code || '',
      name: fr.destination.name || '',
      city: fr.destination.municipality || '',
      country: fr.destination.country_name || '',
      lat: fr.destination.latitude,
      lon: fr.destination.longitude
    } : null,
    aircraft: {
      manufacturer: ac?.manufacturer || hexData?.Manufacturer || null,
      model: ac?.type || hexData?.Type || null,
      icaoType: ac?.icao_type || hexData?.ICAOTypeCode || null,
      registration: ac?.registration || hexData?.Registration || null,
      owner: ac?.registered_owner || hexData?.RegisteredOwners || null,
      ownerCountry: ac?.registered_owner_country_name || null,
      photoUrl: ac?.url_photo || ac?.url_photo_thumbnail || null
    }
  };

  return res.status(200).json(result);
};
