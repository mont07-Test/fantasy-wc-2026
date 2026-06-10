/**
 * api/matches.js — Vercel Serverless Function
 * Proxies football-data.org to keep the API key server-side.
 * Caches responses for 5 minutes (per serverless instance lifecycle).
 *
 * Env vars required:
 *   FOOTBALL_API_KEY   — your football-data.org token
 *   WC_COMPETITION_ID  — competition code (default: "WC")
 */

let cache = null;
let cacheTime = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  // Serve cached data if still fresh
  if (cache && Date.now() - cacheTime < CACHE_TTL) {
    res.setHeader('X-Cache', 'HIT');
    return res.json(cache);
  }

  const API_KEY = process.env.FOOTBALL_API_KEY;
  const COMP    = process.env.WC_COMPETITION_ID || 'WC';

  if (!API_KEY) {
    return res.status(500).json({
      error: 'FOOTBALL_API_KEY environment variable is not set.',
      matches: [],
    });
  }

  try {
    const response = await fetch(
      `https://api.football-data.org/v4/competitions/${COMP}/matches`,
      { headers: { 'X-Auth-Token': API_KEY } }
    );

    if (!response.ok) {
      const msg = await response.text();
      throw new Error(`football-data.org returned ${response.status}: ${msg}`);
    }

    const raw = await response.json();

    const matches = (raw.matches || []).map(m => ({
      id:       m.id,
      stage:    m.stage,
      status:   m.status,
      utcDate:  m.utcDate,
      group:    m.group || null,
      homeTeam: { id: m.homeTeam?.id, name: m.homeTeam?.name },
      awayTeam: { id: m.awayTeam?.id, name: m.awayTeam?.name },
      score: {
        winner:   m.score?.winner   ?? null,
        fullTime: m.score?.fullTime ?? { home: null, away: null },
        halfTime: m.score?.halfTime ?? { home: null, away: null },
      },
    }));

    cache = { matches, fetchedAt: new Date().toISOString() };
    cacheTime = Date.now();

    res.setHeader('X-Cache', 'MISS');
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=60');
    return res.json(cache);

  } catch (err) {
    if (cache) {
      // Serve stale cache rather than failing completely
      res.setHeader('X-Cache', 'STALE');
      return res.json({ ...cache, stale: true, error: err.message });
    }
    return res.status(500).json({ error: err.message, matches: [] });
  }
}
