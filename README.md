# Fantasy World Cup 2026 🏆

Live standings tracker for your private WC 2026 fantasy league.
- **Public page** → `/` — Standings, results, rosters, prize breakdown
- **Admin panel** → `/admin` — Manage entries, run the draw, configure settings

---

## Quick Start (5 steps)

### 1 — Get a free football API key
1. Go to [football-data.org](https://www.football-data.org/client/register) and register for a free account
2. Copy your **API token** from the dashboard

### 2 — Deploy to Vercel (free)
1. [Create a free Vercel account](https://vercel.com/signup) if you don't have one
2. Install the Vercel CLI or push this folder to a GitHub repo
3. From your terminal in this folder:
   ```
   npx vercel deploy
   ```
4. Follow the prompts — choose "No" for existing project, accept defaults

### 3 — Set up Vercel KV (database)
1. In your [Vercel dashboard](https://vercel.com/dashboard), go to your project → **Storage** tab
2. Click **Create Database** → **KV (Redis)** → accept defaults
3. Click **Connect to Project** — this adds the required env variables automatically

### 4 — Set environment variables
In your Vercel project **Settings → Environment Variables**, add:

| Variable | Value |
|---|---|
| `FOOTBALL_API_KEY` | Your football-data.org token |
| `ADMIN_PASSWORD_HASH` | SHA-256 hash of your chosen password |
| `WC_COMPETITION_ID` | `WC` (or the correct 2026 competition ID) |

**To generate your password hash**, run this in your terminal:
```bash
node -e "const c=require('crypto');console.log(c.createHash('sha256').update('YourPasswordHere').digest('hex'))"
```
Replace `YourPasswordHere` with your actual password.

### 5 — Connect your domain
1. In Vercel project → **Settings → Domains**
2. Add your domain name
3. Update your domain's DNS to point to Vercel (they provide the exact records)

---

## Using the Admin Panel

Visit `yourdomain.com/admin` (default password: `admin123` — **change this first!**)

### Setup flow:
1. **Settings tab** — Set league name, entry fee, prize split, change password
2. **Tiers tab** — Verify the 48 teams are in the correct tiers (pre-populated from FIFA rankings)
3. **Entries tab** — Add each participant + their two wild card picks
4. **Draw tab** — Randomize draw order, then run the draw to assign random teams

---

## Scoring Rules

| Event | Points |
|---|---|
| Group Stage win | 3 pts |
| Group Stage draw | 1 pt |
| Group Stage win (Tier III/IV team) | **+3 bonus** = 6 pts total |
| Group Stage draw (Tier III/IV team) | **+1 bonus** = 2 pts total |
| Round of 16 win | 4 pts |
| Quarterfinal win | 5 pts |
| Semifinal win | 6 pts |
| Final win | 10 pts |

**Tiebreaker 1:** Entry whose Wild Card picked the actual tournament winner  
**Tiebreaker 2:** Entry with most points from random teams only

**Prizes:** 70% to 1st place · 30% to 2nd place

---

## Team Tiers (based on FIFA Rankings, June 2026)

| Tier I | Tier II | Tier III | Tier IV |
|---|---|---|---|
| France | Senegal | Australia | Uzbekistan |
| Spain | **Mexico** ⭐ | Algeria | Qatar |
| Argentina | **United States** ⭐ | Egypt | Iraq |
| England | Uruguay | Norway | South Africa |
| Portugal | Japan | Panama | Saudi Arabia |
| Brazil | Switzerland | Ivory Coast | Jordan |
| Netherlands | Iran | Sweden | Bosnia & Herzegovina |
| Morocco | Turkey | Paraguay | Cape Verde |
| Belgium | Ecuador | Czechia | Ghana |
| Germany | Austria | Scotland | Curacao |
| Croatia | South Korea | Tunisia | Haiti |
| Colombia | **Canada** ⭐ | DR Congo | New Zealand |

⭐ = Host nation (placed in Tier II per league rules)

---

## Entry Structure

Each entry consists of:
- 1 random team from **Tier I**
- 1 random team from **Tier II**
- 1 random team from **Tier III**
- 1 random team from **Tier IV**
- 1 Wild Card (any tier, participant's choice)
- 1 Wild Card (Tier II–IV only, participant's choice)

No duplicate teams allowed within the same entry.

---

## Tech Stack
- **Frontend:** Vanilla HTML/CSS/JS (no framework needed)
- **Backend:** Vercel Serverless Functions (Node.js)
- **Database:** Vercel KV (Redis)
- **Sports Data:** [football-data.org](https://www.football-data.org) free tier
- **Hosting:** [Vercel](https://vercel.com) (free)

Live match data refreshes every 5 minutes automatically.
