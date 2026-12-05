// The user's club: squad, coins, inventory, season and off-season.
// Every function takes the state and returns a new one (plus extra info where useful).

import { USER_CLUB, USER_COACHES, START_INVENTORY, LEVEL_MULTIPLIER } from '../data/demo.js';
import { PLAYER_CARDS, COACH_CARDS, CARD_BY_ID, CLUBS_BY_DIVISION, CLUB_POOLS } from '../data/world/index.js';
import { aiOffseason, userAcademyIntake, ACADEMY_COUNT, ACADEMY_MAX_TIER, namedCap } from '../engine/transfers.js';
import { clubStart, START_REPUTATION, START_CONFIDENCE, SACK_LINE, WARNING_LINE, security, matchConfidence, seasonConfidence, carryConfidence, boardObjective, judgeObjective, reputationChanges, weighReputation, applyReputation, jobOffers, CLUB_START, requiredReputation } from '../engine/career.js';
import { DIVISIONS, DIVISION_BY_ID } from '../data/world/structure.js';
import { BOOST_IDS, BOOSTS, BOOST_PACKS, openBoostPack, drawBoost } from '../data/boosts.js';
import { AREA_CARD_IDS, OFFSEASON_CARDS, OFFSEASON_IDS, MARKET_WEIGHTS, TIERS, tierIndex, cardValue, cardPrice, SIGNING_TIERS, RENAMED_CARDS, cardGames, cardText, effectText, isClubCard } from '../data/offseason.js';
import { CLUB_PACKS, drawClubCards } from '../data/clubPacks.js';
import {
  HOSPITALITY_INCOME, PART_IDS, STORE_INCOME, MERCH_MULT, COHESION_GAIN, COHESION_MAX_BONUS,
  GYM_DRAIN, SPA_SHAPE, ANALYTICS_ODDS, FACILITY_LABEL, fullFacilities, cardPlayLimit,
} from '../data/facilities.js';
import { makeGenericCard, FILLER_RATING, fillerFor, squadStrength } from '../engine/aiTeam.js';
import { makeRng } from '../engine/rng.js';
import { archiveSeason, foldRecords, compactEntry } from '../engine/history.js';
import { ensureGms, updateGms } from '../engine/gms.js';
import { pushInbox, moodNews, newContract, ceoWelcome, historySentence } from './chronicle.js';
import { seasonYear } from '../engine/years.js';
import {
  queueConstruction, constructionOf, advanceConstructionInto, ticketOf, ticketMoodInto, recordFinanceInto, migrateBusinessInto,
} from './business.js';
import { makeDealOffersInto, settleDealsInto, initialDealsInto, dealMatchItems } from './deals.js';
import { newStadium, stadiumOf, matchdayOf, homeStatBonus, partLevel, weakestPart, ensureStadiumInto, capacityOf, starsOf } from './stadium.js';
import { initialFans, ensureFansInto, fanMatchInto, fanSeasonInto, recordCrowdInto, boostFansInto, addHappinessInto, fansOf } from './fans.js';
import { decideAwards } from '../engine/awards.js';
import { clubNation } from '../data/nationalTeams.js';
import { newSeasonIntl, playIntlSlot, nationalFixture, recordNationalSlot, nationalSeasonItems, nationalOffers, acceptNationalJob, endNationalJobInto } from './national.js';
import { NATIONAL_TEAMS } from '../data/nationalTeams.js';
import { isIntlSlot, nationTeamId, nationName } from '../engine/intl.js';
import { foldSeason, recordMove, holders, diffMoves } from '../engine/careers.js';
import { newStats, emptyBook, recordGame as recordStats, recordTitle, coachKey } from '../engine/statsbook.js';
import { styleDistance, clubIdentity } from '../data/philosophies.js';
import { isDerby, derbyName } from '../data/rivals.js';
import { normalizeTactics } from '../engine/tactics.js';
import { RARITIES, TRAITS, POSITIONS, overall, rarityForOverall, autoArrange } from '../engine/cards.js';
import {
  revenueBonus, priceDiscount, adviceCover, shapeBonus, drainBonus, cohesionGainBonus, changeCostFactor, coachDistanceCut,
  reputationBonus, extraJobOffers, extraSkills, skillPower, scaleConfidence,
} from '../engine/gmTraits.js';
import { SEASON_DECK, SEASON_WEIGHTS, REDRAW_COSTS, HAND_SIZE } from '../data/seasonCards.js';
import { PACKS, openPack, mergeDuplicate, drawFromPool, MAX_STARS } from '../engine/packs.js';
import { PROMOTION_SPOTS, applyCurses, buildWorld, createSeason, playMatchday, goalsFromMatch, standings, removeKeyPlayer, endOfSeason, divisionName, refreshStrengths, userFixture, quickResult, clubStrength } from '../engine/season.js';
import {
  CALENDAR, createCompetitions, prepareSlot, recordGame, quickKnockout, involves, compKey, qualifiers, tablesByStrength, tablesFromSeason, seasonResults, continentalClubs, compRefOf,
  CONTINENT_NAME, CONTINENT2_NAME, CONT_SUPER_NAME, CONTINENTS, cupName, superCupName,
} from '../engine/competitions.js';

// v6: 47 leagues (A-League and Oceania Other, v2.4). v5: six confederations, super cups and second
// continental trophies (v4: 10-club divisions, 44 leagues, 12-card squads). Older saves can't be continued.
export const SAVE_VERSION = 6;
// The user's squad: 7 starters and 5 reserves. Starting squads use this shape.
export const SQUAD_SIZE = 12;
const SQUAD_SHAPE = ['GK', 'GK', 'DEF', 'DEF', 'DEF', 'DEF', 'MID', 'MID', 'MID', 'MID', 'FWD', 'FWD'];

export const POOLS = { player: PLAYER_CARDS, coach: COACH_CARDS };
export const POOL_BY_ID = CARD_BY_ID;
// A carded player (Uncommon and up): the only ones in all-time and history tables (v2.8).
// Generic squad players, academy products and the few Common cards count for the season only.
export const isCarded = (id) => !!CARD_BY_ID[id] && CARD_BY_ID[id].rarity !== 'common';
const PLAYER_POOL = PLAYER_CARDS;
export const PRIZES = [600, 380, 280, 210, 160, 120, 90, 60, 40, 20];
export const START_DIVISION = 'esp-3';

export { FACILITY_LABEL };
export { stadiumOf, matchdayOf, capacityOf, starsOf, fansOf };
export {
  startConstruction, constructionOf, constructionList, constructionProgress, setTicketPrice, ticketOf,
} from './business.js';
export {
  signKit, signSponsorDeal, signTv, dealOffers, dealSigned, dealsOpen, dealsPending, offseasonStatus, kitSales, designFee, keepFactor, newDesignExpected,
  expectedGames, sponsorEV, tvEV, successOf, isInternational,
} from './deals.js';
// An area's level, 0 when an older save doesn't have it yet.
const lvl = (state, key) => Math.max(0, Math.min(5, state.facilities?.[key] || 0));

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// The fan base in a season snapshot: just the counts.
const fanCount = (state) => { const f = fansOf(state); return { local: f.local, global: f.global, happiness: f.happiness }; };
const mult = (state) => LEVEL_MULTIPLIER[DIVISION_BY_ID[state.club.divisionId]?.level] || 1;
const uid = (state) => {
  state.nextUid = (state.nextUid || 1) + 1;
  return `u${state.nextUid}`;
};

// ---------------------------------------------------------------------------
// New game

// Starting squad: the club's named cards plus generic Common players.
// A rookie's squad is thin: tuned with scripts/career-sim.mjs so season 1 is a fight to stay off the bottom.
const START_LEGENDS = 1;
const START_FILLER_DELTA = -2;

function startingSquad(clubId, divisionId, formation, seed) {
  const rng = makeRng(seed);
  const level = DIVISION_BY_ID[divisionId].level;
  // One club legend from the history pool (Uncommon, Rare if needed); the rest are journeymen.
  const pool = (CLUB_POOLS[clubId] || []).filter((id) => POOL_BY_ID[id]);
  const byRarity = (r) => pool.filter((id) => POOL_BY_ID[id].rarity === r).sort(() => rng.next() - 0.5);
  const named = [...byRarity('uncommon'), ...byRarity('rare')].slice(0, START_LEGENDS).map((id) => structuredClone(POOL_BY_ID[id]));
  const used = new Set(named.map((c) => c.name.split(' ').slice(-1)[0]));
  const want = [...SQUAD_SHAPE];
  for (const c of named) {
    const i = want.indexOf(c.pos);
    if (i >= 0) want.splice(i, 1); else want.pop();
  }
  const generics = want.map((pos, i) => makeGenericCard(rng, { id: `gen-${clubId}-${i}`, pos, rating: FILLER_RATING[level] + START_FILLER_DELTA, used }));
  const squad = [...named, ...generics];
  const lineup = autoArrange(bestSeven(squad, formation), formation);
  const bench = squad.filter((c) => !lineup.includes(c.id)).map((c) => c.id);
  return { squad, lineup, bench };
}

// The 7 strongest cards that cover a goalkeeper and the formation's outfield shape.
function bestSeven(squad, formation) {
  const [d, m, f] = formation.split('-').map(Number);
  const need = { GK: 1, DEF: d, MID: m, FWD: f };
  const sorted = [...squad].sort((a, b) => overall(b) - overall(a));
  const picked = [];
  for (const c of sorted) if (need[c.pos] > 0 && picked.length < 7) { picked.push(c); need[c.pos] -= 1; }
  for (const c of sorted) if (picked.length < 7 && !picked.includes(c)) picked.push(c);
  return picked;
}

// The three small clubs (level 3, different countries) that offer a rookie GM a first job.
export function starterOffers(seed) {
  const rng = makeRng(seed);
  const divs = DIVISIONS.filter((d) => d.level === 3).sort(() => rng.next() - 0.5);
  const offers = [];
  for (const div of divs) {
    if (offers.length >= 3) break;
    if (offers.some((o) => DIVISION_BY_ID[o.divisionId].code === div.code)) continue;
    // A rookie gets one of the two weakest clubs in a bottom-tier league.
    const weakest = [...(CLUBS_BY_DIVISION[div.id] || [])].sort((a, b) => a.rating - b.rating).slice(0, 2);
    const club = rng.pick(weakest);
    if (club) offers.push({ clubId: club.id, divisionId: div.id, name: club.name, short: club.short, colors: club.colors, division: div.name, legends: (CLUB_POOLS[club.id] || []).length });
  }
  return offers;
}

const findClub = (clubId) => {
  for (const [divId, clubs] of Object.entries(CLUBS_BY_DIVISION)) {
    const c = clubs.find((x) => x.id === clubId);
    if (c) return { club: c, divisionId: divId };
  }
  return null;
};

// gm: the GM's country (nation code), style and GM card ({ id, rarity }, engine/gmTraits.js).
export function newClubState(seed = 12345, { clubId = USER_CLUB.id, gmName = 'You', nation = null, style = null, trait = null } = {}) {
  const found = findClub(clubId) || findClub(USER_CLUB.id);
  const base = { id: found.club.id, name: found.club.name, short: found.club.short, colors: found.club.colors };
  // A random Uncommon, Rare or Epic head coach (never Common, never a Legend).
  const coaches = structuredClone(USER_COACHES);
  const pool = COACH_CARDS.filter((c) => ['uncommon', 'rare', 'epic'].includes(c.rarity));
  if (pool.length) coaches.coach = { ...structuredClone(makeRng(seed + 77).pick(pool)), role: 'coach' };
  const { squad, lineup, bench } = startingSquad(base.id, found.divisionId, coaches.coach.formation, seed);
  const state = {
    version: SAVE_VERSION,
    gmName,
    club: clubInfo(base, found.divisionId),
    coins: 300,
    squad,
    lineup,
    bench,
    coaches,
    inventory: { boosts: { ...START_INVENTORY }, packs: ['bronze'], offseason: [], club: [], clubPacks: [] },
    clubEffects: [], // temporary club cards in play: { id, type, name, icon, text, gamesLeft, kind, value, homeOnly }
    facilities: fullFacilities({ stadium: 1, merch: 0, training: 1, academy: 0 }),
    cohesion: 50,
    lastLineup: [...lineup],
    activeEvent: null,
    seasonCard: null, // the season card picked for this season ({ type, rarity }); it is the active event
    seasonDeal: null, // end of season: { year, hand: [{ type, rarity }], redraws } (see dealSeasonCards)
    perks: { shape: 0 },
    cardPlays: 0, // management cards played this season (see cardPlayLimit)
    loads: {}, // time on the field per player (see teamShape)
    record: { w: 0, d: 0, l: 0, gf: 0, ga: 0 },
    history: [],
    playerStats: {},
    seasonStats: {},
    stats: newStats(1), // live stats book, every game in the world (engine/statsbook.js)
    archive: [], // one entry per finished season, every league and cup (engine/history.js)
    records: null, // all-time player records folded from the archive
    careerLog: [], // your seasons: club, league, finish, record, trophies, leaders
    hallOfFame: [],
    album: squad.filter((c) => POOL_BY_ID[c.id]).map((c) => c.id),
    trophies: [],
    phase: 'season', // season → seasonEnd → offseason → season
    market: null, // the Transfer Market, open all year: { offers, round, fresh, kind }
    pendingOpen: null,
    nextUid: 1,
    world: null,
    season: null,
    lastSeason: null,
  };
  state.world = buildWorld(CLUBS_BY_DIVISION, CLUB_POOLS, POOL_BY_ID, ownedIds(state), seed + 3);
  state.world.clubs[state.club.id].keyPlayers = [];
  state.stadium = newStadium(state.world, state.club.id, state.facilities.stadium);
  state.facilities.stadium = partsLevelOf(state);
  state.fans = initialFans(state.world, state.club.id, 1);
  ensureGms(state.world, seed + 5, 1, state.club.id);
  state.gm = { nation, style, trait, reputation: START_REPUTATION, confidence: { ...START_CONFIDENCE }, objective: null, missedInRow: 0, sacked: false, offers: [], review: null, career: [{ clubId: state.club.id, name: state.club.name, from: 1, to: null }], contract: newContract(1, state.club.level) };
  pushInbox(state, 'career', `Welcome to ${state.club.name}`, `The owners hand you the keys: a ${state.gm.contract.until - state.gm.contract.from + 1}-season contract. Your coach is ${state.coaches.coach.name}. Good luck.`);
  state.qualification = qualifiers(tablesByStrength(state.world));
  state.season = newSeason(state, 1, seed);
  state.market = makeMarket(state, makeRng(seed + 77), 'season');
  setObjective(state);
  initialDealsInto(state, seed + 91); // the club's kit, sponsor and TV deals for season 1
  state.fansStart = fanCount(state);
  const ceo = ceoWelcome(state, state.world.clubs[state.club.id], state.gm.objective, seasonYear(1));
  pushInbox(state, 'board', ceo.title, ceo.body);
  return state;
}

// ---------------------------------------------------------------------------
// The season calendar: league matchdays plus cup, continental and Club World Cup rounds.

export function newSeason(state, year, seed) {
  state.world.year = year; // generic players' names and form are fixed per season (engine/aiTeam.js)
  const season = createSeason({ year, world: state.world, seed });
  season.slot = 0;
  season.comps = createCompetitions(state.world, state.qualification, seed + 5);
  season.intl = newSeasonIntl(state, year, seed + 31, POOL_BY_ID); // national teams: qualifiers and the summer tournament
  return advanceToUser({ ...state, season }, seed + 9).season;
}

// How strong the user's starting 7 is, on the same scale as AI club strength.
export function userStrength(state) {
  const formation = state.coaches.coach?.formation || '2-2-2';
  return squadStrength(state.lineup.map((id) => state.squad.find((c) => c.id === id)), formation);
}

function setObjective(state) {
  if (!state.gm) return;
  state.gm.objective = boardObjective(state.world, state.club.divisionId, state.club.id, userStrength(state));
}

// Plays every round the user isn't part of, stopping at the user's next game (or the end).
function advanceToUser(state, seed) {
  const next = { ...state, season: structuredClone(state.season) };
  const rng = makeRng(seed);
  let { season } = next;
  while (season.slot < CALENDAR.length) {
    const slot = CALENDAR[season.slot];
    if (slot === 'L' && state.mode === 'nation') {
      // No club of your own: the whole matchday plays itself.
      const slotNow = season.slot;
      season = playMatchday(season, next.world, null, POOL_BY_ID, rng.int(1, 2 ** 30), next.stats, null);
      season.slot = slotNow + 1;
      next.season = season;
      continue;
    }
    if (slot === 'L') break;
    if (isIntlSlot(slot)) {
      if (playIntlSlot(next, slot, rng, POOL_BY_ID)) break; // your national team plays
      season.slot += 1;
      continue;
    }
    const entries = prepareSlot(season.comps, slot, next.world, rng.int(1, 2 ** 30));
    if (entries.some((e) => involves(e, next.club.id))) break;
    for (const e of entries) {
      const r = quickKnockout(rng, next.world, e, quickResult, POOL_BY_ID);
      recordGame(season.comps, e, r.score, r.pens);
      recordStats(next.stats, { world: next.world, poolById: POOL_BY_ID, comp: compKey(e), homeId: e.game.home, awayId: e.game.away, score: r.score, goals: r.goals, userClubId: next.club.id });
    }
    season.slot += 1;
  }
  return next;
}

// The user's next game: { slot, competition, label, homeId, awayId, isHome, neutral, knockout }
export function nextUserGame(state) {
  const { season } = state;
  if (!season || state.phase !== 'season' || season.slot >= CALENDAR.length) return null;
  const slot = CALENDAR[season.slot];
  if (slot === 'L') {
    const fx = userFixture(season, state.club.divisionId, state.club.id);
    if (!fx) return null;
    return { slot, competition: 'league', label: `League · Matchday ${season.matchday + 1}`, homeId: fx.home, awayId: fx.away, isHome: fx.isHome, neutral: false, knockout: false, opponentId: fx.opponentId };
  }
  if (isIntlSlot(slot)) return nationalFixture(state, slot, POOL_BY_ID);
  const comps = structuredClone(season.comps);
  const entry = prepareSlot(comps, slot, state.world, 1).find((e) => involves(e, state.club.id));
  if (!entry) return null;
  const isHome = entry.game.home === state.club.id;
  return {
    slot, competition: entry.competition, label: entry.label, homeId: entry.game.home, awayId: entry.game.away,
    isHome: isHome && !entry.neutral, neutral: entry.neutral, knockout: entry.knockout, opponentId: isHome ? entry.game.away : entry.game.home,
  };
}

function clubInfo(club, divisionId) {
  const div = DIVISION_BY_ID[divisionId];
  return { ...club, divisionId, level: div.level, division: div.name };
}

export const ownedIds = (state) => [...state.squad.map((c) => c.id), state.coaches.coach?.id, state.coaches.assistant?.id].filter(Boolean);

// ---------------------------------------------------------------------------
// Match setup and effects

const gmTrait = (state) => state.gm?.trait || null;

export function effectiveCohesion(state) {
  const changed = state.lineup.filter((id) => !state.lastLineup.includes(id)).length;
  return clamp(state.cohesion - Math.round(changed * 10 * changeCostFactor(gmTrait(state))), cohesionFloor(state), 100);
}

function cohesionFloor(state) {
  return state.activeEvent?.type === 'tacticalContinuity' ? cardValue('tacticalContinuity', state.activeEvent.rarity) : 0;
}

// Team shape from time on the field. Each player's load is his share of the available
// minutes over roughly the last 8 matches (moving average). Leaning on the same players
// (loads near 100%) lowers shape; spreading minutes keeps it high. No injuries, no
// per-player tiredness: one team number. Sports Science adds to it for a season.
const LOAD_KEEP = 0.75; // each match keeps 75% of the old load: ≈ 8-match memory
// Tuned for 12-card squads (v1.9): the same 7 every match settles near 57 (Tired); rotating
// one player a match stays near 81 (OK), two a match near 87 (Fresh).
const LOAD_FREE = 0.55; // up to 55% of the minutes costs nothing
const LOAD_COST = 15; // shape lost per 100% of overload
export const SHAPE_LABELS = [[85, 'Fresh'], [65, 'OK'], [45, 'Tired'], [0, 'Exhausted']];
export const loadOf = (state, id) => state.loads?.[id] ?? 0.5;
export function teamShape(state) {
  let over = 0;
  for (const c of state.squad) over += Math.max(0, loadOf(state, c.id) - LOAD_FREE) * (c.pos === 'GK' ? 0.3 : 1);
  const extra = shapeBonus(gmTrait(state)) + (state.activeEvent?.type === 'sportsScience' ? cardValue('sportsScience', state.activeEvent.rarity) : 0);
  return Math.round(clamp(100 - over * LOAD_COST + (state.perks?.shape || 0) + SPA_SHAPE[lvl(state, 'spa')] + effectSum(state, 'shape') + extra, 30, 100));
}
export const shapeLabel = (v) => SHAPE_LABELS.find(([min]) => v >= min)[1];
// Shape in the match: starting stamina, and a small penalty when Tired or Exhausted.
export const shapeStamina = (v) => Math.round(75 + 0.25 * v);
export const shapePenalty = (v) => (v < 65 ? -(65 - v) * 0.002 : 0);

export function cohesionBonus(state) {
  return (effectiveCohesion(state) / 100) * COHESION_MAX_BONUS[lvl(state, 'training')];
}

export function seasonMods(state) {
  const mods = { all: cohesionBonus(state) + shapePenalty(teamShape(state)), home: ticketOf(state).home + homeStatBonus(state), comeback: 0, drain: GYM_DRAIN[lvl(state, 'gym')] / 100 + drainBonus(gmTrait(state)), finishing: 0, underdog: 0, cup: 0, continental: 0 };
  const ev = state.activeEvent;
  if (!ev) return mods;
  const v = cardValue(ev.type, ev.rarity);
  switch (ev.type) {
    case 'fortressSeason': mods.home += v / 100; break;
    case 'indomitableSpirit': mods.comeback = v / 100; break;
    case 'underdogMentality': mods.underdog = v / 100; break;
    case 'shootingDrills': mods.finishing = v / 100; break;
    case 'fitnessProgram': mods.drain += v / 100; break;
    case 'cupRun': mods.cup = v / 100; break;
    case 'continentalNights': mods.continental = v / 100; break;
    case 'preseasonCamp':
      if (state.season && state.season.matchday < v) mods.all += OFFSEASON_CARDS.preseasonCamp.bonus[tierIndex(ev.rarity)] / 100;
      break;
    default: break;
  }
  return mods;
}

export function buildUserTeam(state, loadout, isHome) {
  const { club } = state;
  return {
    id: club.id,
    name: club.name,
    short: club.short,
    colors: club.colors,
    formation: state.coaches.coach?.formation || '2-2-2',
    players: state.squad,
    lineup: state.lineup,
    bench: state.bench,
    coach: state.coaches.coach,
    assistant: state.coaches.assistant,
    loadout,
    isAI: false,
    isHome,
    mods: seasonMods(state),
    tactics: state.tactics,
    startStamina: shapeStamina(teamShape(state)),
    gradeUp: effectSum(state, 'grade') > 0 ? 1 : 0, // Analyst Report: tactics grade one step better
    eventName: state.activeEvent ? OFFSEASON_CARDS[state.activeEvent.type].name : null,
    gm: gmMatchEffects(state),
  };
}

// What the GM card changes inside a match (engine/match.js reads input.gm).
export function gmMatchEffects(state) {
  const t = gmTrait(state);
  return { cover: adviceCover(t), coachCut: coachDistanceCut(t), extraSkills: extraSkills(t), skillPower: skillPower(t) };
}

// Popularity: rarity and stars, plus fame earned with goals, awards and trophies.
export function cardPopularity(card) {
  return Math.round(((RARITIES[card.rarity]?.popularity || 0) * (1 + 0.25 * (card.stars || 0)) + (card.fame || 0)) * 10) / 10;
}

export function squadPopularity(state) {
  return state.squad.reduce((sum, c) => sum + cardPopularity(c), 0);
}

const FAME_CAP = 10;
const addFame = (card, v) => { card.fame = Math.min(FAME_CAP, Math.round(((card.fame || 0) + v) * 100) / 100); };

// Money in and out this season, for the Club screen.
function track(state, kind, category, coins) {
  if (!coins) return;
  state.finance = state.finance || { income: {}, spent: {} };
  const book = state.finance[kind];
  book[category] = (book[category] || 0) + coins;
}

const INCOME_CATEGORY = (label) => (
  label === 'Money Man bonus' ? 'GM card' : label.startsWith('Home gate') ? 'Gate' : label.startsWith('Merchandise') ? 'Merchandise' : label.startsWith('Sponsor') || label === 'Shirt sponsor' ? 'Sponsor'
    : label.startsWith('Hospitality') ? 'Hospitality' : label.startsWith('Club store') ? 'Store'
    : ['Trophy prize', 'Finalist prize', 'Qualified for the group stage'].includes(label) ? 'Prizes' : 'Results'
);

// Card wear: a season has 18 league games since v1.9 (14 before), so every 5th appearance is
// free (4 of 5 cost a match) and careers last about as many seasons as they did.
const FREE_EVERY = 5;
function wear(card) {
  card.wearApps = (card.wearApps || 0) + 1;
  if (card.wearApps % FREE_EVERY !== 0) card.matchesLeft -= 1;
}

// Prize money per result in each competition (league and cup scale with the division).
// v1.9: league and cup rates cut by about a quarter for the longer season (18 league games plus
// preliminary cup rounds), so a season pays roughly what it did with 14.
const RESULT_COINS = {
  // v2.3: league and cup about 5% lower (45/20/8 and 65/20/8 before): the TV deal pays per game.
  league: { win: 43, draw: 19, loss: 7.5, scaled: true },
  cup: { win: 62, draw: 19, loss: 7.5, scaled: true },
  continental: { win: 100, draw: 40, loss: 20, scaled: false },
  cwc: { win: 150, draw: 60, loss: 30, scaled: false },
  // v2.3: super cups pay like a cup game; the second continental trophy under half of the first.
  supercup: { win: 65, draw: 20, loss: 8, scaled: true },
  continental2: { win: 45, draw: 18, loss: 10, scaled: false },
  contsuper: { win: 100, draw: 40, loss: 20, scaled: false },
};

// Trophy prize and reward pack per competition (cup and super cup scale with the division).
const TROPHY_PRIZE = {
  cup: { coins: 400, scaled: true, pack: 'silver' },
  supercup: { coins: 80, scaled: true, pack: 'bronze' },
  continental: { coins: 1500, pack: 'elite' },
  continental2: { coins: 600, pack: 'gold' },
  contsuper: { coins: 300, pack: 'gold' },
  cwc: { coins: 2500, pack: 'elite' },
};
const FINALIST_PRIZE = { continental: 500, continental2: 200 };
const QUALIFYING_PRIZE = { continental: 150, continental2: 75 };

// Business income per match, scaled for the longer v1.9 season.
const MATCH_PACE = 0.8;
// Merchandise per match: popularity × the merchandise line × this (0.3 before the v2.3 kit deal).
export const MERCH_SHARE = 0.15;

// Income from the business areas (data/facilities.js), per match at today's levels.
// homeOnly items are paid at home games only. Labels match the season finance categories.
// ctx ({ derby, competition }) is the home game being paid; without it, a normal league game.
export function businessIncome(state, ctx = {}) {
  const m = mult(state);
  const f = (k) => lvl(state, k);
  // v2.3: replica shirts are the kit deal's (state/deals.js); the rest of the range stays here.
  let merch = squadPopularity(state) * MERCH_MULT[f('merch')] * MERCH_SHARE;
  if (state.activeEvent?.type === 'marketingTour') merch *= cardValue('marketingTour', state.activeEvent.rarity) / 100;
  const ticket = ticketOf(state); // ticket prices: price per fan, demand, hospitality
  // v2.3: the gate is the crowd x the price per fan (state/stadium.js).
  const day = matchdayOf(state, ctx);
  const gate = Math.round(day.gate);
  const items = [
    { area: 'stadium', label: `Home gate · ${day.attendance.toLocaleString('en')} / ${day.capacity.toLocaleString('en')} fans${day.soldOut ? ' (sold out)' : ''}`, coins: gate, homeOnly: true, crowd: day },
    { area: 'hospitality', label: `Hospitality (L${f('hospitality')})`, coins: Math.round(HOSPITALITY_INCOME[f('hospitality')] * m * ticket.hospitality), homeOnly: true },
    { area: 'store', label: `Club store (L${f('store')})`, coins: Math.round(STORE_INCOME[f('store')] * m) },
    { area: 'merch', label: `Merchandise (L${f('merch')})`, coins: Math.round(merch) },
  ];
  // Temporary club cards: extra gate (High Season, Ticket Promo) and merchandise (Viral Merchandise).
  for (const e of state.clubEffects || []) {
    if (e.kind === 'gate') items.push({ area: null, label: `Home gate · ${e.name} ×${e.value}`, coins: Math.round(gate * (e.value - 1)), homeOnly: true });
    if (e.kind === 'promo') items.push({ area: null, label: `Home gate · ${e.name} +${e.value}%`, coins: Math.round((gate * e.value) / 100), homeOnly: true });
    if (e.kind === 'merch') items.push({ area: null, label: `Merchandise · ${e.name} +${e.value}%`, coins: Math.round((merch * e.value) / 100) });
  }
  // v1.9: 18 league games a season (14 before): each match pays a little less.
  for (const it of items) it.coins = Math.round(it.coins * MATCH_PACE);
  if (state.perks?.shirtSponsor) items.push({ area: null, label: 'Shirt sponsor', coins: state.perks.shirtSponsor }); // older saves
  return items;
}

export function matchRewards(state, match, userSide, game = { competition: 'league' }) {
  const m = mult(state);
  const own = match.score[userSide];
  const conceded = match.score[1 - userSide];
  const winner = match.result.winner;
  const pay = RESULT_COINS[game.competition] || RESULT_COINS.league;
  const k = pay.scaled ? m : 1;
  const items = [];
  const lostOnPens = match.result.shootout && winner !== userSide;
  if (winner === userSide) items.push({ label: match.result.shootout ? 'Win on penalties' : 'Win', coins: Math.round(pay.win * k) });
  else if (winner === null) items.push({ label: 'Draw', coins: Math.round(pay.draw * k) });
  else items.push({ label: lostOnPens ? 'Lost on penalties' : 'Defeat', coins: Math.round(pay.loss * k) });
  if (conceded === 0) items.push({ label: 'Clean sheet', coins: Math.round(15 * m) });
  if (own >= 3) items.push({ label: '3+ goals', coins: Math.round(15 * m) });
  const derbyGame = isDerby(state.club.id, match.teams[1 - userSide].id);
  for (const it of businessIncome(state, { derby: derbyGame, competition: game.competition })) if (it.coins > 0 && (!it.homeOnly || match.teams[userSide].isHome)) items.push({ label: it.label, coins: it.coins });
  // v2.3 deals: sponsor per win and signing bonus, kit and TV instalments, TV per game.
  items.push(...dealMatchItems(state, { won: winner === userSide, isHome: !!match.teams[userSide].isHome && !game.neutral, competition: game.competition || 'league' }));
  // Super cups are a single match: it is the final.
  const final = game.label?.endsWith('Final') || game.competition === 'supercup' || game.competition === 'contsuper';
  if (game.competition === 'cup' && state.activeEvent?.type === 'cupRun') items[0].coins = Math.round(items[0].coins * 1.5);
  if (winner === userSide && final) {
    const prize = TROPHY_PRIZE[game.competition];
    if (prize) items.push({ label: 'Trophy prize', coins: Math.round(prize.coins * (prize.scaled ? m : 1) * (game.competition === 'cup' && state.activeEvent?.type === 'cupRun' ? 1.5 : 1)) });
  } else if (final && FINALIST_PRIZE[game.competition]) items.push({ label: 'Finalist prize', coins: FINALIST_PRIZE[game.competition] });
  if (game.label?.endsWith('Qualifying') && winner === userSide && QUALIFYING_PRIZE[game.competition]) items.push({ label: 'Qualified for the group stage', coins: QUALIFYING_PRIZE[game.competition] });
  // Derby day: double revenue from the game itself (trophy prizes aside).
  const oppId = match.teams[1 - userSide].id;
  if (isDerby(state.club.id, oppId)) {
    const base = items.filter((i) => !i.deal && !/prize|Qualified|bonus/i.test(i.label)).reduce((s, i) => s + i.coins, 0);
    items.push({ label: `Derby day · ${derbyName(state.club.id, oppId)}`, coins: base });
  }
  items.push(...bonusIncome(state, items, match.teams[userSide].isHome));
  return { items, total: items.reduce((s, i) => s + i.coins, 0) };
}

// Season card and GM card extras on top of a match's income. They stack with the v2.2 business
// choices: Packed House is a % of the ticket-priced gate, Sponsor's Favourite is paid on top of
// the sponsor contract, and Money Man takes its % of everything, sponsor bonuses included.
function bonusIncome(state, items, isHome) {
  const out = [];
  const ev = state.activeEvent;
  const biz = (area) => businessIncome(state).find((i) => i.area === area)?.coins || 0;
  if (ev?.type === 'sponsorsFavourite') out.push({ label: "Sponsor bonus (Sponsor's Favourite)", coins: Math.round(cardValue(ev.type, ev.rarity) * mult(state)) });
  if (ev?.type === 'packedHouse' && isHome) out.push({ label: 'Home gate bonus (Packed House)', coins: Math.round(biz('stadium') * cardValue(ev.type, ev.rarity) / 100) });
  const money = revenueBonus(gmTrait(state));
  if (money) out.push({ label: 'Money Man bonus', coins: Math.round([...items, ...out].reduce((s, i) => s + i.coins, 0) * money) });
  return out.filter((i) => i.coins > 0);
}

// Applies a finished league match: coins, record, stats, wear, retirements, cohesion, table.
export function applyMatch(state, match, userSide, opponent, rewards, seed, game = null) {
  const next = structuredClone(state);
  const team = match.teams[userSide];
  const own = match.score[userSide];
  const conceded = match.score[1 - userSide];
  const winner = match.result.winner;

  next.coins += rewards.total;
  for (const item of rewards.items) track(next, 'income', item.cat || INCOME_CATEGORY(item.label), item.coins);
  if (winner === userSide) next.record.w += 1;
  else if (winner === null) next.record.d += 1;
  else next.record.l += 1;
  next.record.gf += own;
  next.record.ga += conceded;

  // Played at least one boost? One free random boost card replaces it (only one, however many you played).
  let boostReward = null;
  if (team.boostsUsed.length > 0) {
    boostReward = drawBoost(makeRng(seed + 101));
  }
  for (const boostId of team.boostsUsed) {
    next.inventory.boosts[boostId] = Math.max(0, (next.inventory.boosts[boostId] || 0) - 1);
  }

  // Cohesion
  const gain = COHESION_GAIN[lvl(next, 'training')] + cohesionGainBonus(gmTrait(next));
  next.cohesion = clamp(effectiveCohesion(state) + gain, cohesionFloor(state), 100);
  next.lastLineup = [...state.lineup];
  // Time on the field: share of this match's minutes for every squad player.
  next.loads = { ...(next.loads || {}) };
  for (const c of next.squad) {
    const p = team.players[c.id];
    const share = p && p.enteredAt !== null ? Math.min(1, ((p.leftAt ?? 90) - p.enteredAt) / 90) : 0;
    next.loads[c.id] = Math.round((loadOf(next, c.id) * LOAD_KEEP + share * (1 - LOAD_KEEP)) * 1000) / 1000;
  }

  const appeared = match.result.appeared[userSide];
  const motmId = match.result.motm?.side === userSide ? match.result.motm.playerId : null;
  const retired = [];
  for (const id of appeared) {
    const p = team.players[id];
    const cleanSheet = p.card.pos === 'GK' && conceded === 0 && (p.minutes ?? 90) >= 45;
    next.seasonStats = next.seasonStats || {};
    for (const book of [next.playerStats, next.seasonStats]) {
      const s = book[id] || { apps: 0, goals: 0, assists: 0, motm: 0, ratingSum: 0, cs: 0 };
      s.name = p.card.name;
      s.pos = p.card.pos;
      s.rarity = p.card.rarity;
      s.apps += 1;
      s.goals += p.goals;
      s.assists += p.assists;
      s.ratingSum += p.rating || 6;
      s.cs = (s.cs || 0) + (cleanSheet ? 1 : 0);
      if (id === motmId) s.motm += 1;
      book[id] = s;
    }
    const card = next.squad.find((c) => c.id === id);
    if (card) addFame(card, p.goals * 0.15 + p.assists * 0.05 + (id === motmId ? 0.4 : 0));
    if (card && card.matchesLeft != null) {
      wear(card);
      if (card.matchesLeft <= 0) retired.push(card);
    }
  }

  const rng = makeRng(seed);
  for (const card of retired) {
    next.hallOfFame.push({ card, stats: next.playerStats[card.id], season: next.season?.year });
    logMove(next, card.id, next.club.id, null, 'x');
    if (next.world) next.world.resting = { ...(next.world.resting || {}), [card.id]: 3 };
    const replacement = academyPlayer(next, rng, card.pos);
    replaceInSquad(next, card.id, replacement);
  }

  const retiredCoaches = [];
  for (const role of ['coach', 'assistant']) {
    const coach = next.coaches[role];
    if (coach?.matchesLeft != null) {
      wear(coach);
      if (coach.matchesLeft <= 0) {
        retiredCoaches.push(coach);
        next.hallOfFame.push({ card: coach, stats: null, season: next.season?.year });
        next.coaches[role] = genericCoach(next, role);
      }
    }
  }
  if (retiredCoaches.some((c) => c.role === 'coach' || c === state.coaches.coach)) {
    next.lineup = autoArrange(next.lineup.map((id) => next.squad.find((c) => c.id === id)), next.coaches.coach.formation);
  }

  next.history.unshift({
    opponentId: opponent.id,
    opponent: opponent.name,
    comp: compRefOf(game?.competition || 'league', next.club.divisionId),
    derby: isDerby(next.club.id, opponent.id),
    opponentShort: opponent.short,
    score: [own, conceded],
    shootout: null,
    outcome: winner === userSide ? 'W' : winner === null ? 'D' : 'L',
    competition: !game || game.competition === 'league' ? `MD ${(next.season?.matchday ?? 0) + 1}` : game.label.split(' · ')[0],
    venue: team.isHome ? 'H' : 'A',
  });
  next.history = next.history.slice(0, 30);

  // Record the result, play everyone else's games in this round, then move to the user's next game.
  if (next.season) {
    const [homeId, awayId] = userSide === 0 ? [team.id, match.teams[1].id] : [match.teams[0].id, team.id];
    const slot = CALENDAR[next.season.slot];
    next.stats = next.stats || newStats(next.season.year);
    // Your game in the live stats book, with the real ratings and clean sheets.
    const lines = match.result.appeared[userSide].map((id) => {
      const p = team.players[id];
      return { id, name: p.card.name, pos: p.card.pos, goals: p.goals, rating: p.rating || 6, cs: p.card.pos === 'GK' && conceded === 0 && (p.minutes ?? 90) >= 45, motm: id === motmId };
    });
    const statsArgs = { world: next.world, poolById: POOL_BY_ID, homeId, awayId, score: match.score, goals: goalsFromMatch(match), detail: { side: userSide, lines }, motmId: match.result.motm?.playerId || null, userClubId: next.club.id, userName: next.coaches.coach?.name || next.gmName || 'You' };
    if (slot === 'L') {
      advanceConstructionInto(next); // building works: one league matchday of work
      recordStats(next.stats, { ...statsArgs, comp: `L:${next.club.divisionId}` });
      const userGame = { divisionId: next.club.divisionId, homeId, awayId, score: match.score, goals: goalsFromMatch(match) };
      next.season = playMatchday(next.season, next.world, userGame, POOL_BY_ID, seed + 7, next.stats, next.club.id);
    } else {
      const rng = makeRng(seed + 7);
      const entries = prepareSlot(next.season.comps, slot, next.world, 1);
      for (const e of entries) {
        if (involves(e, next.club.id)) {
          const pens = match.shootout ? [...match.shootout.score] : null;
          recordGame(next.season.comps, e, match.score, pens);
          recordStats(next.stats, { ...statsArgs, comp: compKey(e) });
          const trophy = awardTrophy(next, e);
          // The Champions screen: the trophy and everything it pays (ui/Champions.jsx).
          if (trophy) next.celebration = {
            title: trophy.competition, club: next.club.name, year: next.season.year, packs: [...trophy.packs],
            coins: rewards.items.filter((i) => i.label === 'Trophy prize').reduce((t, i) => t + i.coins, 0), fame: trophy.fame ?? 1.5,
          };
        } else {
          const r = quickKnockout(rng, next.world, e, quickResult, POOL_BY_ID);
          recordGame(next.season.comps, e, r.score, r.pens);
          recordStats(next.stats, { world: next.world, poolById: POOL_BY_ID, comp: compKey(e), homeId: e.game.home, awayId: e.game.away, score: r.score, goals: r.goals, userClubId: next.club.id });
        }
      }
    }
    next.season.slot += 1;
    const advanced = advanceToUser(next, seed + 13);
    next.season = advanced.season;
    if (next.season.slot >= CALENDAR.length) next.phase = 'seasonEnd';
  }
  if (boostReward) next.inventory.boosts[boostReward] = (next.inventory.boosts[boostReward] || 0) + 1;
  refreshMarket(next, seed + 17);
  if (next.gm && next.season) {
    const competition = game?.competition || 'league';
    const pos = standings(next.season, next.club.divisionId).findIndex((r) => r.id === next.club.id) + 1;
    const trophyNow = (next.season.userTrophies || []).length > (state.season?.userTrophies || []).length;
    const moodBefore = { ...(next.gm.confidence || {}) };
    next.gm.confidence = scaleConfidence(moodBefore, matchConfidence(next.gm.confidence, {
      outcome: winner === userSide ? 'W' : winner === null ? 'D' : 'L', gf: own, ga: conceded, competition, pos,
      derby: isDerby(next.club.id, opponent.id),
      styleDist: styleDistance(normalizeTactics(state.tactics), clubIdentity(next.world.clubs[next.club.id])),
      target: next.gm.objective?.target, eliminated: !!game?.knockout && winner !== userSide && !trophyNow, trophy: trophyNow, level: next.club.level,
    }), gmTrait(next));
    const outcome = winner === userSide ? 'W' : winner === null ? 'D' : 'L';
    ticketMoodInto(next, team.isHome, outcome); // ticket prices and screens: the fans react after a home game
    moodNews(moodBefore, next.gm.confidence, next);
    // v2.3 fans: the crowd at home games, and the fan base grows (or shrinks) with results.
    if (team.isHome) {
      const day = matchdayOf(state, { derby: isDerby(next.club.id, opponent.id), competition });
      recordCrowdInto(next, { opponent: opponent.short || opponent.name, attendance: day.attendance, capacity: day.capacity, soldOut: day.soldOut, gate: Math.round(day.gate * MATCH_PACE), competition, md: next.history[0]?.competition });
    }
    fanMatchInto(next, { outcome, competition, derby: isDerby(next.club.id, opponent.id), trophy: trophyNow ? competition : null });
    if (isDerby(next.club.id, opponent.id)) {
      const w = winner === userSide; const d = winner === null;
      pushInbox(next, 'match', w ? `Derby won: ${own}–${conceded} against ${opponent.name}` : d ? `Derby draw with ${opponent.name}` : `Derby lost to ${opponent.name}`,
        w ? 'The city is yours this week. The fans will remember this one.' : d ? 'Honours even. Nobody is happy, nobody is sad.' : 'A painful afternoon. The fans expect a reaction next time.');
    }
  }
  tickClubEffects(next, team.isHome);
  for (const c of [...retired, ...retiredCoaches]) pushInbox(next, 'squad', `${c.name} retires`, `${c.name} has played his last match and joins your Hall of Fame.`);
  return { state: next, retired: [...retired, ...retiredCoaches], boostReward };
}

// Leaving a club: it keeps the named cards you leave behind. Mutates `next`.
function leaveClubInto(next, carriedPlayers = [], toClubId = null) {
  const oldId = next.club.id;
  const world = next.world;
  const leftNamed = next.squad.filter((c) => POOL_BY_ID[c.id] && !carriedPlayers.includes(c.id));
  const oldDiv = DIVISION_BY_ID[world.clubs[oldId].divisionId];
  world.clubs[oldId].keyPlayers = leftNamed.sort((a, b) => overall(b) - overall(a)).slice(0, namedCap(oldId, oldDiv)).map((c) => c.id);
  for (const c of leftNamed) world.cardLeft[c.id] = c.matchesLeft ?? 150;
  for (const c of next.squad) {
    if (carriedPlayers.includes(c.id)) logMove(next, c.id, oldId, toClubId, 'c');
    else if (!world.clubs[oldId].keyPlayers.includes(c.id)) logMove(next, c.id, oldId, null, 'r');
  }
  world.clubs[oldId].strength = clubStrength(world.clubs[oldId], POOL_BY_ID);
}

// ---------------------------------------------------------------------------
// National-team careers (v2.5): a club or a national team, never both. Without a club, the
// world plays itself between your national games; summers bring club and federation offers.

// Take a federation's offer (summer only): you leave your club, which keeps its players.
export function takeNationalJob(state, code) {
  if (state.phase !== 'offseason' || state.pendingOpen || state.pendingPick || !(state.nationOffers || []).includes(code)) return state;
  let next = structuredClone(state);
  if (next.mode !== 'nation') {
    leaveClubInto(next);
    next.lastClub = { id: next.club.id, name: next.club.name, divisionId: next.club.divisionId };
    next.squad = []; next.lineup = []; next.bench = []; next.lastLineup = [];
    next.construction = []; next.clubEffects = [];
    pushInbox(next, 'career', `You leave ${next.club.name}`, `The owners wish you well. ${next.club.name} keep the players you leave behind.`);
  } else endNationalJobInto(next);
  next = acceptNationalJob(next, code);
  const last = next.gm.career[next.gm.career.length - 1];
  if (last && !last.to) last.to = next.season.year;
  next.gm.career.push({ clubId: null, nation: code, name: nationName(code), from: next.season.year + 1, to: null });
  next.gm.offers = [];
  next.gm.sacked = false;
  next.gm.outOfContract = false;
  next.mode = 'nation';
  const n = NATIONAL_TEAMS[code];
  next.club = { id: nationTeamId(code), name: nationName(code), short: code, colors: n.colors, divisionId: next.lastClub.divisionId, level: 1, division: 'National team', national: true };
  return next;
}

// The season's end without a club: the world's end of season, your national team's review,
// and offers from clubs and federations.
function closeNationSeason(state, seed) {
  const next = structuredClone(state);
  closeWorldInto(state, next, seed, { userClub: false });
  const nat = nationalSeasonItems(state);
  const rec = state.nationJob?.record;
  const before = next.gm.reputation;
  const items = [...nat.items];
  // A year of results: winning most games builds a name; losing nearly all of them dents it.
  if (rec && rec.p >= 4) {
    const share = rec.w / rec.p;
    if (share >= 0.5) items.push({ label: `${rec.w} wins in ${rec.p} games`, value: Math.max(1, Math.round(3 * (1 - before / 150))) });
    else if (share < 0.2) items.push({ label: `${rec.w} wins in ${rec.p} games`, value: -1 });
  }
  next.gm.reputation = applyReputation(before, items);
  next.gm.review = { season: state.season.year, objective: null, position: null, verdict: 'met', items, before, after: next.gm.reputation, sacked: false, national: state.nationJob?.code };
  for (const line of nat.lines) pushInbox(next, 'career', 'National team', line);
  pushInbox(next, 'board', `${seasonYear(state.season.year)} review`, `${nat.lines.join(' ') || 'A quiet year.'} Reputation ${before} → ${next.gm.reputation}.`);
  next.gm.searched = false;
  next.gm.offers = next.lastClub ? jobOffers(next.world, { reputation: next.gm.reputation, currentClubId: next.lastClub.id, good: true, seed: seed + 41 }) : [];
  next.nationOffers = nationalOffers(next, seed + 43);
  if (next.gm.offers.length || next.nationOffers.length) pushInbox(next, 'career', 'Offers this summer', 'Clubs and federations have called. See Career → Offers and National team.');
  const recLine = rec && rec.p ? [`${nationName(state.nationJob.code)}: ${rec.p} games, ${rec.w} won, ${rec.d} drawn, ${rec.l} lost (${rec.gf}–${rec.ga}).`] : [];
  next.seasonReview = { national: true, year: state.season.year, nation: state.nationJob?.code, record: rec ? { ...rec } : null, lines: [...recLine, ...nat.lines] };
  next.phase = 'offseason';
  return next;
}

function startNationSeason(state, seed) {
  const next = structuredClone(state);
  next.season = newSeason(next, state.season.year + 1, seed);
  next.phase = next.season.slot >= CALENDAR.length ? 'seasonEnd' : 'season';
  next.gm.offers = [];
  next.nationOffers = [];
  next.record = { w: 0, d: 0, l: 0, gf: 0, ga: 0 };
  next.seasonStats = {};
  return next;
}

// Your national team's game: the engine match (or a quick sim with match = null), then the
// season moves on to your next game.
export function applyNationalMatch(state, match, userSide, seed) {
  const fx = nextUserGame(state);
  if (!fx?.national) return state;
  const next = recordNationalSlot(state, { match, userSide }, seed, POOL_BY_ID);
  next.season.slot += 1;
  next.season = advanceToUser(next, seed + 13).season;
  if (next.season.slot >= CALENDAR.length) next.phase = 'seasonEnd';
  return next;
}
export const simNationalGame = (state, seed) => applyNationalMatch(state, null, 0, seed);

// Silverware: cup, continental and Club World Cup wins go in the cabinet with a reward pack.
function awardTrophy(next, entry) {
  const comps = next.season.comps;
  const won = (id) => id === next.club.id;
  let trophy = null;
  if (entry.comp === 'cup' && won(comps.cups[entry.key].winner)) trophy = { competition: cupName(entry.key), packs: ['silver'] };
  if (entry.comp === 'super' && won(comps.supercups[entry.key].winner)) trophy = { competition: superCupName(entry.key), packs: ['bronze'], fame: 0.5 };
  if (entry.comp === 'cont' && won(comps.continental[entry.key].winner)) trophy = { competition: CONTINENT_NAME[entry.key], packs: ['elite'] };
  if (entry.comp === 'cont2' && won(comps.continental2[entry.key].winner)) trophy = { competition: CONTINENT2_NAME[entry.key], packs: ['gold'], fame: 1 };
  if (entry.comp === 'csuper' && won(comps.contSuper[entry.key].winner)) trophy = { competition: CONT_SUPER_NAME[entry.key], packs: ['gold'], fame: 0.75 };
  if (entry.comp === 'cwc' && won(comps.cwc.winner)) trophy = { competition: 'Club World Cup', packs: ['elite', 'elite'] };
  if (!trophy) return null;
  next.trophies.push({ season: next.season.year, competition: trophy.competition, position: 1, champion: next.club.name });
  next.inventory.packs.push(...trophy.packs);
  for (const c of next.squad) addFame(c, trophy.fame ?? 1.5);
  next.season.userTrophies = [...(next.season.userTrophies || []), trophy.competition];
  pushInbox(next, 'title', `🏆 You won the ${trophy.competition}!`, `A night to remember for ${next.club.name}. Reward: ${trophy.packs.length} ${trophy.packs.join(' and ')} pack${trophy.packs.length > 1 ? 's' : ''} and a fame boost for the whole squad.`);
  return trophy;
}

// The Champions screen has been seen.
export const dismissCelebration = (state) => (state.celebration ? { ...state, celebration: null } : state);

// Your club's country (a nation code): academy products play for it.
export const homeNation = (state) => clubNation(state.club.id, DIVISION_BY_ID[state.club.divisionId]?.code);

function academyPlayer(state, rng, pos) {
  const card = makeGenericCard(rng, { id: `academy-${uid(state)}`, pos, rating: 48 + 2 * lvl(state, 'academy'), rarity: 'academy', nation: homeNation(state) || undefined });
  card.matchesLeft = null;
  return card;
}

function genericCoach(state, role) {
  return { id: `coach-${uid(state)}`, name: 'Interim coach', role, rarity: 'academy', formation: '2-2-2', passive: null, matchesLeft: null };
}

function replaceInSquad(state, oldId, card) {
  state.squad = state.squad.map((c) => (c.id === oldId ? card : c));
  state.lineup = state.lineup.map((id) => (id === oldId ? card.id : id));
  state.bench = state.bench.map((id) => (id === oldId ? card.id : id));
}

// ---------------------------------------------------------------------------
// Shop

// What a pack costs you: Dealmaker (GM card) and Bargain Hunter (season card) take money off.
export function priceFactor(state, kind = 'pack') {
  const ev = state.activeEvent;
  const season = kind === 'pack' && ev?.type === 'bargainHunter' ? cardValue('bargainHunter', ev.rarity) / 100 : 0;
  return (1 - priceDiscount(gmTrait(state))) * (1 - season);
}
const discounted = (price, f) => (f === 1 ? price : Math.round((price * f) / 10) * 10);
export const packPrice = (state, packId) => discounted(PACKS[packId].price, priceFactor(state, 'pack'));
export const boostPackPrice = (state, packId) => discounted(BOOST_PACKS[packId].price, priceFactor(state, 'pack'));
export const clubPackPrice = (state, packId) => discounted(CLUB_PACKS[packId].price, priceFactor(state, 'pack'));

export function buyPack(state, packId, seed) {
  const price = packPrice(state, packId);
  if (state.coins < price || state.pendingOpen || state.pendingPick) return state;
  const next = structuredClone(state);
  next.coins -= price;
  track(next, 'spent', 'Packs', price);
  return startOpening(next, packId, seed);
}

export function openOwnedPack(state, index, seed) {
  if (state.pendingOpen || state.pendingPick) return state;
  const next = structuredClone(state);
  const [packId] = next.inventory.packs.splice(index, 1);
  return startOpening(next, packId, seed);
}

function startOpening(next, packId, seed) {
  const { cards } = openPack(packId, seed, POOLS, packShift(next));
  const rng = makeRng(seed + 404);
  next.pendingOpen = { source: PACKS[packId].name, packId, cards: cards.map((c) => packWear(c, rng)), index: 0 };
  return next;
}

// Pack players have been playing somewhere: they arrive with 50–90% of their career left
// (random per card). Coaches and cards that never retire are untouched.
export const PACK_LIFE = [0.5, 0.9];
function packWear(card, rng) {
  if (isCoach(card) || card.matchesLeft == null) return card;
  const full = POOL_BY_ID[card.id]?.matchesLeft ?? card.matchesLeft;
  const share = PACK_LIFE[0] + (PACK_LIFE[1] - PACK_LIFE[0]) * rng.next();
  return { ...card, matchesLeft: Math.max(1, Math.round(full * share)) };
}

// Pack odds points moved from Common to higher rarities: Scouting Network plus Analytics.
export function packShift(state) {
  const ev = state.activeEvent?.type === 'scoutingNetwork' ? cardValue('scoutingNetwork', state.activeEvent.rarity) : 0;
  return ev + ANALYTICS_ODDS[lvl(state, 'analytics')];
}

// Boosts come in sealed packs: you don't choose which ones.
export function buyBoostPack(state, packId, seed) {
  const pack = BOOST_PACKS[packId];
  const price = pack ? boostPackPrice(state, packId) : 0;
  if (!pack || state.coins < price) return { state, got: [] };
  const next = structuredClone(state);
  next.coins -= price;
  track(next, 'spent', 'Boosts', price);
  const got = openBoostPack(makeRng(seed), packId);
  for (const id of got) next.inventory.boosts[id] = (next.inventory.boosts[id] || 0) + 1;
  return { state: next, got };
}

// ---------------------------------------------------------------------------
// Club packs: club cards (infrastructure and temporary). Bronze shows 1 card, Silver and Gold
// show 3 and you keep 1. The choice waits in state.pendingPick until you pick.

export function buyClubPack(state, packId, seed) {
  const pack = CLUB_PACKS[packId];
  const price = pack ? clubPackPrice(state, packId) : 0;
  if (!pack || state.coins < price || state.pendingOpen || state.pendingPick) return state;
  const next = structuredClone(state);
  next.coins -= price;
  track(next, 'spent', 'Club packs', price);
  return startClubOpening(next, packId, seed);
}

export function openOwnedClubPack(state, index, seed) {
  if (state.pendingOpen || state.pendingPick || !state.inventory.clubPacks?.[index]) return state;
  const next = structuredClone(state);
  const [packId] = next.inventory.clubPacks.splice(index, 1);
  return startClubOpening(next, packId, seed);
}

function startClubOpening(next, packId, seed) {
  const cards = drawClubCards(makeRng(seed), packId, (type, rarity) => canRaise(next, type, rarity));
  next.pendingPick = { packId, source: CLUB_PACKS[packId].name, cards: cards.map((c) => ({ uid: uid(next), ...c })) };
  return next;
}

// Keep one card of the pack: it goes to Cards → Club.
export function pickClubCard(state, index) {
  const card = state.pendingPick?.cards[index];
  if (!card) return state;
  const next = structuredClone(state);
  next.inventory.club = [...(next.inventory.club || []), { uid: card.uid, type: card.type, rarity: card.rarity }];
  next.pendingPick = null;
  return next;
}

// Temporary club cards in play (state.clubEffects).
export const clubEffects = (state) => state.clubEffects || [];
function effectSum(state, kind) {
  return (state.clubEffects || []).filter((e) => e.kind === kind).reduce((sum, e) => sum + e.value, 0);
}

// After every match: each effect loses a game (home-only effects only after home games).
// Ticket Promo also lifts the fans after each home game.
function tickClubEffects(next, isHome) {
  if (!next.clubEffects?.length) return;
  const left = [];
  for (const e of next.clubEffects) {
    if (e.homeOnly && !isHome) { left.push(e); continue; }
    if (e.kind === 'promo' && e.fans && next.gm?.confidence) next.gm.confidence = { ...next.gm.confidence, fans: clamp((next.gm.confidence.fans ?? 55) + e.fans, 0, 100) };
    const after = { ...e, gamesLeft: e.gamesLeft - 1 };
    if (after.gamesLeft > 0) left.push(after);
  }
  next.clubEffects = left;
}

// Raises a club area: since v2.2 it starts building works (state/business.js), which finish
// after 2 + the new level league matchdays (summer works by matchday 1). Returns the message.
function raiseArea(next, area, levels, part = null) {
  return queueConstruction(next, area, levels, part).message;
}
const partsLevelOf = (state) => Math.round(Object.values(stadiumOf(state).parts).reduce((a, b) => a + b, 0) / 6);

// ---------------------------------------------------------------------------
// Keep / merge / discard for any new card (packs, signings, academy)

export const isCoach = (card) => card.role === 'coach' || card.role === 'assistant';

export function pendingCard(state) {
  const p = state.pendingOpen;
  return p ? p.cards[p.index] : null;
}

export function duplicateOf(state, card) {
  if (isCoach(card)) return ['coach', 'assistant'].map((r) => state.coaches[r]).find((c) => c?.id === card.id) || null;
  return state.squad.find((c) => c.id === card.id) || null;
}

const quickSell = (card) => RARITIES[card.rarity]?.quickSell || 0;

function advancePending(next) {
  next.pendingOpen.index += 1;
  if (next.pendingOpen.index >= next.pendingOpen.cards.length) next.pendingOpen = null;
}

// For a player: replaceId = the squad card to release. For a coach: role = 'coach' | 'assistant'.
export function keepPending(state, { replaceId, role }) {
  const card = pendingCard(state);
  if (!card || duplicateOf(state, card)) return state;
  const next = structuredClone(state);
  const fresh = { ...structuredClone(card), stars: card.stars || 0 };
  if (isCoach(card)) {
    const r = role || 'coach';
    const old = next.coaches[r];
    next.coins += old ? quickSell(old) : 0;
    track(next, 'income', 'Card sales', old ? quickSell(old) : 0);
    next.coaches[r] = { ...fresh, role: r };
    if (r === 'coach') next.lineup = autoArrange(next.lineup.map((id) => next.squad.find((c) => c.id === id)), fresh.formation);
  } else {
    const old = next.squad.find((c) => c.id === replaceId);
    if (!old) return state;
    next.coins += quickSell(old);
    track(next, 'income', 'Card sales', quickSell(old));
    replaceInSquad(next, replaceId, fresh);
    logMove(next, card.id, holderOf(state, card.id)?.id || null, next.club.id, sourceMove(state.pendingOpen.source));
    logMove(next, old.id, next.club.id, null, 'r');
    pushInbox(next, 'squad', `${card.name} signs`, `${card.name} (${card.pos}, ${RARITIES[card.rarity]?.label || ''}) joins from ${state.pendingOpen.source}. ${old.name} leaves the club.`);
  }
  if (POOL_BY_ID[card.id] && !next.album.includes(card.id)) next.album.push(card.id);
  removeFromRivals(next, card.id);
  advancePending(next);
  return next;
}

export function mergePending(state) {
  const card = pendingCard(state);
  const dup = card && duplicateOf(state, card);
  if (!dup) return state;
  const merged = mergeDuplicate(dup);
  if (!merged) return state;
  const next = structuredClone(state);
  if (isCoach(card)) {
    const role = next.coaches.coach?.id === dup.id ? 'coach' : 'assistant';
    next.coaches[role] = { ...merged, role };
  } else {
    next.squad = next.squad.map((c) => (c.id === dup.id ? merged : c));
  }
  advancePending(next);
  return next;
}

export function discardPending(state) {
  const card = pendingCard(state);
  if (!card) return state;
  const next = structuredClone(state);
  next.coins += quickSell(card);
  track(next, 'income', 'Card sales', quickSell(card));
  if (POOL_BY_ID[card.id] && !next.album.includes(card.id)) next.album.push(card.id);
  advancePending(next);
  return next;
}

function removeFromRivals(next, cardId) {
  if (next.world) next.world = removeKeyPlayer(next.world, cardId, POOL_BY_ID);
}

// Quick-sells the Common cards waiting to be decided (packs show the best card last).
export function discardCommons(state) {
  let next = state;
  for (let guard = 0; guard < 10; guard += 1) {
    const card = pendingCard(next);
    if (!card || !['common', 'academy'].includes(card.rarity) || canMerge(next, card)) break;
    next = discardPending(next);
  }
  return next;
}

export const canMerge = (state, card) => {
  const dup = duplicateOf(state, card);
  return !!dup && (dup.stars || 0) < MAX_STARS;
};

// ---------------------------------------------------------------------------
// Season end and off-season

export function seasonSummary(state) {
  const divId = state.club.divisionId;
  const div = DIVISION_BY_ID[divId];
  const table = standings(state.season, divId);
  const position = table.findIndex((r) => r.id === state.club.id) + 1;
  const prize = Math.round((PRIZES[position - 1] || 0) * mult(state) * (1 + revenueBonus(gmTrait(state))));
  const upper = DIVISIONS.find((d) => d.code === div.code && d.tier === div.tier - 1);
  const lower = DIVISIONS.find((d) => d.code === div.code && d.tier === div.tier + 1);
  const promoted = position <= PROMOTION_SPOTS && !!upper;
  const relegated = position > table.length - PROMOTION_SPOTS && !!lower;
  const packs = position === 1 ? ['gold'] : position <= 3 ? ['silver'] : [];
  if (promoted) packs.push('silver');
  return { table, position, prize, packs, promoted, relegated, upper, lower, division: div };
}

// The keeper named in the history book for a club's Golden Glove.
function keeperOf(state, clubId) {
  if (clubId === state.club.id) {
    const gk = state.lineup.map((id) => state.squad.find((c) => c.id === id)).find((c) => c?.pos === 'GK');
    return gk && !gk.generic ? { id: gk.id, name: gk.name } : (gk ? { id: null, name: gk.name } : null);
  }
  const club = state.world.clubs[clubId];
  const gk = (club?.keyPlayers || []).map((id) => POOL_BY_ID[id]).find((c) => c?.pos === 'GK');
  return gk ? { id: gk.id, name: gk.name } : null;
}

// Your club's season leaders by category.
export const jobSecurity = (state) => security(state.gm?.confidence);
export { SACK_LINE };

export function seasonLeaders(stats) {
  const list = Object.entries(stats).map(([id, s]) => ({ id, ...s }));
  const top = (key) => {
    const best = [...list].sort((a, b) => (b[key] || 0) - (a[key] || 0) || b.apps - a.apps)[0];
    return best && best[key] > 0 ? { id: best.id, name: best.name, value: best[key] } : null;
  };
  const rated = list.filter((s) => s.apps >= 5).sort((a, b) => b.ratingSum / b.apps - a.ratingSum / a.apps)[0];
  return {
    goals: top('goals'), assists: top('assists'), motm: top('motm'), cs: top('cs'),
    rating: rated ? { id: rated.id, name: rated.name, value: Math.round((rated.ratingSum / rated.apps) * 100) / 100 } : null,
  };
}

// The world's end of season, shared by club and national-team careers: next season's continental
// places, the history book, awards, careers, promotion and relegation, every AI club's summer.
// position: your league finish (null without a club).
function closeWorldInto(state, next, seed, { position = null, userClub = true } = {}) {
  // Next season's continental places come from this season's final tables.
  const final = tablesFromSeason(state.season);
  next.qualification = qualifiers(final.tables, final.points, seasonResults(state.season.comps));
  // The history book: every league and cup this season, plus your own season.
  const entry = archiveSeason(state.season, { gkOf: (clubId) => keeperOf(state, clubId), known: (id) => !!CARD_BY_ID[id] });
  next.records = foldRecords(next.records, entry, (id) => !!CARD_BY_ID[id]);
  next.archive = [...(next.archive || []), compactEntry(entry)];
  ensureGms(next.world, seed + 5, state.season.year, state.club.id);
  // Coaches' titles in the stats book, then a fresh season page.
  next.stats = next.stats || newStats(state.season.year);
  const titleTo = (clubId) => clubId && recordTitle(next.stats, coachKey(next.world, clubId, state.club.id), clubId === state.club.id ? (state.coaches.coach?.name || state.gmName || 'You') : (next.world.gms?.[clubId]?.name || 'Manager'), clubId);
  for (const lg of Object.values(entry.leagues)) titleTo(lg.table[0][0]);
  for (const c of [...Object.values(entry.cups), ...Object.values(entry.supercups || {}), ...Object.values(entry.continental), ...Object.values(entry.continental2 || {}), ...Object.values(entry.contSuper || {}), entry.cwc]) titleTo(c?.winner);
  // The four yearly awards, from this season's stats and trophies.
  const leftOf = (id) => {
    const own = state.squad.find((c) => c.id === id);
    if (own) return own.matchesLeft ?? null;
    return next.world.cardLeft?.[id] ?? POOL_BY_ID[id]?.matchesLeft ?? 0;
  };
  const awards = decideAwards(next.stats.season, entry, { year: state.season.year, matchesLeftOf: leftOf });
  next.awards = [...(next.awards || []), awards];
  for (const [k, label] of [['best', 'Best Player'], ['scorer', 'Top Scorer'], ['gk', 'Best Goalkeeper'], ['young', 'Best Young Player']]) {
    const a = awards[k];
    if (a && next.squad.some((c) => c.id === a.id)) pushInbox(next, 'award', `${a.name} is the ${label} of ${seasonYear(state.season.year)}`, 'One of yours takes a yearly award.');
  }
  for (const a of [awards.best, awards.gk, awards.young, awards.scorer]) {
    const card = a && next.squad.find((c) => c.id === a.id);
    if (card) addFame(card, 2);
  }
  // Careers: every player's and manager's season, before the season page resets.
  const known = (id) => !!CARD_BY_ID[id];
  if (!next.careers && next.stats.lastSeason && next.archive.length > 1) {
    const y = state.season.year - 1; // older saves: last season is still in the book
    foldSeason(next, next.stats.lastSeason, { year: y, awards: (next.awards || []).find((a) => a.year === y), entry: next.archive.find((e) => e.year === y), known });
  }
  foldSeason(next, next.stats.season, { year: state.season.year, awards, entry, known });
  next.stats.lastSeason = next.stats.season;
  next.stats.season = emptyBook();
  next.stats.year = state.season.year + 1;
  updateGms(next.world, { archiveEntry: entry, seed: seed + 6, userClubId: state.club.id, year: state.season.year });
  if (userClub) next.careerLog = [...(next.careerLog || []), {
    year: state.season.year, clubId: state.club.id, divId: state.club.divisionId, position,
    record: { ...state.record }, trophies: [...(state.season.userTrophies || []), ...(position === 1 ? [state.club.division] : [])],
    leaders: seasonLeaders(state.seasonStats || {}),
  }];
  const end = endOfSeason(next.season, next.world, POOL_BY_ID);
  // Every AI club: wear and retirement, academy, signings.
  const off = aiOffseason(end.world, {
    pools: CLUB_POOLS, poolById: POOL_BY_ID, allCards: PLAYER_CARDS, userIds: ownedIds(next), seed: seed + 11,
    countryOf: (divId) => DIVISION_BY_ID[divId].code, userClubId: next.club.id,
  });
  next.world = off.world;
  refreshStrengths(next.world, POOL_BY_ID);
  applyCurses(next.world, next.houseRules?.cursed || [], POOL_BY_ID);
  // Every named card that changed club this summer, in the career log.
  const squadIds = next.squad.map((c) => c.id);
  if (userClub) next.moves = diffMoves(next.moves || {}, holders(end.world, next.club.id, squadIds), holders(next.world, next.club.id, squadIds), state.season.year + 1, (id, from, to) => {
    if (to) return off.joined?.[id] === 'academy' ? 'a' : 's';
    return next.world.resting?.[id] && !end.world.resting?.[id] ? 'x' : 'r';
  });
  const userMove = end.moves.find((m) => m.clubId === next.club.id) || null;
  if (userClub) next.club = clubInfo(next.club, next.world.clubs[next.club.id].divisionId);
  next.lastSeason = {
    year: next.season.year,
    position,
    division: state.club.division,
    userMove,
    champions: Object.fromEntries(Object.entries(end.champions).map(([d, id]) => [d, next.world.clubs[id].name])),
    moves: end.moves.map((m) => ({ ...m, name: next.world.clubs[m.clubId].name, fromName: divisionName(m.from), toName: divisionName(m.to) })),
    news: off.news.slice(0, 30),
    cups: Object.fromEntries(Object.entries(state.season.comps.cups).map(([code, c]) => [code, c.winner ? next.world.clubs[c.winner].name : null])),
    continental: Object.fromEntries(CONTINENTS.map((k) => [k, state.season.comps.continental[k]?.winner ? next.world.clubs[state.season.comps.continental[k].winner].name : null])),
    continental2: Object.fromEntries(Object.entries(state.season.comps.continental2 || {}).map(([k, c]) => [k, c.winner ? next.world.clubs[c.winner].name : null])),
    supercups: Object.fromEntries(Object.entries(state.season.comps.supercups || {}).map(([code, c]) => [code, c.winner ? next.world.clubs[c.winner].name : null])),
    contSuper: Object.fromEntries(Object.entries(state.season.comps.contSuper || {}).map(([k, c]) => [k, c.winner ? next.world.clubs[c.winner].name : null])),
    cwc: state.season.comps.cwc?.winner ? next.world.clubs[state.season.comps.cwc.winner].name : null,
    userTrophies: state.season.userTrophies || [],
  };
  return { entry, awards };
}

export function closeSeason(state, seed) {
  if (state.phase !== 'seasonEnd') return state;
  if (state.mode === 'nation') return closeNationSeason(state, seed);
  const next = structuredClone(state);
  const { position, prize, packs, table, promoted } = seasonSummary(state);
  track(next, 'income', 'Prizes', prize);
  if (position === 1) for (const c of next.squad) addFame(c, 1);
  next.coins += prize;
  recordFinanceInto(next, state.season.year); // season finance history (updated again when the next season starts)
  next.inventory.packs.push(...packs);
  const champion = next.world.clubs[table[0].id];
  next.trophies.push({ season: next.season.year, competition: state.club.division, position, champion: champion.name });
  next.celebration = position === 1 ? { title: state.club.division, club: state.club.name, year: state.season.year, league: true, packs: [...packs], coins: prize, fame: 1, promotedTo: promoted ? seasonSummary(state).upper?.name : null } : null;
  const { awards } = closeWorldInto(state, next, seed, { position });
  // Board review: objective, reputation, and job offers (or the sack).
  if (next.gm) {
    const summary = seasonSummary(state);
    const objective = state.gm.objective || { target: 10, text: 'Finish the season' };
    const verdict = judgeObjective(objective, position);
    const items = mediaBoost(weighReputation(reputationChanges({ verdict, promoted: summary.promoted, leagueTitle: position === 1, trophies: state.season.userTrophies || [] }), state.club.level, next.gm.reputation), gmTrait(state));
    const before = next.gm.reputation;
    next.gm.missedInRow = verdict === 'missed' ? next.gm.missedInRow + 1 : 0;
    fanSeasonInto(next, { year: state.season.year, promoted: summary.promoted, relegated: summary.relegated, title: position === 1, verdict, popularity: squadPopularity(state) });
    next.gm.confidence = scaleConfidence(next.gm.confidence, seasonConfidence(next.gm.confidence, verdict, summary.promoted), gmTrait(state));
    next.gm.securityEnd = security(next.gm.confidence);
    // A first season at a club is a free pass: the owners give a new manager time.
    const stint = next.gm.career?.[next.gm.career.length - 1];
    const firstSeason = !stint || state.season.year <= stint.from;
    next.gm.sacked = !firstSeason && (next.gm.securityEnd < SACK_LINE || (next.gm.missedInRow >= 2 && next.gm.securityEnd < WARNING_LINE));
    // Contract: renewed at expiry if the owners are reasonably happy; otherwise you're out of contract.
    next.gm.contract = next.gm.contract || newContract(stint?.from || 1, state.club.level);
    if (!next.gm.sacked && next.gm.contract.until <= state.season.year) {
      if (verdict !== 'missed' || next.gm.securityEnd >= 35) {
        next.gm.contract = { from: next.gm.contract.from, until: state.season.year + 2 };
        pushInbox(next, 'career', 'Contract extended', `The owners extend your contract until the end of the ${seasonYear(state.season.year + 2)} season.`);
      } else {
        next.gm.sacked = true;
        next.gm.outOfContract = true;
        pushInbox(next, 'career', 'Contract not renewed', 'The owners let your contract run out. Three clubs have called about you: pick one in Career.');
      }
    }
    if (next.gm.sacked && !next.gm.outOfContract) {
      items.push({ label: 'Sacked by the board', value: -15 });
      pushInbox(next, 'career', 'You have been sacked', 'The owners have decided to make a change. Three clubs have already called: pick one in Career.');
    }
    next.gm.reputation = applyReputation(before, items);
    next.gm.review = { season: state.season.year, objective, position, verdict, items, before, after: next.gm.reputation, sacked: next.gm.sacked };
    pushInbox(next, 'board', `${seasonYear(state.season.year)} review: objective ${verdict}`, `${objective.text}: you finished ${position}${['th', 'st', 'nd', 'rd'][position % 10 > 3 || [11, 12, 13].includes(position % 100) ? 0 : position % 10]}. Reputation ${before} → ${next.gm.reputation}.`);
    if (position === 1) pushInbox(next, 'title', `🏆 Champions of ${state.club.division}!`, `${state.club.name} win the league. The whole city is out in the streets.`);
    next.gm.searched = false;
    next.gm.offers = jobOffers(next.world, {
      passive: !next.gm.sacked,
      reputation: next.gm.reputation, currentClubId: next.club.id, sacked: next.gm.sacked, good: verdict !== 'missed', seed: seed + 41,
      ...offerBoost(state),
    });
    // National teams looking for a manager (instead of a club; see state/national.js).
    next.nationOffers = nationalOffers(next, seed + 43);
    if (next.nationOffers.length) pushInbox(next, 'career', 'A federation is calling', `${next.nationOffers.length === 1 ? 'A national team wants' : 'National teams want'} you as their manager. Taking it means leaving your club. See Career → National team.`);
  }
  // Your academy intake: club legends where possible, waiting for Keep/Discard.
  const intake = userAcademyIntake(next.world, {
    level: lvl(next, 'academy'), clubId: next.club.id, nation: homeNation(next) || DIVISION_BY_ID[next.club.divisionId].code,
    pools: CLUB_POOLS, poolById: POOL_BY_ID, allCards: PLAYER_CARDS, userIds: ownedIds(next), seed: seed + 23,
  });
  const rngYouth = makeRng(seed + 31);
  const cards = intake.map((c) => (c.fallbackTier !== undefined ? youthPlayer(next, rngYouth, rngYouth.pick(['DEF', 'MID', 'FWD']), c.fallbackTier) : freshAcademy(c)));
  if (cards.length) next.pendingOpen = { source: 'Academy intake', cards, index: 0 };
  // One free management card as a season reward: a transfer card or a club card.
  const rng = makeRng(seed);
  if (rng.next() < 0.5) next.inventory.offseason.push(randomOffseasonCard(next, rng, 'transfer'));
  else {
    const [card] = drawClubCards(rng, 'clubBronze', (type, rarity) => canRaise(next, type, rarity));
    next.inventory.club = [...(next.inventory.club || []), { uid: uid(next), ...card }];
  }
  // The off-season flow (Home → Off-season): the season review, then next season's deals.
  next.seasonReview = seasonReviewOf(state, next, { position, awards });
  next.offseasonSeen = [];
  makeDealOffersInto(next, seed + 53, { clubCard: (r, rarity) => renewalCard(next, r, rarity) });
  next.activeEvent = null;
  next.seasonCard = null;
  dealSeasonCards(next, seed + 59);
  next.perks = { shape: 0 };
  next.cardPlays = 0; // the summer opens next season's card plays
  next.phase = 'offseason';
  next.market = makeMarket(next, rng, 'summer');
  return next;
}

// The sponsor renewal's infrastructure card: an area card that can still raise an area at that rarity.
function renewalCard(state, rng, rarity) {
  const types = AREA_CARD_IDS.filter((t) => canRaise(state, t, rarity));
  return types.length ? { type: rng.pick(types), rarity } : null;
}

// The season review (step 1 of the off-season flow), written when the season closes:
// titles, record, best player, money and the fan base before and after.
function seasonReviewOf(state, next, { position, awards }) {
  const sumOf = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
  const ours = (a) => a && state.squad.some((c) => c.id === a.id);
  const leaders = seasonLeaders(state.seasonStats || {});
  const best = ours(awards?.best) ? { name: awards.best.name, why: 'Best Player of the season' }
    : leaders.rating ? { name: leaders.rating.name, why: `Your best performer · rating ${leaders.rating.value}` }
      : leaders.goals ? { name: leaders.goals.name, why: `${leaders.goals.value} goals` } : null;
  const titles = [...(position === 1 ? [state.club.division] : []), ...(state.season.userTrophies || [])];
  const income = next.finance?.income || {};
  return {
    year: state.season.year, club: state.club.name, division: state.club.division, position,
    promoted: next.lastSeason?.userMove?.type === 'promoted', relegated: next.lastSeason?.userMove?.type === 'relegated',
    record: { ...state.record }, titles, best, leaders,
    awards: ['best', 'scorer', 'gk', 'young'].filter((k) => ours(awards?.[k])).map((k) => ({ k, name: awards[k].name })),
    revenue: sumOf(income), lastRevenue: state.lastFinance ? sumOf(state.lastFinance.income) : null,
    income: Object.entries(income).sort((a, b) => b[1] - a[1]).slice(0, 5),
    fans: { before: state.fansStart || null, after: fanCount(next) },
    kit: state.kit ? { brand: state.kit.brand, shirts: state.kit.shirts, revenue: state.kit.revenue } : null,
  };
}

// Off-season flow: which steps the user has opened this summer (Home shows the progress).
export function markOffseasonStep(state, id) {
  if (state.phase !== 'offseason' || (state.offseasonSeen || []).includes(id)) return state;
  return { ...state, offseasonSeen: [...(state.offseasonSeen || []), id] };
}

// The CEO meeting (last step): how the owners judge last season and what they want next.
export function ceoMeeting(state) {
  const review = state.gm?.review;
  const board = Math.round(state.gm?.confidence?.board ?? 60);
  const objective = boardObjective(state.world, state.club.divisionId, state.club.id, userStrength(state));
  const ord = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th'}`;
  const mood = board >= 80 ? 'delighted' : board >= 65 ? 'very happy' : board >= 50 ? 'satisfied' : board >= 35 ? 'concerned' : 'unhappy';
  const lines = [];
  if (state.gm?.newJob) lines.push(`Welcome to ${state.club.name}. Last season is not on you: we start from today.`);
  else if (review) {
    const asked = review.objective?.text?.toLowerCase() || 'finish the season';
    const when = `In ${seasonYear(review.season)}`;
    if (review.verdict === 'exceeded') lines.push(`${when} we asked you to ${asked} and you finished ${ord(review.position)}. That's beyond what we hoped for.`);
    else if (review.verdict === 'met') lines.push(`${when} we asked you to ${asked}: ${ord(review.position)} is what we wanted. Job done.`);
    else lines.push(`${when} we asked you to ${asked}. ${ord(review.position)} isn't good enough, and the board noticed.`);
    const sr = state.seasonReview;
    if (sr?.titles?.length) lines.push(`The ${sr.titles.join(' and the ')}: that's what this club is about.`);
    if (sr?.promoted) lines.push('Promotion changes everything for us: bigger crowds, bigger sponsors.');
    if (sr?.relegated) lines.push('Relegation hurts the club, on the pitch and in the accounts.');
  }
  const nextYear = seasonYear((state.season?.year ?? 0) + 1);
  const club = state.world.clubs[state.club.id];
  // The club's story (real-life and in-game titles, from engine/titles.js) up to the new season.
  if (club) lines.push(historySentence(state.archive || [], club, nextYear));
  const expect = [`For ${nextYear} we expect you to ${objective.text.toLowerCase()} in ${state.club.division}.`];
  const contract = state.gm?.contract;
  if (contract && contract.until === (state.season?.year ?? 0) + 1) expect.push(`Your contract ends after ${nextYear}: a good season and we talk about an extension.`);
  if (board < 40) expect.push('Another season like the last one and we will be looking for someone else.');
  return { board, mood, lines, objective, expect, verdict: review?.verdict || null };
}

// Media Darling: reputation gains count for more (losses unchanged).
function mediaBoost(items, trait) {
  const k = reputationBonus(trait);
  return k ? items.map((i) => (i.value > 0 ? { ...i, value: Math.round(i.value * (1 + k)) } : i)) : items;
}

// More (and bigger) job offers at season end: Media Darling, and the High Visibility season card.
function offerBoost(state) {
  const ev = state.activeEvent;
  const hv = ev?.type === 'highVisibility';
  return { extra: extraJobOffers(gmTrait(state)) + (hv ? 1 : 0), reach: hv ? cardValue('highVisibility', ev.rarity) : 0 };
}

// ---------------------------------------------------------------------------
// The season deal: at season end you're dealt 3 season cards and pick 1 for next season.
// Redraws cost coins (REDRAW_COSTS, per summer). Event cards from older saves' inventories
// show up in the deal as free extra options.

function rollSeasonRarity(rng) {
  return rng.weighted(TIERS, (r) => SEASON_WEIGHTS[TIERS.indexOf(r)]);
}

const inContinental = (state) => continentalClubs(state.qualification).has(state.club.id);

function dealHand(state, rng) {
  const deck = SEASON_DECK.filter((t) => t !== 'continentalNights' || inContinental(state));
  const hand = [];
  while (hand.length < HAND_SIZE && deck.length) {
    const type = deck.splice(Math.floor(rng.next() * deck.length), 1)[0];
    hand.push({ type, rarity: rollSeasonRarity(rng) });
  }
  return hand;
}

// Mutates `next` (a fresh copy): a new deal for the summer.
function dealSeasonCards(next, seed) {
  next.seasonDeal = { year: next.season?.year || 1, hand: dealHand(next, makeRng(seed)), redraws: 0 };
}

// The season card as stored: type and rarity (the effect) plus name, icon and text for display.
export const seasonCardOf = (type, rarity) => ({ type, rarity, name: OFFSEASON_CARDS[type].name, icon: OFFSEASON_CARDS[type].icon, text: cardText(type, rarity) });
const eventOf = (card) => (card ? { type: card.type, rarity: card.rarity } : null);

export const redrawCost = (state) => (state.seasonDeal ? REDRAW_COSTS[state.seasonDeal.redraws] ?? null : null);

// Everything you can pick right now: the 3 dealt cards plus old event cards you own.
export function seasonDealOptions(state) {
  if (!state.seasonDeal) return [];
  const dealt = state.seasonDeal.hand.map((c, i) => ({ ...c, key: `deal:${i}`, owned: false }));
  const owned = (state.inventory?.offseason || []).filter((i) => OFFSEASON_CARDS[i.type]?.group === 'event').map((i) => ({ type: i.type, rarity: i.rarity, key: `inv:${i.uid}`, owned: true }));
  return [...dealt, ...owned];
}

export function canPickSeasonCard(state, key) {
  const opt = seasonDealOptions(state).find((o) => o.key === key);
  if (!opt) return { ok: false, reason: 'No season deal open.' };
  if (opt.type === 'goldenGeneration' && state.pendingOpen) return { ok: false, reason: 'Finish deciding on your new cards first.' };
  return { ok: true, option: opt };
}

export function redrawSeasonCards(state, seed) {
  const cost = redrawCost(state);
  if (cost == null || state.coins < cost) return state;
  const next = structuredClone(state);
  next.coins -= cost;
  track(next, 'spent', 'Season cards', cost);
  next.seasonDeal.hand = dealHand(next, makeRng(seed));
  next.seasonDeal.redraws += 1;
  return next;
}

// Picks a season card: it becomes next season's active event.
export function pickSeasonCard(state, key, seed = 1) {
  const check = canPickSeasonCard(state, key);
  if (!check.ok) return state;
  const { type, rarity } = check.option;
  const next = structuredClone(state);
  if (check.option.owned) removeItem(next, key.slice(4));
  next.seasonCard = seasonCardOf(type, rarity);
  next.activeEvent = { type, rarity };
  next.seasonDeal = null;
  if (type === 'goldenGeneration') {
    const rng = makeRng(seed);
    const v = cardValue(type, rarity);
    const cards = academyCards(next, seed, { count: 2, tier: v }).map((c) => (c.fallbackTier !== undefined ? youthPlayer(next, rng, rng.pick(['DEF', 'MID', 'FWD']), v) : freshAcademy(c)));
    next.pendingOpen = { source: 'Golden Generation', cards, index: 0 };
  }
  pushInbox(next, 'career', `Season card: ${OFFSEASON_CARDS[type].name}`, `${cardText(type, rarity)} Active all next season.`);
  return next;
}

function rollRarity(rng) {
  const total = MARKET_WEIGHTS.reduce((a, b) => a + b, 0);
  let roll = rng.next() * total;
  for (let i = 0; i < MARKET_WEIGHTS.length; i += 1) {
    roll -= MARKET_WEIGHTS[i];
    if (roll < 0) return TIERS[i];
  }
  return TIERS[0];
}

// An area card is only offered at a rarity that can still raise that area.
const canRaise = (state, type, rarity) => {
  const def = OFFSEASON_CARDS[type];
  if (!def.facility) return true;
  if (def.facility === 'stadium' && !def.part) return PART_IDS.some((part) => canRaisePart(state, part, rarity)); // Stadium Evolution: any part
  if (def.part) return canRaisePart(state, def.part, rarity);
  // Works under way count as done: no card for a level that's already being built.
  const level = Math.max(lvl(state, def.facility), constructionOf(state, def.facility)?.to ?? 0);
  const t = tierIndex(rarity);
  return level < 5 && (t === 4 || level < def.values[t]);
};

// A stadium part card at a rarity: the part's level is under the cap and nothing is being built there.
function canRaisePart(state, part, rarity) {
  if (constructionOf(state, 'stadium', part)) return false;
  const level = partLevel(state, part);
  const t = tierIndex(rarity);
  return level < 5 && (t === 4 || level < [2, 3, 4, 5, 5][t]);
}
// Stadium Evolution builds the weakest part this rarity can still raise.
const evolutionPart = (state, rarity) => weakestPart(state, (id) => !canRaisePart(state, id, rarity));

function randomOffseasonCard(state, rng, group = 'transfer') {
  const types = OFFSEASON_IDS.filter((id) => OFFSEASON_CARDS[id].group === group && !(OFFSEASON_CARDS[id].summerOnly && state.phase !== 'offseason'));
  let card = { uid: uid(state), type: rng.pick(types), rarity: rollRarity(rng) };
  for (let i = 0; i < 6 && !canRaise(state, card.type, card.rarity); i += 1) card = { ...card, type: rng.pick(types) };
  if (!canRaise(state, card.type, card.rarity)) card.type = 'boostCrate';
  return card;
}

// The Transfer Market is open all year and sells transfer cards only (club cards come in club
// packs, season events from the year-end draw): 5 offers each summer, and 3 fresh ones at the
// start of the season and every MARKET_EVERY league matchdays.
export const MARKET_EVERY = 5; // 18 matchdays → refreshes after MD 5, 10, 15 (three a season, as with 14 and 4)
export const MARKET_SIZE = { summer: 5, season: 3 };
const MARKET_GROUPS = {
  summer: Array(MARKET_SIZE.summer).fill('transfer'),
  season: Array(MARKET_SIZE.season).fill('transfer'),
};
function makeMarket(state, rng, kind) {
  const offers = MARKET_GROUPS[kind].map((g) => randomOffseasonCard(state, rng, g));
  // Every summer market has at least one signing card.
  if (kind === 'summer' && !offers.some((o) => OFFSEASON_CARDS[o.type].scope)) offers[0] = { ...offers[0], type: 'worldSigning' };
  const priced = offers.map((o) => {
    const area = OFFSEASON_CARDS[o.type].facility;
    return { ...o, price: discounted(cardPrice(o.type, o.rarity, area ? lvl(state, area) : null), priceFactor(state, 'market')), sold: false };
  });
  return { offers: priced, round: Math.floor((state.season?.matchday || 0) / MARKET_EVERY), fresh: true, kind };
}

// New offers every MARKET_EVERY league matchdays during the season (called after each match).
function refreshMarket(next, seed) {
  if (next.phase !== 'season' || !next.season) return;
  const round = Math.floor(next.season.matchday / MARKET_EVERY);
  if (next.market && round <= next.market.round) return;
  next.market = makeMarket(next, makeRng(seed), 'season');
}

// The Market tab was opened: the "new offers" line on Home goes away.
export function seeMarket(state) {
  if (!state.market?.fresh) return state;
  return { ...state, market: { ...state.market, fresh: false } };
}

// League matchdays until the next market refresh (null outside the season).
export function marketRefreshIn(state) {
  if (state.phase !== 'season' || !state.season || !state.market) return null;
  return (state.market.round + 1) * MARKET_EVERY - state.season.matchday;
}

export function buyMarketCard(state, offerUid) {
  const offer = state.market?.offers.find((o) => o.uid === offerUid);
  if (!offer || offer.sold || state.coins < offer.price) return state;
  const next = structuredClone(state);
  const o = next.market.offers.find((x) => x.uid === offerUid);
  o.sold = true;
  next.coins -= o.price;
  track(next, 'spent', 'Transfer Market', o.price);
  next.inventory[isClubCard(o.type) ? 'club' : 'offseason'].push({ uid: o.uid, type: o.type, rarity: o.rarity });
  return next;
}

export function startNextSeason(state, seed) {
  if (state.phase !== 'offseason' || state.pendingOpen || state.pendingPick) return state;
  if (state.mode === 'nation') return startNationSeason(state, seed);
  if (state.gm?.sacked) return state; // a sacked GM must take a new job first
  // Nobody picked a season card: the first dealt card that needs no decisions is played.
  if (state.seasonDeal && !state.seasonCard) {
    const auto = seasonDealOptions(state).find((o) => !o.owned && o.type !== 'goldenGeneration') || seasonDealOptions(state)[0];
    if (auto) return startNextSeason(pickSeasonCard(state, auto.key, seed), seed);
  }
  const next = structuredClone(state);
  recordFinanceInto(next, state.season.year); // the summer's money belongs to the season just ended
  advanceConstructionInto(next, { all: true }); // summer building works are ready for matchday 1
  settleDealsInto(next); // kit, sponsor and TV not signed → keep the kit, renew the sponsor, first TV offer
  next.seasonDeal = null;
  next.offseasonSeen = [];
  if (next.seasonCard) next.activeEvent = eventOf(next.seasonCard);
  next.season = newSeason(next, state.season.year + 1, seed);
  next.lastFinance = next.finance || null;
  next.finance = { income: {}, spent: {} };
  if (next.gm) {
    next.gm.offers = [];
    if (!next.gm.newJob) next.gm.confidence = carryConfidence(next.gm.confidence);
    next.gm.newJob = false;
  }
  setObjective(next);
  next.phase = 'season';
  next.market = makeMarket(next, makeRng(seed + 77), 'season');
  next.record = { w: 0, d: 0, l: 0, gf: 0, ga: 0 };
  next.seasonStats = {};
  next.fansStart = fanCount(next); // the season review compares the fan base with this
  return next;
}

// ---------------------------------------------------------------------------
// Changing clubs: take any 2 cards, everything else stays behind.

// Everything the user could take: { key, kind, label, rarity }
export function carryOptions(state) {
  const opts = [];
  for (const c of state.squad) opts.push({ key: `player:${c.id}`, kind: 'player', label: `${c.name} (${c.pos})`, rarity: c.rarity });
  for (const role of ['coach', 'assistant']) {
    const c = state.coaches[role];
    if (c && c.passive) opts.push({ key: `coach:${role}`, kind: 'coach', label: `${c.name} (coach)`, rarity: c.rarity });
  }
  state.inventory.packs.forEach((p, i) => opts.push({ key: `pack:${i}`, kind: 'pack', label: PACKS[p].name, rarity: null }));
  for (const item of state.inventory.offseason) opts.push({ key: `off:${item.uid}`, kind: 'offseason', label: OFFSEASON_CARDS[item.type].name, rarity: item.rarity });
  (state.inventory.clubPacks || []).forEach((p, i) => opts.push({ key: `cpack:${i}`, kind: 'pack', label: CLUB_PACKS[p].name, rarity: null }));
  for (const item of state.inventory.club || []) opts.push({ key: `club:${item.uid}`, kind: 'club', label: OFFSEASON_CARDS[item.type].name, rarity: item.rarity });
  return opts; // boost cards are the GM's own: all of them move with you
}

// The signing-on gift at a new club: a pack that opens the moment you sign. Bronze at a
// third-level club, Silver at a second-level one, Gold in a top league (and at the giants).
export const SIGNING_PACK = { 1: 'gold', 2: 'silver', 3: 'bronze' };
export function signingPackFor(state, clubId) {
  const club = state.world.clubs[clubId];
  return SIGNING_PACK[DIVISION_BY_ID[club?.divisionId]?.level] || 'bronze';
}

export function acceptOffer(state, clubId, carryKeys = [], seed = 1) {
  const offer = state.gm?.offers.find((o) => o.clubId === clubId);
  if (!offer || state.phase !== 'offseason' || state.pendingOpen || state.pendingPick || carryKeys.length > 2) return state;
  const next = structuredClone(state);
  const rng = makeRng(seed);
  const oldId = next.club.id;
  const world = next.world;
  const carried = carryKeys.map((k) => k.split(':'));
  const fromNation = state.mode === 'nation';
  if (fromNation) {
    endNationalJobInto(next);
    next.mode = 'club';
  }

  // 1. The old club keeps the named cards you leave behind.
  const carriedPlayers = carried.filter(([k]) => k === 'player').map(([, id]) => id);
  if (!fromNation) leaveClubInto(next, carriedPlayers, clubId);

  // 2. The new club's squad: its named cards plus generic commons, then your carried players.
  const newClub = world.clubs[clubId];
  const level = DIVISION_BY_ID[newClub.divisionId].level;
  const start = clubStart(world, clubId);
  const named = newClub.keyPlayers.map((id) => ({ ...structuredClone(POOL_BY_ID[id]), matchesLeft: world.cardLeft[id] ?? POOL_BY_ID[id].matchesLeft }));
  newClub.keyPlayers = [];
  const used = new Set(named.map((c) => c.name.split(' ').slice(-1)[0]));
  const want = [...SQUAD_SHAPE];
  const squad = named.sort((a, b) => overall(b) - overall(a)).slice(0, SQUAD_SIZE);
  for (const c of squad) { const i = want.indexOf(c.pos); if (i >= 0) want.splice(i, 1); else want.pop(); }
  want.forEach((pos, i) => squad.push(makeGenericCard(rng, { id: `gen-${clubId}-${uid(next)}-${i}`, pos, rating: fillerFor({ id: clubId, level }), used })));
  for (const id of carriedPlayers) {
    const card = next.squad.find((c) => c.id === id);
    const victims = squad.filter((c) => c.generic);
    const pool = victims.length ? victims : squad;
    const target = pool.find((c) => c.pos === card.pos) || pool.sort((a, b) => overall(a) - overall(b))[0];
    squad.splice(squad.indexOf(target), 1, card);
  }

  // 3. Coaches: the club's coach, unless you bring yours.
  const owned = new Set(ownedIds(next));
  const coachOptions = COACH_CARDS.filter((c) => c.rarity === start.coachRarity && !owned.has(c.id));
  let coach = coachOptions.length ? { ...structuredClone(rng.pick(coachOptions)), role: 'coach' } : genericCoach(next, 'coach');
  let assistant = genericCoach(next, 'assistant');
  const carriedCoach = carried.find(([k]) => k === 'coach');
  if (carriedCoach) {
    assistant = { ...coach, role: 'assistant' };
    coach = { ...next.coaches[carriedCoach[1]], role: 'coach' };
  }

  // 4. Inventory: only what you carry.
  const inventory = { boosts: { ...next.inventory.boosts }, packs: [], offseason: [], club: [], clubPacks: [] };
  for (const [kind, ref] of carried) {
    if (kind === 'pack') inventory.packs.push(next.inventory.packs[Number(ref)]);
    if (kind === 'cpack') inventory.clubPacks.push(next.inventory.clubPacks[Number(ref)]);
    if (kind === 'club') inventory.club.push(next.inventory.club.find((i) => i.uid === ref));
    if (kind === 'offseason') inventory.offseason.push(next.inventory.offseason.find((i) => i.uid === ref));
  }

  next.club = clubInfo({ id: newClub.id, name: newClub.name, short: newClub.short, colors: newClub.colors }, newClub.divisionId);
  next.squad = squad;
  next.coaches = { coach, assistant };
  next.lineup = autoArrange(bestSeven(squad, coach.formation || '2-2-2'), coach.formation || '2-2-2');
  next.bench = squad.filter((c) => !next.lineup.includes(c.id)).map((c) => c.id);
  next.lastLineup = [...next.lineup];
  next.cohesion = 30;
  next.inventory = inventory;
  next.coins = start.coins;
  next.facilities = fullFacilities(start.facilities);
  next.stadium = newStadium(world, clubId, next.facilities.stadium); // the new club's ground and fans
  next.facilities.stadium = partsLevelOf(next);
  next.fans = initialFans(world, clubId, next.season.year + 1);
  next.construction = []; // building works belong to the old club
  next.activeEvent = eventOf(next.seasonCard); // the season card is the GM's: it moves with you
  next.perks = { shape: 0 };
  next.clubEffects = []; // temporary club cards stay with the old club
  next.market = makeMarket(next, rng, 'summer');
  // The deals belong to the club: the new one's current kit and sponsor, and fresh offers.
  initialDealsInto(next, seed + 91);
  makeDealOffersInto(next, seed + 53, { clubCard: (r, rarity) => renewalCard(next, r, rarity) });
  next.record = { w: 0, d: 0, l: 0, gf: 0, ga: 0 };
  next.seasonStats = {};
  for (const c of squad) if (POOL_BY_ID[c.id] && !next.album.includes(c.id)) next.album.push(c.id);

  const year = next.season.year;
  const last = next.gm.career[next.gm.career.length - 1];
  if (last) last.to = year;
  next.gm.career.push({ clubId, name: newClub.name, from: year + 1, to: null });
  next.gm.sacked = false;
  next.gm.missedInRow = 0;
  next.gm.offers = [];
  next.gm.confidence = { ...START_CONFIDENCE };
  next.gm.newJob = true;
  next.gm.outOfContract = false;
  next.gm.contract = newContract(year + 1, DIVISION_BY_ID[newClub.divisionId].level);
  pushInbox(next, 'career', `You sign for ${newClub.name}`, `A ${next.gm.contract.until - next.gm.contract.from + 1}-season contract, until the end of the ${seasonYear(next.gm.contract.until)} season.`);
  pushInbox(next, 'career', `A welcome gift from ${newClub.name}`, `The owners hand you a ${PACKS[signingPackFor(next, clubId)].name} on your first day. Your boost cards came with you.`);
  // The CEO's welcome, with the objective for next season (set again when it starts).
  const objective = boardObjective(world, newClub.divisionId, clubId, userStrength(next));
  const ceo = ceoWelcome(next, newClub, objective, seasonYear(year + 1));
  pushInbox(next, 'board', ceo.title, ceo.body);
  // The signing-on pack opens right away.
  const gift = signingPackFor(next, clubId);
  startOpening(next, gift, seed + 707);
  next.pendingOpen.source = `Welcome to ${newClub.short || newClub.name} · ${PACKS[gift].name}`;
  next.pendingOpen.welcome = newClub.name;
  return next;
}

export const offerRequirement = (state, clubId) => requiredReputation(state.world, clubId);

// House rules: curse (or lift the curse on) a club. Its stars leave and it loses at least half its games.
export function toggleCurse(state, clubId) {
  if (clubId === state.club.id) return state;
  const next = structuredClone(state);
  const list = new Set(next.houseRules?.cursed || []);
  if (list.has(clubId)) list.delete(clubId); else list.add(clubId);
  next.houseRules = { ...(next.houseRules || {}), cursed: [...list] };
  applyCurses(next.world, next.houseRules.cursed, POOL_BY_ID);
  return next;
}

// Off-season: actively look for a new job. Once per summer; the owners notice (−6 confidence).
export const LOOK_COST = 6;
export function lookForOffers(state, seed) {
  if (state.phase !== 'offseason' || !state.gm || state.gm.searched || state.gm.sacked) return state;
  const next = structuredClone(state);
  const verdict = next.gm.review?.verdict || 'met';
  const national = next.mode === 'nation';
  const found = jobOffers(next.world, { reputation: next.gm.reputation, currentClubId: national ? next.lastClub?.id : next.club.id, good: verdict !== 'missed', seed, extra: extraJobOffers(gmTrait(next)) });
  const have = new Set(next.gm.offers.map((o) => o.clubId));
  next.gm.offers = [...next.gm.offers, ...found.filter((o) => !have.has(o.clubId))];
  next.gm.searched = true;
  if (national) return next; // no owners to upset
  next.gm.confidence = scaleConfidence(next.gm.confidence, { ...next.gm.confidence, board: Math.max(0, (next.gm.confidence?.board ?? 60) - LOOK_COST) }, gmTrait(next));
  return next;
}

// ---------------------------------------------------------------------------
// Using off-season cards

// Everyone a signing card could bring: free agents and players at other clubs.
export function signingCandidates(state, tiers, scope) {
  const mine = new Set(ownedIds(state));
  const resting = new Set(Object.keys(state.world?.resting || {}));
  const nation = homeNation(state) || DIVISION_BY_ID[state.club.divisionId].code;
  const ok = (c) => !mine.has(c.id) && !resting.has(c.id) && tiers.includes(TIERS.indexOf(c.rarity));
  const all = PLAYER_CARDS.filter(ok);
  if (scope !== 'national') return all;
  const local = all.filter((c) => c.nation === nation);
  return local.length ? local : all;
}

// Which club (if any) currently holds a card.
export function holderOf(state, cardId) {
  return Object.values(state.world?.clubs || {}).find((c) => c.keyPlayers.includes(cardId)) || null;
}

// Card plays: every management card you play counts, up to the season's limit (8, +1 at
// Analytics level 3 and 5). The count resets when the season ends: summer plays count
// towards the season that follows.
export const cardPlaysLeft = (state) => Math.max(0, cardPlayLimit(state.facilities) - (state.cardPlays || 0));
export const cardPlays = (state) => ({ used: state.cardPlays || 0, limit: cardPlayLimit(state.facilities) });

// Checks whether a card can be used now, with a reason for the UI.
export function canUseOffseason(state, item) {
  const def = OFFSEASON_CARDS[item.type];
  if (!def) return { ok: false, reason: 'Unknown card.' };
  if (state.phase === 'seasonEnd') return { ok: false, reason: 'Collect the season rewards on Home first.' };
  if (def.summerOnly && state.phase !== 'offseason') return { ok: false, reason: 'Summer only: it prepares the start of a season.' };
  if (state.pendingOpen || state.pendingPick) return { ok: false, reason: 'Finish deciding on your new cards first.' };
  if (!cardPlaysLeft(state)) {
    const { used, limit } = cardPlays(state);
    return { ok: false, reason: `No card plays left (${used} / ${limit}). They reset when the season ends.` };
  }
  if (def.group === 'event' && state.seasonDeal) return { ok: false, reason: 'Pick it for free in the season deal (Home) instead.' };
  if ((def.group === 'event' || def.group === 'season') && state.activeEvent) return { ok: false, reason: 'One season event per season, and one is already active.' };
  if (def.effect && (state.clubEffects || []).some((e) => e.type === item.type)) return { ok: false, reason: `${def.name} is already running. Play it when it ends.` };
  if (def.facility === 'stadium') {
    const part = def.part || evolutionPart(state, item.rarity);
    if (!part) return { ok: false, reason: 'No stadium part this rarity can still raise.' };
    const level = partLevel(state, part);
    const t = tierIndex(item.rarity);
    if (level >= 5) return { ok: false, reason: 'Already at max level.' };
    if (constructionOf(state, 'stadium', part)) return { ok: false, reason: 'Building works are already under way on this part.' };
    if (t < 4 && level >= def.values[t]) return { ok: false, reason: `This rarity only builds up to level ${def.values[t]}. You're at ${level}.` };
  } else if (def.facility) {
    const level = lvl(state, def.facility);
    const t = tierIndex(item.rarity);
    const cap = def.values[t];
    if (level >= 5) return { ok: false, reason: 'Already at max level.' };
    if (constructionOf(state, def.facility)) return { ok: false, reason: 'Building works are already under way in this area.' };
    if (t < 4 && level >= cap) return { ok: false, reason: `This rarity only builds up to level ${cap}. You're at ${level}.` };
  }
  if (def.scope && !signingCandidates(state, SIGNING_TIERS[tierIndex(item.rarity)], def.scope).length) {
    return { ok: false, reason: 'Nobody available to sign right now.' };
  }
  return { ok: true };
}

// Management cards live in two places: transfer (and old event) cards in inventory.offseason,
// club cards in inventory.club. Both are played the same way.
export const findCard = (state, itemUid) => state.inventory.offseason.find((i) => i.uid === itemUid) || (state.inventory.club || []).find((i) => i.uid === itemUid) || null;
const removeItem = (next, itemUid) => {
  next.inventory.offseason = next.inventory.offseason.filter((i) => i.uid !== itemUid);
  next.inventory.club = (next.inventory.club || []).filter((i) => i.uid !== itemUid);
};

const TIER_PAY = { 1: 2, 2: 1.5, 3: 1 }; // Sponsor Night by league tier

// target: { playerId, coachRole, position, trait, formation, passive }
// Returns { state, message, success }. A card that works uses one of the season's card plays.
export function useOffseasonCard(state, itemUid, target = {}, seed = 1) {
  const r = playCard(state, itemUid, target, seed);
  if (r.success) r.state.cardPlays = (state.cardPlays || 0) + 1;
  return r;
}

function playCard(state, itemUid, target, seed) {
  const item = findCard(state, itemUid);
  if (!item) return { state, message: 'Card not found.' };
  const check = canUseOffseason(state, item);
  if (!check.ok) return { state, message: check.reason };
  const def = OFFSEASON_CARDS[item.type];
  const t = tierIndex(item.rarity);
  const v = def.values[t];
  const rng = makeRng(seed);
  const next = structuredClone(state);
  removeItem(next, itemUid);
  const player = target.playerId ? next.squad.find((c) => c.id === target.playerId) : null;
  const queue = (cards, source) => {
    next.pendingOpen = { source, cards, index: 0 };
  };

  const when = state.phase === 'season' ? 'for the rest of this season' : 'all next season';
  if (def.group === 'event' || def.group === 'season') {
    next.activeEvent = { type: item.type, rarity: item.rarity };
    next.seasonCard = seasonCardOf(item.type, item.rarity);
    return { state: next, message: `${def.name} is active ${when}.`, success: true };
  }
  if (def.facility) {
    const part = def.facility === 'stadium' ? def.part || evolutionPart(state, item.rarity) : null;
    return { state: next, message: raiseArea(next, def.facility, t === 4 ? 2 : 1, part), success: true };
  }
  // Temporary club cards that last a few games: one entry in state.clubEffects.
  if (def.effect) {
    const games = cardGames(item.type, item.rarity);
    next.clubEffects = [...(next.clubEffects || []), {
      id: item.uid, type: item.type, name: def.name, icon: def.icon, rarity: item.rarity, text: effectText(item.type, item.rarity),
      gamesLeft: games, games, kind: def.effect.kind, value: v, homeOnly: !!def.effect.homeOnly, ...(def.fans ? { fans: def.fans[t] } : {}),
    }];
    return { state: next, message: `${def.name}: ${cardText(item.type, item.rarity)}`, success: true };
  }

  switch (item.type) {
    case 'careerExtension': {
      const person = target.coachRole ? next.coaches[target.coachRole] : player;
      if (!person || person.matchesLeft == null) return { state, message: 'Pick a player or coach with a career count.' };
      person.matchesLeft += v;
      return { state: next, message: `${person.name}: +${v} matches.`, success: true };
    }
    case 'personalTrainer': {
      if (!player) return { state, message: 'Pick a player.' };
      player.att += v; player.def += v; player.phy += v;
      return { state: next, message: `${player.name}: +${v} to all stats.`, success: true };
    }
    case 'positionRetraining': {
      if (!player || !POSITIONS.includes(target.position) || target.position === player.pos) return { state, message: 'Pick a player and a new position.' };
      player.pos = target.position;
      player.att = Math.max(15, player.att - v); player.def = Math.max(15, player.def - v); player.phy = Math.max(30, player.phy - v);
      return { state: next, message: `${player.name} now plays ${target.position}.`, success: true };
    }
    case 'traitCoach': {
      if (!player) return { state, message: 'Pick a player.' };
      let trait = target.trait;
      if (!v || !trait) {
        const options = Object.keys(TRAITS).filter((k) => k !== player.trait && (k !== 'shotStopper' || player.pos === 'GK'));
        trait = rng.pick(options);
      }
      player.trait = trait;
      return { state: next, message: `${player.name} learned ${TRAITS[trait].name}.`, success: true };
    }
    case 'tacticalCourse': {
      const coach = next.coaches.coach;
      if (!coach || !target.formation) return { state, message: 'Pick a formation.' };
      coach.formation = target.formation;
      if (v && target.passive) coach.passive = target.passive;
      next.lineup = autoArrange(next.lineup.map((id) => next.squad.find((c) => c.id === id)), coach.formation);
      return { state: next, message: `${coach.name} now plays ${coach.formation}.`, success: true };
    }
    case 'sportsScience': {
      next.perks = { ...(next.perks || {}), shape: (next.perks?.shape || 0) + v };
      return { state: next, message: `Sports Science: +${next.perks.shape} team shape ${when}.`, success: true };
    }
    case 'sponsorNight': {
      const coins = Math.round(v * (TIER_PAY[next.club.level] || 1));
      next.coins += coins;
      track(next, 'income', 'Sponsor', coins);
      return { state: next, message: `Sponsor Night: +◎ ${coins}.`, success: true };
    }
    case 'teamBuilding': {
      next.cohesion = clamp((next.cohesion || 0) + v, 0, 100);
      return { state: next, message: `Team Building: cohesion ${next.cohesion}.`, success: true };
    }
    case 'pressCharm':
    case 'localHero': {
      const key = item.type === 'pressCharm' ? 'board' : 'fans';
      if (next.gm) next.gm.confidence = { ...START_CONFIDENCE, ...next.gm.confidence, [key]: clamp((next.gm.confidence?.[key] ?? START_CONFIDENCE[key]) + v, 0, 100) };
      return { state: next, message: `${def.name}: ${key === 'board' ? 'owners' : 'fans'} +${v}.`, success: true };
    }
    // v2.3 fan cards.
    case 'localEvent':
    case 'socialMedia': {
      const local = item.type === 'localEvent' ? v / 100 : 0;
      const global = item.type === 'socialMedia' ? v / 100 : 0;
      const before = fansOf(next);
      boostFansInto(next, { local, global });
      const after = fansOf(next);
      return { state: next, message: local ? `${def.name}: +${(after.local - before.local).toLocaleString('en')} local fans.` : `${def.name}: +${(after.global - before.global).toLocaleString('en')} fans worldwide.`, success: true };
    }
    case 'fanDay': {
      addHappinessInto(next, v);
      boostFansInto(next, { local: def.local[t] / 100, global: 0 });
      return { state: next, message: `${def.name}: happiness +${v}, local fans +${def.local[t]}%.`, success: true };
    }
    case 'stadiumTour': {
      const coins = Math.round(v * (TIER_PAY[next.club.level] || 1));
      next.coins += coins;
      track(next, 'income', 'Gate', coins);
      boostFansInto(next, { local: def.local[t] / 100, global: 0 });
      return { state: next, message: `${def.name}: +◎ ${coins} and local fans +${def.local[t]}%.`, success: true };
    }
    case 'internationalTour': {
      const coins = Math.round(def.coins[t] * (TIER_PAY[next.club.level] || 1));
      next.coins += coins;
      track(next, 'income', 'Sponsor', coins);
      boostFansInto(next, { local: 0, global: v / 100 });
      // Jet lag: team shape down for the first matches.
      next.clubEffects = [...(next.clubEffects || []), {
        id: item.uid, type: item.type, name: `${def.name} jet lag`, icon: def.icon, rarity: item.rarity, text: `${def.shape[t]} team shape.`,
        gamesLeft: def.shapeGames, games: def.shapeGames, kind: 'shape', value: def.shape[t], homeOnly: false,
      }];
      return { state: next, message: `${def.name}: fans worldwide +${v}%, +◎ ${coins}, and ${def.shape[t]} team shape for the first ${def.shapeGames} matches.`, success: true };
    }
    case 'boostCrate': {
      const got = [];
      for (let i = 0; i < v; i += 1) {
        const b = rng.pick(BOOST_IDS);
        next.inventory.boosts[b] = (next.inventory.boosts[b] || 0) + 1;
        got.push(BOOSTS[b].name);
      }
      return { state: next, message: `Boost Crate: ${got.join(', ')}.`, success: true };
    }
    case 'worldSigning':
    case 'nationalSigning': {
      const pick = rng.pick(signingCandidates(state, SIGNING_TIERS[t], def.scope));
      const from = holderOf(state, pick.id);
      queue([signedCard(state, pick)], from ? `Signed from ${from.name}` : 'Free agent');
      return { state: next, message: `${pick.name} ${from ? `agrees to leave ${from.name}` : 'is a free agent'} and wants to join you.`, success: true };
    }
    case 'veteranSigning': {
      const tier = Math.min(4, Math.max(1, t + 1));
      const options = signingCandidates(state, [tier], 'world');
      if (!options.length) return { state, message: 'Nobody available to sign right now.' };
      const card = structuredClone(rng.pick(options));
      const from = holderOf(state, card.id);
      card.matchesLeft = v;
      queue([card], from ? `Veteran from ${from.name}` : 'Veteran free agent');
      return { state: next, message: `${card.name} wants one last adventure.`, success: true };
    }
    case 'youthIntake': {
      if (!POSITIONS.includes(target.position)) return { state, message: 'Pick a position.' };
      const [found] = t > 0 ? academyCards(next, seed, { count: 1, tier: t, pos: target.position }) : [];
      const card = found && found.fallbackTier === undefined ? freshAcademy(found) : null;
      queue([card || youthPlayer(next, rng, target.position, t)], 'Youth Intake');
      return { state: next, message: card ? `${card.name} comes through the academy.` : 'A new youngster is ready.', success: true };
    }
    case 'goldenGeneration': {
      const found = academyCards(next, seed, { count: 2, tier: v })
        .map((c) => (c.fallbackTier !== undefined ? youthPlayer(next, rng, rng.pick(['DEF', 'MID', 'FWD']), v) : freshAcademy(c)));
      queue(found, 'Golden Generation');
      return { state: next, message: 'Your academy has produced two special talents!', success: true };
    }
    default:
      return { state, message: 'This card has no effect yet.' };
  }
}

// Academy cards of an exact rarity: the club's own legends first, then from elsewhere.
function academyCards(state, seed, { count, tier, pos = null }) {
  return userAcademyIntake(state.world, {
    level: null, bonusCards: count, exactTier: tier, pos, clubId: state.club.id,
    nation: DIVISION_BY_ID[state.club.divisionId].code, pools: CLUB_POOLS, poolById: POOL_BY_ID,
    allCards: PLAYER_CARDS, userIds: ownedIds(state), seed,
  });
}

// Academy graduates start fresh: a club legend coming through the academy has his full career
// ahead of him (the pool's matchesLeft), whatever an earlier spell elsewhere left.
// Generic academy cards ('academy' rarity) keep matchesLeft null: they never retire.
function freshAcademy(card) {
  const full = POOL_BY_ID[card.id]?.matchesLeft;
  return full != null && card.rarity !== 'academy' ? { ...card, matchesLeft: full } : card;
}

// A signing keeps the career he has left at his old club (free agents: what the world book says).
function signedCard(state, card) {
  const left = state.world?.cardLeft?.[card.id];
  return { ...structuredClone(card), matchesLeft: left ?? card.matchesLeft };
}

export const academyInfo = (level) => ({ count: ACADEMY_COUNT[level], best: TIERS[ACADEMY_MAX_TIER[level]] });

const YOUTH_RATING = [58, 64, 71, 78, 85];

function youthPlayer(state, rng, pos, tier) {
  const rating = YOUTH_RATING[tier] - 1 + rng.int(-1, 1) + Math.floor(lvl(state, 'academy') / 2);
  const card = makeGenericCard(rng, { id: `youth-${uid(state)}`, pos, rating, nation: homeNation(state) || undefined });
  card.rarity = rarityForOverall(overall(card));
  card.matchesLeft = 200 + rng.int(0, 40);
  card.youth = true;
  if (rng.next() < 0.5) card.trait = rng.pick(Object.keys(TRAITS).filter((k) => k !== 'shotStopper' || pos === 'GK'));
  return card;
}

// ---------------------------------------------------------------------------
// Career log: moves of the players you sign, release, retire or take with you (engine/careers.js).

const trackedPlayer = (state, id) => !!POOL_BY_ID[id] || !!state.playerStats?.[id] || !!state.careers?.[id];
const sourceMove = (source = '') => (/academy|youth|golden/i.test(source) ? 'a' : /signed|free agent|veteran/i.test(source) ? 's' : 'p');
function logMove(next, id, from, to, type) {
  if (!trackedPlayer(next, id)) return;
  const year = next.phase === 'offseason' ? (next.season?.year || 0) + 1 : (next.season?.year || 1);
  next.moves = recordMove(next.moves || {}, id, year, from, to, type);
}

// Older saves: fills in the club areas, card plays and the all-year Transfer Market.
// Safe to run on any save, any number of times.
export function migrateClubState(state) {
  if (!state || !state.club) return state;
  const next = { ...state };
  next.facilities = fullFacilities(state.facilities);
  if (typeof next.cardPlays !== 'number') next.cardPlays = 0;
  migrateBusinessInto(next); // v2.2: building works, ticket prices, sponsor contract, finance history
  if (next.world && next.club) { ensureStadiumInto(next); ensureFansInto(next); } // v2.3 stadium parts and fans
  if (!Array.isArray(next.clubEffects)) next.clubEffects = [];
  // Club cards became their own family (inventory.club, from club packs). Event cards stay in
  // inventory.offseason, for the season-card draw to pick up.
  if (state.inventory && (!state.inventory.club || !state.inventory.clubPacks || state.inventory.offseason?.some((i) => isClubCard(RENAMED_CARDS[i.type] || i.type)))) {
    const inv = { ...state.inventory, offseason: [...(state.inventory.offseason || [])], club: [...(state.inventory.club || [])], clubPacks: [...(state.inventory.clubPacks || [])] };
    const moving = inv.offseason.filter((i) => isClubCard(RENAMED_CARDS[i.type] || i.type));
    inv.offseason = inv.offseason.filter((i) => !moving.includes(i));
    inv.club.push(...moving.map((i) => ({ ...i, type: RENAMED_CARDS[i.type] || i.type })));
    next.inventory = inv;
    state = next;
  }
  if (state.inventory?.offseason?.some((i) => RENAMED_CARDS[i.type] || !OFFSEASON_CARDS[i.type])) {
    next.inventory = {
      ...state.inventory,
      offseason: state.inventory.offseason.map((i) => (RENAMED_CARDS[i.type] ? { ...i, type: RENAMED_CARDS[i.type] } : i)).filter((i) => OFFSEASON_CARDS[i.type]),
    };
  }
  if (next.market?.offers) {
    next.market = { ...next.market, offers: next.market.offers.filter((o) => OFFSEASON_CARDS[RENAMED_CARDS[o.type] || o.type]).map((o) => ({ ...o, type: RENAMED_CARDS[o.type] || o.type })) };
    if (next.market.round == null) next.market.round = Math.floor((next.season?.matchday || 0) / MARKET_EVERY);
    // The market sells transfer cards only now: an older market is restocked.
    if (next.market.offers.some((o) => OFFSEASON_CARDS[o.type].group !== 'transfer') && (next.phase === 'season' || next.phase === 'offseason')) {
      const restocked = makeMarket(next, makeRng((next.season?.year || 1) * 37 + (next.season?.matchday || 0)), next.phase === 'season' ? 'season' : 'summer');
      next.market = { ...restocked, round: next.market.round, fresh: next.market.fresh };
    }
  }
  if (!next.market && (next.phase === 'season' || next.phase === 'offseason')) {
    next.market = makeMarket(next, makeRng((next.season?.year || 1) * 31 + (next.season?.matchday || 0)), next.phase === 'season' ? 'season' : 'summer');
  }
  // Season cards (v2.2): an event already active is this season's card; a summer that opened
  // before season cards existed gets its deal now.
  if (next.seasonCard === undefined) {
    next.seasonCard = next.activeEvent ? seasonCardOf(next.activeEvent.type, next.activeEvent.rarity) : null;
    if (next.phase === 'offseason' && !next.activeEvent && !next.seasonDeal) {
      next.seasonDeal = { year: next.season?.year || 1, hand: dealHand(next, makeRng((next.season?.year || 1) * 97 + 5)), redraws: 0 };
    }
  }
  if (next.gm && next.gm.trait === undefined) next.gm = { ...next.gm, trait: null }; // careers from before GM cards: "No card"
  return next;
}

// ---------------------------------------------------------------------------
// Saving (browser storage; the game still works when storage is unavailable)

const KEY = 'football-cards-save-v3';

export function loadClubState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.version === SAVE_VERSION ? migrateClubState(parsed) : null;
  } catch {
    return null;
  }
}

export function saveClubState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage blocked or full: keep playing without saving.
  }
}

export function clearClubState() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
