import { PHILOSOPHIES, clubIdentity } from '../data/philosophies.js';
// Club squads: a few named cards plus generic Common players (surname only).
import { makeRng } from './rng.js';
import { overall, slotFit, FORMATIONS, rarityForOverall } from './cards.js';
import { TOP_CLUBS } from '../data/world/structure.js';

export const SURNAMES = [
  'Moreno', 'Silva', 'Keller', 'Rossi', 'Novak', 'Duarte', 'Brandt', 'Lindqvist', 'Costa', 'Varga', 'Marín', 'Okafor',
  'Petit', 'Haas', 'Blanco', 'Ferri', 'Santos', 'Weber', 'Cruz', 'Navarro', 'Lopes', 'Mendes', 'Herrera', 'Kovač',
  'Jansen', 'Larsen', 'Moretti', 'Dubois', 'Schulz', 'Pereira', 'Alonso', 'Romero', 'Ivanov', 'Yilmaz', 'Nakamura',
  'Kim', 'Mensah', 'Diallo', 'Haddad', 'Soto', 'Vidal', 'Gallo', 'Fischer', 'Bakker', 'Nilsson', 'Rocha', 'Vega',
  'Castro', 'Ortiz', 'Ramos', 'Molina', 'Suárez', 'Bruno', 'Conti', 'Lambert', 'Roux', 'Hoffmann', 'Visser', 'Dahl',
  'Barros', 'Pinto', 'Acosta', 'Medina', 'Aguilar', 'Salah', 'Adeyemi', 'Tanaka', 'Park', 'Benali', 'Toure', 'Kaya',
];

// First names, so two generic players rarely share a full name ("Yilmaz" at two clubs before v2.7).
export const FIRST_NAMES = [
  'Marco', 'Luis', 'Jonas', 'Pablo', 'Mateo', 'Hugo', 'Leon', 'Nico', 'Dario', 'Emil', 'Tomás', 'Rafa', 'Ivan', 'Milan',
  'Yusuf', 'Kenji', 'Min-jun', 'Kofi', 'Amadou', 'Omar', 'Diego', 'Bruno', 'Felipe', 'Andrés', 'Sergio', 'Julien',
  'Théo', 'Lukas', 'Finn', 'Sven', 'Erik', 'Joao', 'Tiago', 'Rui', 'Enzo', 'Franco', 'Gabriel', 'Samuel', 'Daniel',
  'Adrián', 'Carlos', 'Javi', 'Iker', 'Pedro', 'Álvaro', 'Víctor', 'Simon', 'Noah', 'Elias', 'Aaron', 'Karim', 'Ismael',
  'Moussa', 'Sadio', 'Hiro', 'Ren', 'Jae', 'Emre', 'Can', 'Stefan', 'Luka', 'Petar', 'Marek', 'Jan', 'Oskar', 'Anton',
];
const fullName = (first, surname) => `${first} ${surname}`;

const STAT_SHAPE = {
  GK: { att: -38, def: 3, phy: -5 },
  DEF: { att: -16, def: 4, phy: 1 },
  MID: { att: 1, def: -3, phy: 2 },
  FWD: { att: 5, def: -28, phy: 0 },
};

// Generic players by division. v2.5: a real step between levels (60/58/56 before, all Common):
// level 1 generics are Uncommon, the giants' Rare, so a promoted squad meets a tougher league.
export const FILLER_RATING = { 1: 70, 2: 66, 3: 56 };
export const GIANT_FILLER = 74;
export const fillerFor = (club) => (TOP_CLUBS.includes(club.id) ? GIANT_FILLER : FILLER_RATING[club.level]);
// The OVR band each generic rarity must land in.
const BAND = { common: [55, 61], uncommon: [62, 67], rare: [68, 74] };
export const AI_SETTLED_BONUS = 0.1;
// Higher divisions are tougher: their AI squads play with more of an edge.
export const AI_SETTLED_BY_LEVEL = { 1: 0.09, 2: 0.11, 3: 0.08 };
export const AI_FIT_BONUS = 0.02;

export function genericName(rng, used = new Set()) {
  let name = rng.pick(SURNAMES);
  for (let i = 0; i < 30 && used.has(name); i += 1) name = rng.pick(SURNAMES);
  used.add(name);
  return name;
}
const genericFullName = (rng, used) => { const surname = genericName(rng, used); return fullName(rng.pick(FIRST_NAMES), surname); };

// nation is optional: generic cards carry none unless the caller passes one (no flag shown).
export function makeGenericCard(rng, { id, pos, rating, rarity: given, used, nation }) {
  const rarity = given || (rating >= 68 ? 'rare' : rating >= 62 ? 'uncommon' : 'common');
  const shape = STAT_SHAPE[pos];
  let card;
  for (let tries = 0; tries < 12; tries += 1) {
    const spread = () => rng.int(-2, 2);
    card = {
      id,
      name: genericFullName(rng, used),
      pos,
      rarity,
      att: Math.max(15, rating + shape.att + spread()),
      def: Math.max(15, rating + shape.def + spread()),
      phy: Math.max(30, rating + shape.phy + spread()),
      trait: null,
      matchesLeft: rarity === 'academy' ? null : 150 + rng.int(0, 50),
      generic: true,
      ...(nation ? { nation } : {}),
    };
    const ovr = overall(card);
    const band = given ? null : BAND[rarity];
    if (!band || (ovr >= band[0] && ovr <= band[1])) break;
    used?.delete(card.name.split(' ').slice(-1)[0]);
  }
  return card;
}

// Picks the starting 7 for a formation from the named cards, filling gaps with generics.
// Returns { lineup: [card x7], bench: [card x3] }.
export function pickSquad(named, formation, fillerRating, rng, idPrefix) {
  const slots = FORMATIONS[formation];
  const used = new Set(named.map((c) => c.name.split(' ').slice(-1)[0]));
  const left = [...named];
  const lineup = slots.map((slot, i) => {
    let bestIdx = -1;
    let best = fillerRating + 0.5;
    left.forEach((c, idx) => {
      const v = overall(c) * slotFit(c.pos, slot.pos);
      if (v > best) { best = v; bestIdx = idx; }
    });
    if (bestIdx >= 0) return left.splice(bestIdx, 1)[0];
    return makeGenericCard(rng, { id: `${idPrefix}-s${i}`, pos: slot.pos, rating: fillerRating, used });
  });
  const bench = left.slice(0, 3);
  const benchPos = ['GK', 'DEF', 'MID', 'FWD'];
  let k = 0;
  while (bench.length < 3) {
    const pos = benchPos.find((p) => !bench.some((b) => b.pos === p)) || benchPos[k % 4];
    bench.push(makeGenericCard(rng, { id: `${idPrefix}-b${k}`, pos, rating: fillerRating - 1, used }));
    k += 1;
  }
  return { lineup, bench };
}

// ---------------------------------------------------------------------------
// The squad an AI club fields all season: its named cards plus generic players who keep the
// same name and id from game to game, so their goals add up in the scorer tables like yours do.
// A generic player holds his shirt for GENERIC_CAREER seasons, then a new one takes it.
export const hashId = (str) => [...str].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const GENERIC_CAREER = 7;
const squadCache = new Map();
const lastName = (c) => c.name.split(' ').slice(-1)[0];

export function clubSquad(club, poolById, year = 0) {
  const key = `${year}|${club.level}|${club.formation}|${(club.keyPlayers || []).join(',')}`;
  const hit = squadCache.get(club.id);
  if (hit && hit.key === key) return hit.squad;
  const named = (club.keyPlayers || []).map((id) => poolById[id]).filter(Boolean);
  const squad = pickSquad(named, club.formation, fillerFor(club), makeRng(hashId(club.id)), club.id);
  const used = new Set(named.map(lastName));
  for (const c of [...squad.lineup, ...squad.bench]) {
    if (!c.generic) continue;
    const gen = Math.floor((year + (hashId(c.id) % GENERIC_CAREER)) / GENERIC_CAREER);
    let n = hashId(`${c.id}:${gen}`) % SURNAMES.length;
    for (let i = 0; i < SURNAMES.length && used.has(SURNAMES[n]); i += 1) n = (n + 1) % SURNAMES.length;
    used.add(SURNAMES[n]);
    c.name = fullName(FIRST_NAMES[hashId(`${c.id}:${gen}:f`) % FIRST_NAMES.length], SURNAMES[n]);
    c.id = `${c.id}-${gen}`;
  }
  squadCache.set(club.id, { key, squad });
  return squad;
}

// An AI generic player's id is '<clubId>-s<slot>-<generation>' (starters) or '-b<n>-' (bench).
export function genericHolder(world, id, poolById) {
  const m = /^(.+)-[sb]\d+-\d+$/.exec(id || '');
  const club = m && world?.clubs?.[m[1]];
  if (!club) return null;
  const { lineup, bench } = clubSquad(club, poolById, world.year || 0);
  const card = [...lineup, ...bench].find((c) => c.id === id);
  return card ? { card, clubId: club.id } : null;
}

// Average OVR of the starting 7, adjusted for position fit. Drives the fast sim.
export function squadStrength(lineup, formation) {
  const slots = FORMATIONS[formation];
  return Math.round((lineup.reduce((s, c, i) => s + overall(c) * slotFit(c.pos, slots[i].pos), 0) / lineup.length) * 10) / 10;
}

// club: { id, name, short, colors, formation, coach, keyPlayers: [card], level }
export function buildAiTeam(club, seed = 7) {
  const rng = makeRng(seed);
  const formation = club.formation || '2-3-1';
  const filler = (club.level ? fillerFor(club) : null) ?? (club.rating ? Math.min(61, Math.max(55, club.rating - 10)) : 57);
  // club.squad: the club's season squad (clubSquad above); without it, generics are made on the spot.
  const { lineup, bench } = club.squad || pickSquad(club.keyPlayers || [], formation, filler, rng, club.id);
  return {
    id: club.id,
    name: club.name,
    short: club.short,
    colors: club.colors,
    formation,
    players: [...lineup, ...bench],
    lineup: lineup.map((c) => c.id),
    bench: bench.map((c) => c.id),
    coach: club.coach || null,
    assistant: null,
    loadout: [],
    isAI: true,
    tactics: aiTactics(club, seed),
    // AI clubs' coaches suit their club's identity: a good, not perfect, fit.
    fit: { style: clubIdentity(club), distance: 1, bonus: AI_FIT_BONUS },
    // AI squads play together all season: the same edge your cohesion gives you.
    mods: { all: club.settled ?? AI_SETTLED_BY_LEVEL[club.level] ?? AI_SETTLED_BONUS },
  };
}

// Each AI club plays its identity (see data/philosophies.js).
export function aiTactics(club) {
  return { ...PHILOSOPHIES[clubIdentity(club)].t };
}
