/**
 * Fantasy World Cup 2026 — Scoring Engine
 *
 * Rules:
 *  Group Stage win  → 3 pts  (+ 3 bonus if Tier III/IV team)
 *  Group Stage draw → 1 pt   (+ 1 bonus if Tier III/IV team)
 *  Round of 16 win  → 4 pts
 *  Quarterfinal win → 5 pts
 *  Semifinal win    → 6 pts
 *  Final win        → 10 pts
 *
 * Tiebreaker 1: Wildcard that picked the tournament winner
 * Tiebreaker 2: Most points from random teams only
 */

const STAGE_POINTS = {
  GROUP_STAGE:    { win: 3,  draw: 1, loss: 0 },
  ROUND_OF_16:    { win: 4,  draw: 0, loss: 0 },
  QUARTER_FINALS: { win: 5,  draw: 0, loss: 0 },
  SEMI_FINALS:    { win: 6,  draw: 0, loss: 0 },
  THIRD_PLACE:    { win: 6,  draw: 0, loss: 0 },
  FINAL:          { win: 10, draw: 0, loss: 0 },
};

const TIER_BONUS_STAGES = ['GROUP_STAGE'];

/** Normalize team names to handle API variations */
function normalizeTeamName(name = '') {
  return name.toLowerCase()
    .replace(/^the\s+/, '')
    .replace('united states of america', 'united states')
    .replace('usa', 'united states')
    .replace('republic of korea', 'south korea')
    .replace('korea republic', 'south korea')
    .replace("côte d'ivoire", 'ivory coast')
    .replace("cote d'ivoire", 'ivory coast')
    .replace('ir iran', 'iran')
    .replace('czech republic', 'czechia')
    .replace('dr congo', 'dr congo')
    .replace('democratic republic of the congo', 'dr congo')
    .replace('curaçao', 'curacao')
    .trim();
}

/**
 * Determine match result for a team.
 * Returns 'win' | 'draw' | 'loss' | null (not in match / not finished)
 */
function getMatchResult(match, teamName) {
  if (match.status !== 'FINISHED') return null;

  const home = normalizeTeamName(match.homeTeam?.name || '');
  const away = normalizeTeamName(match.awayTeam?.name || '');
  const norm = normalizeTeamName(teamName);

  const isHome = home === norm;
  const isAway = away === norm;
  if (!isHome && !isAway) return null;

  const winner = match.score?.winner;
  if (winner === 'DRAW') return 'draw';
  if ((winner === 'HOME_TEAM' && isHome) || (winner === 'AWAY_TEAM' && isAway)) return 'win';
  return 'loss';
}

/**
 * Find the tournament winner (team that won the Final).
 * Returns team name string or null.
 */
function getTournamentWinner(matches) {
  const final = matches.find(m => m.stage === 'FINAL' && m.status === 'FINISHED');
  if (!final) return null;
  if (final.score?.winner === 'HOME_TEAM') return final.homeTeam?.name;
  if (final.score?.winner === 'AWAY_TEAM') return final.awayTeam?.name;
  return null;
}

/**
 * Calculate points for a single team across all matches.
 * Returns { points, breakdown[] }
 */
function calculateTeamPoints(teamName, tier, matches) {
  let points = 0;
  const breakdown = [];
  const isBonusTier = tier === 3 || tier === 4;

  for (const match of matches) {
    const result = getMatchResult(match, teamName);
    if (!result || result === 'loss') continue;

    const stageCfg = STAGE_POINTS[match.stage];
    if (!stageCfg) continue;

    const base = stageCfg[result] || 0;
    let bonus = 0;

    if (isBonusTier && TIER_BONUS_STAGES.includes(match.stage)) {
      if (result === 'win') bonus = 3;
      else if (result === 'draw') bonus = 1;
    }

    const total = base + bonus;
    points += total;

    const opponent = normalizeTeamName(match.homeTeam?.name) === normalizeTeamName(teamName)
      ? match.awayTeam?.name
      : match.homeTeam?.name;

    breakdown.push({
      stage: match.stage,
      result,
      opponent,
      base,
      bonus,
      total,
      date: match.utcDate,
    });
  }

  return { points, breakdown };
}

/**
 * Calculate full standings for all participants.
 * Returns sorted array with rank, totalPoints, teamDetails, tiebreaker info.
 */
function calculateStandings(participants, matches) {
  const tournamentWinner = getTournamentWinner(matches);

  const standings = participants.map(participant => {
    const teams = [
      { name: participant.randomTeams?.tier1, tier: 1, type: 'random',   label: 'T1 Random' },
      { name: participant.randomTeams?.tier2, tier: 2, type: 'random',   label: 'T2 Random' },
      { name: participant.randomTeams?.tier3, tier: 3, type: 'random',   label: 'T3 Random' },
      { name: participant.randomTeams?.tier4, tier: 4, type: 'random',   label: 'T4 Random' },
      { name: participant.wildcards?.wc1,     tier: participant.wildcards?.wc1Tier || 1, type: 'wildcard', label: 'Wild Card 1' },
      { name: participant.wildcards?.wc2,     tier: participant.wildcards?.wc2Tier || 2, type: 'wildcard', label: 'Wild Card 2' },
    ].filter(t => t.name);

    let totalPoints = 0;
    let randomPoints = 0;
    let wildcardPickedWinner = false;
    const teamDetails = [];

    for (const team of teams) {
      const { points, breakdown } = calculateTeamPoints(team.name, team.tier, matches);
      totalPoints += points;
      if (team.type === 'random') randomPoints += points;

      if (team.type === 'wildcard' && tournamentWinner &&
          normalizeTeamName(team.name) === normalizeTeamName(tournamentWinner)) {
        wildcardPickedWinner = true;
      }

      teamDetails.push({ ...team, points, breakdown });
    }

    return {
      id: participant.id,
      name: participant.name,
      totalPoints,
      randomPoints,
      wildcardPickedWinner,
      teamDetails,
    };
  });

  // Sort: points desc → wildcard winner first → random points desc
  standings.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.wildcardPickedWinner !== a.wildcardPickedWinner) {
      return b.wildcardPickedWinner ? 1 : -1;
    }
    return b.randomPoints - a.randomPoints;
  });

  // Assign ranks (shared rank on true tie)
  let currentRank = 1;
  standings.forEach((entry, i) => {
    if (i === 0) {
      entry.rank = 1;
    } else {
      const prev = standings[i - 1];
      const samePts = entry.totalPoints === prev.totalPoints;
      const sameTB1 = entry.wildcardPickedWinner === prev.wildcardPickedWinner;
      const sameTB2 = entry.randomPoints === prev.randomPoints;
      if (samePts && sameTB1 && sameTB2) {
        entry.rank = prev.rank;
      } else {
        entry.rank = i + 1;
        currentRank = i + 1;
      }
    }
  });

  return { standings, tournamentWinner };
}

// Export for both Node.js (serverless) and browser (via window)
if (typeof module !== 'undefined') {
  module.exports = { calculateStandings, calculateTeamPoints, getTournamentWinner, normalizeTeamName };
} else if (typeof window !== 'undefined') {
  window.ScoringEngine = { calculateStandings, calculateTeamPoints, getTournamentWinner, normalizeTeamName };
}
