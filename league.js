/**
 * api/league.js — League data via Upstash Redis REST API (no packages needed)
 *
 * GET  → returns full league data (public)
 * POST → saves league data (requires admin password)
 *
 * Env vars required:
 *   UPSTASH_REDIS_REST_URL    — from Upstash dashboard → REST API
 *   UPSTASH_REDIS_REST_TOKEN  — from Upstash dashboard → REST API
 *   ADMIN_PASSWORD_HASH       — SHA-256 hex of your admin password
 */

import crypto from 'crypto';

const LEAGUE_KEY = 'fantasy_wc_2026_league';

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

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

function defaultLeague() {
  return {
    settings: {
      name: 'Fantasy World Cup 2026',
      entryFee: 100,
      prizeFirst: 70,
      prizeSecond: 30,
      picksLocked: false,
      firstMatchTime: null,
    },
    tiers: {
      1: ['France','Spain','Argentina','England','Portugal','Brazil',
          'Netherlands','Morocco','Belgium','Germany','Croatia','Colombia'],
      2: ['Senegal','Mexico','United States','Uruguay','Japan','Switzerland',
          'Iran','Turkey','Ecuador','Austria','South Korea','Canada'],
      3: ['Australia','Algeria','Egypt','Norway','Panama','Ivory Coast',
          'Sweden','Paraguay','Czechia','Scotland','Tunisia','DR Congo'],
      4: ['Uzbekistan','Qatar','Iraq','South Africa','Saudi Arabia','Jordan',
          'Bosnia and Herzegovina','Cape Verde','Ghana','Curacao','Haiti','New Zealand'],
    },
    hosts: ['United States','Mexico','Canada'],
    participants: [],
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  // ── GET ──────────────────────────────────────────────────────────────────
  if (req.method === 'GET') {
    try {
      const data = await kvGet(LEAGUE_KEY);
      return res.json(data || defaultLeague());
    } catch (e) {
      return res.json(defaultLeague());
    }
  }

  // ── POST ─────────────────────────────────────────────────────────────────
  if (req.method === 'POST') {
    const { adminPassword, league } = req.body || {};
    if (!adminPassword || !league) {
      return res.status(400).json({ error: 'adminPassword and league required' });
    }

    const expectedHash = process.env.ADMIN_PASSWORD_HASH;
    if (!expectedHash) {
      return res.status(500).json({ error: 'ADMIN_PASSWORD_HASH env var not set' });
    }
    if (sha256(adminPassword) !== expectedHash) {
      return res.status(401).json({ error: 'Incorrect password' });
    }

    try {
      await kvSet(LEAGUE_KEY, league);
      return res.json({ success: true });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }

  res.status(405).json({ error: 'Method not allowed' });
}
