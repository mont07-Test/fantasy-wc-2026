/**
 * api/league.js — Vercel Serverless Function
 * GET  → returns full league data (public)
 * POST → saves league data (requires admin password)
 *
 * Env vars required:
 *   KV_REST_API_URL      — from Vercel KV dashboard
 *   KV_REST_API_TOKEN    — from Vercel KV dashboard
 *   ADMIN_PASSWORD_HASH  — SHA-256 hex of your admin password (set once at setup)
 */

import { kv } from '@vercel/kv';
import crypto from 'crypto';

const LEAGUE_KEY = 'fantasy_wc_2026_league';

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

/** Default league structure — returned when no data exists yet */
function defaultLeague() {
  return {
    settings: {
      name: 'Fantasy World Cup 2026',
      entryFee: 100,
      prizeFirst: 70,
      prizeSecond: 30,
    },
    tiers: {
      1: [
        'France','Spain','Argentina','England','Portugal','Brazil',
        'Netherlands','Morocco','Belgium','Germany','Croatia','Colombia',
      ],
      2: [
        'Senegal','Mexico','United States','Uruguay','Japan','Switzerland',
        'Iran','Turkey','Ecuador','Austria','South Korea','Canada',
      ],
      3: [
        'Australia','Algeria','Egypt','Norway','Panama','Ivory Coast',
        'Sweden','Paraguay','Czechia','Scotland','Tunisia','DR Congo',
      ],
      4: [
        'Uzbekistan','Qatar','Iraq','South Africa','Saudi Arabia','Jordan',
        'Bosnia and Herzegovina','Cape Verde','Ghana','Curacao','Haiti','New Zealand',
      ],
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

  // ── GET: public read ──────────────────────────────────────────────────────
  if (req.method === 'GET') {
    try {
      const data = await kv.get(LEAGUE_KEY);
      return res.json(data || defaultLeague());
    } catch {
      return res.json(defaultLeague());
    }
  }

  // ── POST: authenticated write ─────────────────────────────────────────────
  if (req.method === 'POST') {
    const { adminPassword, league } = req.body || {};

    if (!adminPassword || !league) {
      return res.status(400).json({ error: 'adminPassword and league fields required' });
    }

    const expectedHash = process.env.ADMIN_PASSWORD_HASH;
    if (!expectedHash) {
      return res.status(500).json({ error: 'ADMIN_PASSWORD_HASH env var not configured' });
    }

    if (sha256(adminPassword) !== expectedHash) {
      return res.status(401).json({ error: 'Incorrect admin password' });
    }

    try {
      await kv.set(LEAGUE_KEY, league);
      return res.json({ success: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  res.status(405).json({ error: 'Method not allowed' });
}
