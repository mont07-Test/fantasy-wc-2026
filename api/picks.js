/**
 * api/picks.js — Wild Card Picks Endpoint
 *
 * GET  → returns picks status + who has/hasn't picked (public)
 * POST → submit wild card picks for a participant (public, until locked)
 *
 * Lock conditions (checked in order):
 *  1. league.settings.picksLocked === true  (manual admin lock)
 *  2. First scheduled match has already started (auto-lock by kickoff time)
 */

import { kv } from '@vercel/kv';

const LEAGUE_KEY = 'fantasy_wc_2026_league';

/** Returns true if the tournament's first match has already kicked off */
function tournamentStarted(participants, firstMatchTime) {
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
    league = await kv.get(LEAGUE_KEY);
  } catch {
    return res.status(500).json({ error: 'Database unavailable' });
  }

  if (!league) {
    return res.status(404).json({ error: 'League not set up yet' });
  }

  const participants = league.participants || [];
  const firstMatchTime = league.settings?.firstMatchTime || null;
  const manualLock = league.settings?.picksLocked === true;
  const autoLocked = tournamentStarted(participants, firstMatchTime);
  const isLocked = manualLock || autoLocked;

  // ── GET: status + picks summary ──────────────────────────────────────────
  if (req.method === 'GET') {
    const summary = participants.map(p => ({
      id: p.id,
      name: p.name,
      hasPicked: !!(p.wildcards?.wc1 && p.wildcards?.wc2),
      // Only expose picks publicly once locked (prevent peeking before deadline)
      wc1: isLocked ? (p.wildcards?.wc1 || null) : null,
      wc2: isLocked ? (p.wildcards?.wc2 || null) : null,
    }));

    return res.json({
      isLocked,
      lockReason: manualLock ? 'admin' : autoLocked ? 'tournament_started' : null,
      firstMatchTime,
      pickedCount: summary.filter(p => p.hasPicked).length,
      totalCount: summary.length,
      participants: summary,
    });
  }

  // ── POST: submit picks ────────────────────────────────────────────────────
  if (req.method === 'POST') {
    if (isLocked) {
      return res.status(403).json({
        error: 'Picks are locked. The tournament has started.',
      });
    }

    const { participantId, wc1, wc2 } = req.body || {};

    if (!participantId || !wc1 || !wc2) {
      return res.status(400).json({ error: 'participantId, wc1, and wc2 are required' });
    }

    // Find participant
    const pIdx = participants.findIndex(p => p.id === participantId);
    if (pIdx === -1) {
      return res.status(404).json({ error: 'Participant not found' });
    }

    // Validate no duplicates between wc1 and wc2
    if (wc1 === wc2) {
      return res.status(400).json({ error: 'Wild Card 1 and Wild Card 2 cannot be the same team' });
    }

    // Look up tier for each pick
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

    // WC2 must be Tier II–IV
    if (wc2Tier === 1) {
      return res.status(400).json({ error: 'Wild Card 2 must be from Tier II, III, or IV' });
    }

    // Validate no duplicate with already-assigned random teams (if draw already run)
    const randomTeams = Object.values(participants[pIdx].randomTeams || {}).filter(Boolean);
    if (randomTeams.includes(wc1) || randomTeams.includes(wc2)) {
      return res.status(400).json({
        error: 'Wild card pick duplicates a random team already assigned to your entry',
      });
    }

    // Save
    league.participants[pIdx].wildcards = { wc1, wc1Tier, wc2, wc2Tier };

    try {
      await kv.set(LEAGUE_KEY, league);
    } catch (e) {
      return res.status(500).json({ error: 'Failed to save picks: ' + e.message });
    }

    return res.json({
      success: true,
      participant: participants[pIdx].name,
      wc1,
      wc1Tier,
      wc2,
      wc2Tier,
    });
  }

  res.status(405).json({ error: 'Method not allowed' });
}
