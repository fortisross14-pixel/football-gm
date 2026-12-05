import React, { useEffect, useRef, useState } from 'react';
import { createMatch } from './engine/match.js';
import { randomSeed } from './engine/rng.js';
import { clubById, aiTeamFor } from './engine/season.js';
import {
  newClubState, buildUserTeam, matchRewards, applyMatch,
  buyPack, buyBoostPack, openOwnedPack, keepPending, mergePending, discardPending, closeSeason, buyMarketCard,
  startNextSeason, useOffseasonCard, seeMarket, POOL_BY_ID, nextUserGame, acceptOffer, discardCommons, lookForOffers, toggleCurse,
  setTicketPrice, signKit, signSponsorDeal, signTv, markOffseasonStep, dealsPending,
  pickSeasonCard, redrawSeasonCards,
  buyClubPack, openOwnedClubPack, pickClubCard, applyNationalMatch, simNationalGame, takeNationalJob, dismissCelebration,
} from './state/club.js';
import { Crest, BadgesContext } from './ui/Art.jsx';
import { clubVars } from './ui/clubTheme.js';
import Home from './ui/Home.jsx';
import Squad from './ui/Squad.jsx';
import PreMatch from './ui/PreMatch.jsx';
import Match from './ui/Match.jsx';
import Result from './ui/Result.jsx';
import Competitions, { Competition } from './ui/Competitions.jsx';
import PackOpening from './ui/PackOpening.jsx';
import Champions from './ui/Champions.jsx';
import ClubPackOpening from './ui/ClubPackOpening.jsx';
import Club from './ui/Club.jsx';
import OffseasonFlow from './ui/Offseason.jsx';
import Career from './ui/Career.jsx';
import Menu, { SettingsSheet } from './ui/Menu.jsx';
import NewCareer from './ui/NewCareer.jsx';
import Tip from './ui/Tip.jsx';
import { markRead, pushInbox } from './state/chronicle.js';
import { NationalTeam, NationPreMatch, NationHome } from './ui/Nation.jsx';
import { userNationTeam, aiNationTeam } from './state/national.js';
import { nationFlag } from './engine/intl.js';
import Team, { HouseRules } from './ui/Team.jsx';
import World from './ui/World.jsx';
import Player from './ui/Player.jsx';
import Manager from './ui/Manager.jsx';
import CardsHub from './ui/CardsHub.jsx';
import { NavContext, LeagueLink, resetSticky } from './ui/nav.jsx';
import Sheet from './ui/Sheet.jsx';
import { loadSlot, saveSlot, loadSettings, saveSettings } from './state/storage.js';

// One-time hints, shown the first time each screen opens.
const TIPS = {
  home: 'This is your club. Play your next match from here. Your board objective sits under the fixture, so keep an eye on it.',
  squad: 'Tap a card, then another, to swap them. Your 5 reserves sit under the pitch. Tactics and Shape (cohesion, time on the field) have their own tabs.',
  cards: 'Owned: your players, items and the album. Shop: player packs, boost packs and, after the season, the Transfer Market.',
  league: 'Every league in the world plays each matchday. Tap any club to see its page, and open History for champions, top scorers, MVPs and Golden Gloves by season.',
  world: 'The wider world: manager rankings, the strongest clubs, all-time records and the Hall of Fame.',
  club: 'Your club: what the owners want, the ten areas and their building works, money in and out, the kit, sponsor and TV deals, ticket prices and the trophy cabinet.',
  summer: 'The off-season, step by step: last season, your season card, then next season\'s jersey, sponsor and TV deals, and a meeting with the CEO. Signing a deal is final.',
  career: 'Your reputation decides which clubs will hire you. A new club welcomes you with a pack (Bronze, Silver or Gold by its level) and your boost cards move with you. Keep the owners and fans happy: if job security ends a season under 30, or you miss the objective twice, you are sacked.',
  opening: 'New card! Keep it (pick who it replaces), merge a duplicate for +1★, or discard it for coins.',
};

// short: the label on the phone tab bar and the tablet rail; label: the laptop sidebar.
const TABS = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'squad', label: 'Squad', icon: '◫' },
  { id: 'club', label: 'Club', icon: '♜' },
  { id: 'cards', label: 'Cards', icon: '▤' },
  { id: 'league', label: 'Competitions', short: 'Comps', icon: '≡' },
  { id: 'world', label: 'World', icon: '◍' },
];

// Root: main menu, new career, or a game in a save slot.
export default function App() {
  const [view, setView] = useState({ name: 'menu' });
  const [settings, setSettingsState] = useState(loadSettings);
  const setSettings = (s) => { setSettingsState(s); saveSettings(s); };
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', !!settings.reduceMotion);
  }, [settings.reduceMotion]);

  const badges = settings.realBadges !== false;
  if (view.name === 'menu') {
    return (
      <BadgesContext.Provider value={badges}>
      <Menu
        settings={settings}
        setSettings={setSettings}
        onContinue={(n) => { const st = loadSlot(n); if (st) setView({ name: 'game', slot: n, state: st }); }}
        onNew={(n) => setView({ name: 'new', slot: n })}
        onImport={(n, st) => { saveSlot(n, st); setView({ name: 'game', slot: n, state: st }); }}
      />
      </BadgesContext.Provider>
    );
  }
  if (view.name === 'new') {
    return (
      <NewCareer
        onCancel={() => setView({ name: 'menu' })}
        onStart={(opts) => {
          const st = newClubState(randomSeed(), opts);
          saveSlot(view.slot, st);
          setView({ name: 'game', slot: view.slot, state: st });
        }}
      />
    );
  }
  return (
    <BadgesContext.Provider value={badges}>
      <Game key={view.slot} slot={view.slot} initial={view.state} settings={settings} setSettings={setSettings} onExit={() => setView({ name: 'menu' })} />
    </BadgesContext.Provider>
  );
}

function Game({ slot, initial, settings, setSettings, onExit }) {
  const [state, setState] = useState(initial);
  const [screen, setScreen] = useState('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const saveTimer = useRef(null);
  const [loadout, setLoadout] = useState([]);
  const [live, setLive] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [toast, setToast] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [leagueNav, setLeagueNav] = useState(null);
  // Detail pages (club, player, manager) stack up: Back returns to where you came from.
  const [detail, setDetail] = useState({});
  const backStack = useRef([]);
  const openDetail = (name, d) => {
    backStack.current = [...backStack.current, { screen, detail, y: window.scrollY }].slice(-30);
    setDetail(d);
    setScreen(name);
    window.scrollTo(0, 0);
  };
  const goBack = () => {
    const prev = backStack.current.pop();
    if (!prev) { setScreen('home'); return; }
    setDetail(prev.detail);
    setScreen(prev.screen);
    requestAnimationFrame(() => window.scrollTo(0, prev.y || 0));
  };
  const setTab = (tab) => setDetail((d) => ({ ...d, tab }));
  const teamId = screen === 'team' ? detail.teamId : null;
  const nav = {
    openClub: (id, tab) => openDetail('team', { teamId: id, tab }),
    openPlayer: (id, name) => openDetail('player', { playerId: id, name }),
    openManager: (key) => openDetail('manager', { mkey: key }),
    openLeague: (divId, tab = 'table') => openDetail('comp', { comp: { type: 'league', id: divId }, tab, k: Date.now() }),
    openComp: (comp, tab) => openDetail('comp', { comp, tab, k: Date.now() }),
  };

  // Save shortly after every change (and right away when leaving).
  useEffect(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveSlot(slot, state), 1200);
    return () => clearTimeout(saveTimer.current);
  }, [state, slot]);
  const exit = () => { clearTimeout(saveTimer.current); saveSlot(slot, state); onExit(); };
  const seeTip = (id) => setState((s) => ({ ...s, seenTips: [...(s.seenTips || []), id] }));
  const tip = (id) => settings.tips && !(state.seenTips || []).includes(id) ? id : null;
  useEffect(() => { if (!['team', 'player', 'manager'].includes(screen)) window.scrollTo(0, 0); }, [screen]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  // The off-season flow only exists in the summer (e.g. after kick-off, back to Home).
  useEffect(() => { if (screen === 'summer' && state.phase !== 'offseason') setScreen('home'); }, [screen, state.phase]);

  const fixture = nextUserGame(state);
  const opponent = fixture ? (fixture.national ? fixture.opponent : clubById(state.world, fixture.opponentId)) : null;

  const kickoff = () => {
    const seed = randomSeed();
    if (fixture.national) {
      // National team: your call-ups and coach against the other federation's best.
      const userHome = fixture.homeId === `nat-${fixture.nation}`;
      const user = userNationTeam(state, POOL_BY_ID, userHome && !fixture.neutral);
      const ai = aiNationTeam(state, fixture.opponentNation, POOL_BY_ID);
      const [home, away] = userHome ? [user, ai] : [ai, user];
      const match = createMatch({ home, away, seed, context: { competition: 'national', knockout: fixture.knockout, neutral: fixture.neutral } });
      setLive({ match, userSide: userHome ? 0 : 1, game: fixture });
      setScreen('match');
      return;
    }
    // The competition's home side goes first, so scores line up with the fixture.
    const userHomeSide = fixture.homeId === state.club.id;
    const user = buildUserTeam(state, loadout, userHomeSide && !fixture.neutral);
    const ai = aiTeamFor(state.world, opponent.id, POOL_BY_ID, seed);
    const [home, away] = userHomeSide ? [user, ai] : [ai, user];
    const match = createMatch({ home, away, seed, context: { competition: fixture.competition, knockout: fixture.knockout, neutral: fixture.neutral } });
    setLive({ match, userSide: userHomeSide ? 0 : 1, game: fixture });
    setScreen('match');
  };

  const finish = (match) => {
    const { userSide, game } = live;
    if (game.national) {
      setState(applyNationalMatch(state, match, userSide, randomSeed()));
      setOutcome({ match, userSide, rewards: { total: 0, items: [], national: true }, retired: [], boostReward: null, coinsAfter: state.coins });
      setScreen('result');
      return;
    }
    const rewards = matchRewards(state, match, userSide, game);
    const applied = applyMatch(state, match, userSide, opponent, rewards, randomSeed(), game);
    setState(applied.state);
    setOutcome({ match, userSide, rewards, retired: applied.retired, boostReward: applied.boostReward, coinsAfter: applied.state.coins });
    setLoadout([]);
    setScreen('result');
  };

  const deal = (r) => { setState(r.state); setToast({ text: r.message, tone: r.success ? 'good' : 'bad' }); };
  const pickSeason = (key) => setState((s) => pickSeasonCard(s, key, randomSeed()));
  const redrawSeason = () => setState((s) => redrawSeasonCards(s, randomSeed()));
  const useCard = (itemUid, target) => {
    const r = useOffseasonCard(state, itemUid, target, randomSeed());
    if (r.success !== false && r.message && r.state !== state) pushInbox(r.state, 'club', r.message.split(':')[0], r.message);
    setState(r.state);
    setToast({ text: r.message, tone: r.success === false ? 'bad' : 'good' });
  };

  // A national team instead of a club: no Club or Cards tabs, Squad is the national squad.
  const national = state.mode === 'nation';
  // A trophy just won: the Champions screen comes before anything else (never over a live match).
  const celebrating = !!state.celebration && screen !== 'match';
  const tabs = national ? TABS.filter((t) => !['club', 'cards'].includes(t.id)) : TABS;
  const isTab = TABS.some((t) => t.id === screen) || ['club', 'career', 'team', 'player', 'manager', 'shop', 'comp', 'summer', 'nation'].includes(screen);

  return (
    <NavContext.Provider value={nav}>
    <div className={`app${isTab ? ' app--tabs' : ''} app--${screen}`}>
      {screen !== 'match' && (
        <header className="topbar" style={clubVars(state.club)}>
          <button type="button" className="topbar__crest" onClick={() => setScreen(national ? 'squad' : 'club')} aria-label={national ? 'National team' : 'Club details'}>
            {national ? <span className="nation-flag" aria-hidden="true">{nationFlag(state.nationJob.code)}</span> : <Crest colors={state.club.colors} short={state.club.short} size={30} id={state.club.id} />}
          </button>
          <div className="topbar__club">
            <b>{state.club.name}</b>
            <span>{national ? 'National team' : <LeagueLink divId={state.club.divisionId}>{state.club.division}</LeagueLink>}</span>
          </div>
          <i className="club-stripes" aria-hidden="true" />
          <div className="topbar__coins" aria-label="Coins"><span key={state.coins} className="coin-bump">◎ {state.coins.toLocaleString()}</span></div>
          <button type="button" className="icon-btn topbar__menu" onClick={() => setMenuOpen(true)} aria-label="Menu">☰</button>
        </header>
      )}

      <main>
        {screen === 'home' && national && (
          <NationHome
            state={state}
            onPlay={() => setScreen('prematch')}
            onClose={() => setState((s) => closeSeason(s, randomSeed()))}
            onStart={() => setState((s) => startNextSeason(s, randomSeed()))}
            goTo={setScreen}
          />
        )}
        {screen === 'home' && !national && (
          <Home
            state={state}
            onPlay={() => setScreen('prematch')}
            onCloseSeason={() => { setState((s) => closeSeason(s, randomSeed())); setScreen('summer'); }}
            onStartSeason={() => setState((s) => startNextSeason(s, randomSeed()))}
            goTo={setScreen}
          />
        )}
        {screen === 'summer' && state.phase === 'offseason' && (
          <OffseasonFlow
            state={state}
            onSeen={(id) => setState((s) => markOffseasonStep(s, id))}
            onSignKit={(id, design) => deal(signKit(state, id, design))}
            onSignSponsor={(id) => deal(signSponsorDeal(state, id))}
            onSignTv={(id) => deal(signTv(state, id))}
            onPickSeason={pickSeason}
            onRedrawSeason={redrawSeason}
            onStart={() => { setState((s) => startNextSeason(s, randomSeed())); setScreen('home'); }}
            onBack={() => setScreen('home')}
            goTo={setScreen}
          />
        )}
        {screen === 'squad' && (national ? <NationalTeam state={state} setState={setState} /> : <Squad state={state} setState={setState} />)}
        {(screen === 'cards' || screen === 'shop') && (
          <CardsHub
            key={screen}
            state={state}
            initial={screen === 'shop' ? 'shop' : 'owned'}
            collectionProps={{
              onOpenPack: (i) => setState((s) => openOwnedPack(s, i, randomSeed())),
              onOpenClubPack: (i) => setState((s) => openOwnedClubPack(s, i, randomSeed())),
              onUseCard: useCard,
              onPickSeason: pickSeason,
              onRedrawSeason: redrawSeason,
            }}
            shopProps={{
              onBuyPack: (id) => setState((s) => buyPack(s, id, randomSeed())),
              onBuyBoostPack: (id) => { const r = buyBoostPack(state, id, randomSeed()); setState(r.state); return r.got; },
              onBuyOffer: (uid) => setState((s) => buyMarketCard(s, uid)),
              onSeeMarket: () => setState((s) => seeMarket(s)),
              onBuyClubPack: (id) => setState((s) => buyClubPack(s, id, randomSeed())),
            }}
          />
        )}
        {screen === 'world' && <World state={state} />}
        {screen === 'league' && <Competitions state={state} />}
        {screen === 'comp' && detail.comp && <Competition key={detail.k} state={state} comp={detail.comp} tab={detail.tab} onBack={goBack} />}
        {screen === 'team' && teamId && state.world.clubs[teamId] && <Team key={teamId} state={state} clubId={teamId} tab={detail.tab} onTab={setTab} onBack={goBack} onCurse={(id) => setState((s) => toggleCurse(s, id))} />}
        {screen === 'player' && detail.playerId && <Player key={detail.playerId} state={state} playerId={detail.playerId} fallbackName={detail.name} tab={detail.tab} onTab={setTab} onBack={goBack} />}
        {screen === 'manager' && detail.mkey && <Manager key={detail.mkey} state={state} mkey={detail.mkey} tab={detail.tab} onTab={setTab} onBack={goBack} />}
        {screen === 'club' && (
          <Club
            state={state}
            onMarket={() => setScreen('shop')}
            onTicket={(id) => setState((s) => setTicketPrice(s, id))}
            onSummer={() => setScreen('summer')}
          />
        )}
        {screen === 'career' && (
          <Career
            state={state}
            onBack={() => setScreen('home')}
            onLook={() => setState((s) => lookForOffers(s, randomSeed()))}
            onRead={(id) => setState((s) => markRead(s, id))}
            onAccept={(clubId, keys) => {
              setState((s) => acceptOffer(s, clubId, keys, randomSeed()));
              setToast({ text: 'New club, new challenge. Your boosts came with you.', tone: 'good' });
              setScreen('home');
            }}
            onAcceptNation={(code) => {
              setState((s) => takeNationalJob(s, code));
              setToast({ text: 'New job: pick your head coach and your 12 for the year.', tone: 'good' });
              setScreen('squad');
            }}
            onManageNation={() => setScreen('squad')}
          />
        )}
        {screen === 'nation' && <NationalTeam state={state} setState={setState} onBack={() => setScreen('home')} />}
        {screen === 'prematch' && fixture?.national && (
          <NationPreMatch
            state={state}
            fixture={fixture}
            onStart={kickoff}
            onSim={() => { setState((s) => simNationalGame(s, randomSeed())); setToast({ text: 'Simulated. See the result in your national team page.', tone: 'good' }); setScreen('home'); }}
            onBack={() => setScreen('home')}
            onEdit={() => setScreen('nation')}
          />
        )}
        {screen === 'prematch' && fixture && !fixture.national && (
          <PreMatch
            state={state}
            opponent={opponent}
            setup={{ home: fixture.isHome || (fixture.neutral && fixture.homeId === state.club.id), label: fixture.label, competition: fixture.competition }}
            loadout={loadout}
            setLoadout={setLoadout}
            onStart={kickoff}
            onBack={() => setScreen('home')}
          />
        )}
        {screen === 'match' && live && <Match initial={live.match} userSide={live.userSide} onFinish={finish} settings={settings} showTip={tip('match')} onTipSeen={() => seeTip('match')} />}
        {screen === 'result' && outcome && <Result {...outcome} onDone={() => setScreen('home')} />}
      </main>

      {isTab && (
        <nav className="tabbar" aria-label="Main">
          {tabs.map((t) => (
            <button key={t.id} type="button" className={screen === t.id || (t.id === 'home' && screen === 'summer') || (t.id === 'cards' && screen === 'shop') || (t.id === 'league' && screen === 'comp') ? 'is-on' : ''} onClick={() => { if (t.id === 'league') setLeagueNav(null); backStack.current = []; resetSticky(); setScreen(t.id); }}>
              <span className="tabbar__icon" aria-hidden="true">{t.icon}</span>
              <span className="tabbar__label">{t.short ? <><span className="tabbar__short">{t.short}</span><span className="tabbar__full">{t.label}</span></> : t.label}</span>
              {t.id === 'cards' && (state.inventory.packs.length > 0 || (state.inventory.clubPacks || []).length > 0 || state.phase === 'offseason') && <i className="tabbar__dot" />}
              {t.id === 'home' && dealsPending(state).length > 0 && <i className="tabbar__dot" />}
            </button>
          ))}
        </nav>
      )}

      {celebrating && <Champions state={state} onDone={() => setState((s) => dismissCelebration(s))} />}

      {state.pendingOpen && !celebrating && screen !== 'match' && (
        <PackOpening
          state={state}
          onKeep={(opts) => setState((s) => keepPending(s, opts))}
          onMerge={() => setState((s) => mergePending(s))}
          onDiscard={() => setState((s) => discardPending(s))}
          onDiscardCommons={() => setState((s) => discardCommons(s))}
          reduceMotion={settings.reduceMotion}
        />
      )}

      {state.pendingPick && !state.pendingOpen && !celebrating && screen !== 'match' && (
        <ClubPackOpening
          state={state}
          onPick={(i) => {
            const card = state.pendingPick.cards[i];
            setState((s) => pickClubCard(s, i));
            if (card) setToast({ text: 'Club card kept: play it from Cards → Club.', tone: 'good' });
          }}
          reduceMotion={settings.reduceMotion}
        />
      )}

      {toast && <div className={`toast toast--${toast.tone}`} role="status">{toast.text}</div>}

      {isTab && tip(screen) && TIPS[screen] && <Tip text={TIPS[screen]} onClose={() => seeTip(screen)} />}
      {state.pendingOpen && !celebrating && screen !== 'match' && tip('opening') && <Tip text={TIPS.opening} onClose={() => seeTip('opening')} top />}

      {menuOpen && (
        <Sheet title="Menu" onClose={() => setMenuOpen(false)}>
          <div className="menu-sheet">
            <p className="hint">{state.gmName} · {state.club.name} · saved automatically in slot {slot}.</p>
            <button type="button" className="btn btn--ghost btn--block" onClick={() => { setMenuOpen(false); setScreen('career'); }}>Career</button>
            <button type="button" className="btn btn--ghost btn--block" onClick={() => { setMenuOpen(false); setScreen('club'); }}>Club &amp; trophies</button>
            <button type="button" className="btn btn--ghost btn--block" onClick={() => { setMenuOpen(false); setSettingsOpen(true); }}>Settings</button>
            <button type="button" className="btn btn--ghost btn--block" onClick={() => { setMenuOpen(false); setRulesOpen(true); }}>House rules</button>
            <button type="button" className="btn btn--ghost btn--block" onClick={() => setState((s) => ({ ...s, seenTips: [] }))}>Show tips again</button>
            <button type="button" className="btn btn--primary btn--block" onClick={exit}>Save & exit to main menu</button>
          </div>
        </Sheet>
      )}
      {rulesOpen && (
        <Sheet title="House rules" onClose={() => setRulesOpen(false)}>
          <HouseRules state={state} onToggle={(id) => setState((s) => toggleCurse(s, id))} />
        </Sheet>
      )}
      {settingsOpen && <SettingsSheet settings={settings} setSettings={setSettings} onClose={() => setSettingsOpen(false)} />}
    </div>
    </NavContext.Provider>
  );
}
