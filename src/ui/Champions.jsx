import React, { useEffect, useState } from 'react';
import { Crest } from './Art.jsx';
import { PackArt } from './Card.jsx';
import { Confetti } from './Home.jsx';
import { PACKS } from '../engine/packs.js';
import { yearLabel } from '../engine/years.js';
import { clubVars } from './clubTheme.js';
import { MOTION, sfx, haptic, reducedMotion } from './motion.js';

// The Champions screen: shown the moment a trophy is won (a cup final, the league title),
// with everything it pays. The rewards are already in the club's account; this only shows them.
export default function Champions({ state, onDone }) {
  const c = state.celebration;
  const coins = useCountUp(c.coins || 0);
  useEffect(() => { sfx('trophy'); haptic(60); }, []);
  const colors = [state.club.colors?.primary, state.club.colors?.secondary, '#ffd400'].filter(Boolean);
  const packs = c.packs || [];
  return (
    <div className="opening champions-screen" role="dialog" aria-label={`Champions: ${c.title}`} style={clubVars(state.club)}>
      <div className="opening__floodlights" aria-hidden="true" />
      <Confetti colors={colors} />
      <div className="champions-screen__body">
        <span className="champions-screen__cup" aria-hidden="true">🏆</span>
        <h1 className="champions-screen__title">Champions</h1>
        <p className="champions-screen__comp">{c.title} · {yearLabel(c.year)}</p>
        <div className="champions-screen__club">
          <Crest colors={state.club.colors} short={state.club.short} size={44} id={state.club.id} />
          <b>{c.club}</b>
        </div>
        <section className="champions-screen__rewards" aria-label="Rewards">
          <h2 className="section-title">Rewards</h2>
          <ul>
            {c.coins > 0 && <li><span>{c.league ? 'Prize money' : 'Trophy prize'}</span><b>◎ {coins.toLocaleString()}</b></li>}
            {packs.map((p, i) => (
              <li key={i}><span className="champions-screen__pack-art"><PackArt packId={p} small /></span><span>Reward pack</span><b>{PACKS[p]?.name || p}</b></li>
            ))}
            {c.fame > 0 && <li><span>Whole squad</span><b>Fame +{c.fame}</b></li>}
            {c.promotedTo && <li><span>Promoted</span><b>▲ {c.promotedTo}</b></li>}
          </ul>
          {packs.length > 0 && <p className="hint">Your pack{packs.length > 1 ? 's are' : ' is'} waiting in Cards.</p>}
        </section>
      </div>
      <div className="champions-screen__cta">
        <button type="button" className="btn btn--primary btn--block" onClick={onDone}>Continue</button>
      </div>
    </div>
  );
}

function useCountUp(target) {
  const [v, setV] = useState(() => (reducedMotion() ? target : 0));
  useEffect(() => {
    if (reducedMotion()) { setV(target); return undefined; }
    let raf;
    const start = performance.now() + MOTION.reveal; // after the title has landed
    const tick = (t) => {
      const k = Math.max(0, Math.min(1, (t - start) / 900));
      setV(Math.round(target * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}
