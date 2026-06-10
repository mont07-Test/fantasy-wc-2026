/**
 * api/picks.js — Wild Card Picks via Upstash Redis REST API
 *
 * GET  → picks status + who has/hasn't picked (public)
 * POST → submit wild card picks for a participant (public, until locked)
 *
 * Env vars required:
 *   UPSTASH_REDIS_REST_URL
 *   UPSTASH_REDIS_REST_TOKEN
 */

const LEAGUE_KEY = 'fantasy_wc_2026_league';

async function kvGet(key) {
  const url   = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const r = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([['GET', key]]),
  });
  const [{ result }] = await r.json();
  return result ? JSON.parse(result) : null;
}

async function kvSet(key, value) {
  const url   = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([['SET', key, JSON.stringify(value)]]),
  });
}

function isAutoLocked(firstMatchTime) {
  if (!firstMatchTime) return false;
  return Date.now() >= new Date(firstMatchTime).getTime();
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  let league;
  try {
    league = await kvGet(LEAGUE_KEY);
  } catch {
    return res.status(500).json({ error: 'Database unavailable' });
  }

  if (!league) return res.status(404).json({ error: 'League not set up yet' });

  const participants   = league.participants || [];
  const firstMatchTime = league.settings?.firstMatchTime || null;
  const manualLock     = league.settings?.picksLocked === true;
  const autoLocked     = isAutoLocked(firstMatchTime);
  const isLocked       = manualLock || autoLocked;

  // ── GET ──────────────────────────────────────────────────────────────────
  if (req.method === 'GET') {
    const summary = participants.map(p => ({
      id:       p.id,
      name:     p.name,
      hasPicked: !!(p.wildcards?.wc1 && p.wildcards?.wc2),
      // Only reveal picks after lock so no one can peek early
      wc1: isLocked ? (p.wildcards?.wc1 || null) : null,
      wc2: isLocked ? (p.wildcards?.wc2 || null) : null,
    }));

    return res.json({
      isLocked,
      lockReason:   manualLock ? 'admin' : autoLocked ? 'tournament_started' : null,
      firstMatchTime,
      pickedCount:  summary.filter(p => p.hasPicked).length,
      totalCount:   summary.length,
      participants: summary,
    });
  }

  // ── POST ─────────────────────────────────────────────────────────────────
  if (req.method === 'POST') {
    if (isLocked) {
      return res.status(403).json({ error: 'Picks are locked. The tournament has started.' });
    }

    const { participantId, wc1, wc2 } = req.body || {};
    if (!participantId || !wc1 || !wc2) {
      return res.status(400).json({ error: 'participantId, wc1, and wc2 are required' });
    }

    const pIdx = participants.findIndex(p => p.id === participantId);
    if (pIdx === -1) return res.status(404).json({ error: 'Participant not found' });

    if (wc1 === wc2) {
      return res.status(400).json({ error: 'Wild Card 1 and Wild Card 2 cannot be the same team' });
    }

    const tiers = league.tiers || {};
    const getTeamTier = name => {
      for (let t = 1; t <= 4; t++) {
        if ((tiers[t] || []).includes(name)) return t;
      }
      return null;
    };

    const wc1Tier = getTeamTier(wc1);
    const wc2Tier = getTeamTier(wc2);
    if (!wc1Tier) return res.status(400).json({ error: `"${wc1}" is not a valid team` });
    if (!wc2Tier) return res.status(400).json({ error: `"${wc2}" is not a valid team` });
    if (wc2Tier === 1) {
      return res.status(400).json({ error: 'Wild Card 2 must be from Tier II, III, or IV' });
    }

    const randomTeams = Object.values(participants[pIdx].randomTeams || {}).filter(Boolean);
    if (randomTeams.includes(wc1) || randomTeams.includes(wc2)) {
      return res.status(400).json({ error: 'Wild card duplicates a random team already assigned to your entry' });
    }

    league.participants[pIdx].wildcards = { wc1, wc1Tier, wc2, wc2Tier };

    try {
      await kvSet(LEAGUE_KEY, league);
    } catch (e) {
      return res.status(500).json({ error: 'Failed to save: ' + e.message });
    }

    return res.json({ success: true, participant: participants[pIdx].name, wc1, wc1Tier, wc2, wc2Tier });
  }

  res.status(405).json({ error: 'Method not allowed' });
}
