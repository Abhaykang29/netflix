"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { audioDirector } from "@/lib/audio";
import {
  LOCATIONS, PUZZLE_SEQUENCE, ROLES, SUSPECTS, SYMBOL_LABELS,
  applyTimeout, calculateScore, createGameState, getClue, isCorrectAccusation,
  progressFor, reduceGame, type GameAction, type GameState, type SuspectId, type SymbolId,
} from "@/packages/shared/src";

type Landing = "title" | "solo" | "multiplayer";

function clock(ms: number): string {
  const value = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

function Hud({ state, now, muted, onMute }: { state: GameState; now: number; muted: boolean; onMute(): void }) {
  const left = state.deadlineAt ? state.deadlineAt - now : null;
  return <header className="game-hud">
    <div className="hud-case"><span>CASE 01</span><strong>THE BLACK BELL</strong></div>
    <div className="hud-progress"><i style={{ width: `${progressFor(state)}%` }} /></div>
    {left !== null && <div className={`hud-clock ${left < 60_000 ? "is-urgent" : ""}`}><span>UNTIL THE NEXT TOLL</span><strong>{clock(left)}</strong></div>}
    <button className="audio-button" onClick={onMute}>{muted ? "AUDIO OFF" : "AUDIO ON"}</button>
  </header>;
}

function Clue({ id, close }: { id: string; close(): void }) {
  const clue = getClue(id);
  return <div className="clue-overlay" role="dialog" aria-modal="true">
    <article className="clue-card">
      <span className="clue-stamp">EVIDENCE</span><h3>{clue.title}</h3><p>{clue.shared}</p>
      <div className="solo-deductions"><strong>YOUR DOSSIER CONNECTS</strong>{Object.values(clue.roleNotes).slice(0, 3).map((note, index) => <p key={index}>— {note}</p>)}</div>
    </article>
    <button className="game-button primary" onClick={close}>Pin to evidence board</button>
  </div>;
}

export function Investigation({ state, act }: { state: GameState; act(action: GameAction): void }) {
  const location = LOCATIONS.find((item) => item.id === state.currentLocation)!;
  const [active, setActive] = useState<string | null>(null);
  const found = location.hotspots.filter((spot) => state.discoveredClues.includes(spot.clueId)).length;
  return <section className={`location-scene location-${location.id}`}>
    <div className="location-copy"><p className="eyebrow">INVESTIGATION · {found}/{location.hotspots.length} FOUND</p><h1>{location.name}</h1><p>{location.description}</p><small>{location.objective}</small></div>
    <div className="environment" aria-label={`${location.name} interactive environment`}>
      <div className="environment-depth depth-back" /><div className="environment-depth depth-mid" /><div className="environment-depth depth-front" /><div className="scene-rain" />
      {location.hotspots.map((spot) => {
        const seen = state.discoveredClues.includes(spot.clueId);
        return <button key={spot.id} className={`hotspot hotspot-${spot.shape} ${seen ? "is-found" : ""}`} style={{ left: `${spot.x}%`, top: `${spot.y}%` }} onClick={() => { act({ type: "DISCOVER_CLUE", clueId: spot.clueId }); setActive(spot.clueId); audioDirector.clue(); }}><span>{seen ? "✓" : "+"}</span><em>{spot.label}</em></button>;
      })}
    </div>
    <button className="game-button ghost scene-exit" onClick={() => act({ type: "LEAVE_LOCATION" })} disabled={found < 2}>{found < 2 ? `Find ${2 - found} more` : "Mark location complete"}</button>
    {active && <Clue id={active} close={() => setActive(null)} />}
  </section>;
}

export function Puzzle({ state, act, busy = false }: { state: GameState; act(action: GameAction): void; busy?: boolean }) {
  const symbols = Object.keys(SYMBOL_LABELS) as SymbolId[];
  return <section className="cinematic-scene puzzle-scene">
    <div className="puzzle-cabinet"><i /><i /><i /></div>
    <div className="scene-panel puzzle-panel"><p className="eyebrow">LOCKED SOCIETY CABINET</p><h1>The four witnesses</h1><blockquote>“Night opens what the witness closes.”</blockquote><p>Use your evidence. Choose four symbols in order.</p>
      <div className="puzzle-sequence">{Array.from({ length: 4 }, (_, index) => <span key={index}>{state.puzzleInput[index] ? SYMBOL_LABELS[state.puzzleInput[index]] : "?"}</span>)}</div>
      <div className="symbol-grid">{symbols.map((symbol) => <button key={symbol} disabled={busy || state.puzzleInput.length >= 4} onClick={() => act({ type: "SET_PUZZLE_INPUT", symbols: [...state.puzzleInput, symbol] })}><i className={`symbol symbol-${symbol}`} />{SYMBOL_LABELS[symbol]}</button>)}</div>
      <div className="row-actions"><button className="game-button ghost" disabled={busy} onClick={() => act({ type: "SET_PUZZLE_INPUT", symbols: [] })}>Clear</button><button className="game-button primary" disabled={busy || state.puzzleInput.length !== 4} onClick={() => { const right = PUZZLE_SEQUENCE.every((s, i) => state.puzzleInput[i] === s); act({ type: "SUBMIT_PUZZLE" }); if (right) audioDirector.success(); else audioDirector.failure(); }}>Turn the lock</button></div>
      {state.puzzleMistakes > 0 && <p className="puzzle-warning">The cabinet rejects the sequence. Fifteen seconds fall away.</p>}
    </div>
  </section>;
}

export function Interrogation({ state, act }: { state: GameState; act(action: GameAction): void }) {
  const [suspectId, setSuspectId] = useState<SuspectId>("mara");
  const [answerKey, setAnswerKey] = useState<string | null>(null);
  const suspect = SUSPECTS.find((item) => item.id === suspectId)!;
  const answer = suspect.questions.find((question) => `${suspect.id}:${question.id}` === answerKey);
  return <section className="interrogation-scene">
    <div className="suspect-tabs">{SUSPECTS.map((item) => <button className={item.id === suspectId ? "is-active" : ""} key={item.id} onClick={() => { setSuspectId(item.id); setAnswerKey(null); }}><span>{item.monogram}</span>{item.name}</button>)}</div>
    <div className="interrogation-stage">
      <div className={`suspect-portrait portrait-${suspect.id}`}><span>{suspect.monogram}</span><i /></div>
      <div className="suspect-dossier"><p className="eyebrow">INTERROGATION · {state.askedQuestions.length} ASKED</p><h1>{suspect.name}</h1><strong>{suspect.role}</strong><p>{suspect.relationship} · {suspect.demeanor}</p><div className="question-list">{suspect.questions.map((question) => { const key = `${suspect.id}:${question.id}`; return <button className={state.askedQuestions.includes(key) ? "is-asked" : ""} key={question.id} onClick={() => { act({ type: "ASK_QUESTION", suspectId: suspect.id, questionId: question.id }); setAnswerKey(key); }}>{question.prompt}</button>; })}</div></div>
      <div className={`dialogue-box ${answer ? "is-visible" : ""}`}>{answer ? <><span>{suspect.name}</span><p>“{answer.answer}”</p><div className="private-observation"><strong>YOUR READ</strong>{Object.values(answer.roleNotes).slice(0, 2).map((note, i) => <p key={i}>{note}</p>)}</div></> : <p>Choose a question. Watch what changes when they answer.</p>}</div>
    </div>
    <button className="game-button primary interrogation-finish" disabled={state.askedQuestions.length < 3} onClick={() => act({ type: "BEGIN_EVIDENCE" })}>{state.askedQuestions.length < 3 ? `Ask ${3 - state.askedQuestions.length} more` : "Rebuild the night"}</button>
  </section>;
}

export function Evidence({ state, act }: { state: GameState; act(action: GameAction): void }) {
  return <section className="evidence-scene"><div className="evidence-heading"><p className="eyebrow">EVIDENCE REVIEW</p><h1>Rebuild the night</h1><p>Three people lied. Only one lie moved Lucian.</p></div>
    <div className="evidence-board"><i className="board-string string-one" /><i className="board-string string-two" />{state.discoveredClues.slice(0, 12).map((id, index) => { const clue = getClue(id); return <article key={id} className={`board-note ${clue.redHerring ? "is-red" : ""}`} style={{ rotate: `${(index % 3 - 1) * 1.8}deg` }}><span>{clue.redHerring ? "QUESTION" : "CLUE"}</span><strong>{clue.title}</strong><p>{clue.short}</p></article>; })}</div>
    <button className="game-button primary" onClick={() => act({ type: "BEGIN_VOTE" })}>Open the private vote</button>
  </section>;
}

export function SuspectChoices({ selected, choose, label = "Accuse" }: { selected?: SuspectId; choose(id: SuspectId): void; label?: string }) {
  return <div className="suspect-choice-grid">{SUSPECTS.map((suspect) => <button className={selected === suspect.id ? "is-selected" : ""} key={suspect.id} onClick={() => choose(suspect.id)}><span>{suspect.monogram}</span><strong>{suspect.name}</strong><small>{label}</small></button>)}</div>;
}

export function Reveal({ state, act }: { state: GameState; act(action: GameAction): void }) {
  const correct = isCorrectAccusation(state);
  const accused = SUSPECTS.find((item) => item.id === state.accusation)!;
  return <section className={`reveal-scene ${correct ? "is-correct" : "is-wrong"}`}><p className="eyebrow">{correct ? "CASE CLOSED" : "FALSE ACCUSATION"}</p><h1>{correct ? "Mara Vale pulled both ropes." : `${accused.name} was not the abductor.`}</h1>
    <div className="reveal-timeline"><article><span>11:46</span><p>Mara followed the Greenhouse shortcut, leaving fresh pollen and fertilizer mud.</p></article><article><span>11:53</span><p>She lured Lucian below the tower and closed the bellkeeper gate.</p></article><article><span>11:56</span><p>She burned the ledger leaf and staged the threat.</p></article><article><span>12:00</span><p>She rang the Black Bell. The storm jammed the gate.</p></article></div>
    <p className="resolution-copy">Three knocks lead beneath the west tower. Lucian is alive. Mara’s mother was wronged by the academy—but that truth does not excuse the abduction.</p><button className="game-button primary" onClick={() => act({ type: "SHOW_RESULTS" })}>Close the case file</button>
  </section>;
}

export default function BlackBellGame() {
  const [landing, setLanding] = useState<Landing>("title");
  const [state, setState] = useState<GameState | null>(null);
  const [now, setNow] = useState(0);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { const timer = window.setInterval(() => { const time = Date.now(); setNow(time); setState((current) => current ? applyTimeout(current, time) : current); }, 250); return () => window.clearInterval(timer); }, []);
  const act = (action: GameAction) => setState((current) => { if (!current) return current; try { setError(""); return reduceGame(current, action); } catch (cause) { setError(cause instanceof Error ? cause.message : "That action is unavailable."); return current; } });
  const start = () => { audioDirector.startRain(); setState(reduceGame(createGameState("solo", ["You"]), { type: "START_GAME" })); setLanding("solo"); };
  const replay = () => { setState(reduceGame(createGameState("solo", ["You"], Date.now(), (state?.replaySeed ?? 0) + 1), { type: "START_GAME" })); };
  let scene: React.ReactNode;

  if (landing === "title") scene = <main className="title-scene"><div className="storm-layer" /><div className="tower-silhouette"><i /></div><section className="title-content"><p className="eyebrow">CASE 01</p><h1><span>BLACK</span><span>BELL</span></h1><h2>THE BLACK BELL</h2><p>At midnight, a bell silent for a century rings. A student vanishes. Find them before it tolls again.</p><div className="title-actions"><button className="game-button primary" onClick={start}>Solo investigation</button><button className="game-button ghost" onClick={() => { audioDirector.startRain(); setLanding("multiplayer"); }}>Play with friends</button></div><button className="title-audio" onClick={() => { const next = !muted; setMuted(next); audioDirector.setMuted(next); }}>{muted ? "Enable atmosphere" : "Mute atmosphere"}</button></section></main>;
  else if (landing === "multiplayer") scene = <main className="multiplayer-gate"><div className="sealed-envelope"><span>BB</span></div><p className="eyebrow">SHARED-SCREEN INVESTIGATION</p><h1>Gather your investigators</h1><p>Create a room on this display, then let 2–4 friends join by phone. Each phone receives private evidence.</p><Link className="game-button primary" href="/host">Create multiplayer room</Link><button className="game-button ghost" onClick={() => setLanding("title")}>Return to title</button></main>;
  else if (!state) scene = null;
  else {
    const role = ROLES.find((item) => item.id === state.players[0].roleId)!;
    switch (state.phase) {
      case "ROLE_REVEAL": scene = <section className="cinematic-scene role-scene"><div className="role-sigil">{role.icon}</div><div className="scene-panel"><p className="eyebrow">YOUR ROLE</p><h1>{role.name}</h1><strong>{role.flavor}</strong><p>Solo dossier active: every specialist observation will be assembled for you.</p><button className="game-button primary" onClick={() => { act({ type: "READY", playerId: "solo" }); setTimeout(() => act({ type: "ADVANCE" }), 0); }}>Open the case file</button></div></section>; break;
      case "PROLOGUE": scene = <section className="cinematic-scene prologue-scene"><div className="hallway-perspective"><i /><i /><i /></div><div className="scene-panel"><p className="eyebrow">BLACKTHORN ACADEMY · 11:59 PM</p><h1>The bell has been silent for 103 years.</h1><p>Rain crosses the west windows. Lucian Rook is late. The clock’s final minute sounds louder than the storm.</p><button className="game-button primary" onClick={() => { audioDirector.bell(); act({ type: "ADVANCE" }); }}>Wait for midnight</button></div></section>; break;
      case "INCIDENT": scene = <section className="cinematic-scene incident-scene"><div className="message-paper"><span>WHEN THE BLACK BELL RINGS AGAIN,</span><strong>ANOTHER DISAPPEARS.</strong></div><div className="scene-panel"><p className="eyebrow">MIDNIGHT · THE BELL RINGS</p><h1>Lucian is gone.</h1><p>The Library window is open. Mud stains the carpet. A threat waits where the ledger’s final page should be.</p><button className="game-button primary" onClick={() => act({ type: "ADVANCE" })}>Begin the investigation</button></div></section>; break;
      case "LOCATION_SELECTION": scene = <section className="map-scene"><div className="map-heading"><p className="eyebrow">CHOOSE THE NEXT LOCATION</p><h1>Blackthorn after midnight</h1><p>All three rooms matter.</p></div><div className="academy-map">{LOCATIONS.map((location, i) => { const visited = state.visitedLocations.includes(location.id); return <button key={location.id} className={`map-location map-location-${i + 1} ${visited ? "is-visited" : ""}`} disabled={visited} onClick={() => act({ type: "SELECT_LOCATION", locationId: location.id })}><span>0{i + 1}</span><strong>{location.name}</strong><small>{visited ? "INVESTIGATED" : location.subtitle}</small></button>; })}<i className="map-path path-one" /><i className="map-path path-two" /></div></section>; break;
      case "INVESTIGATION": scene = <Investigation state={state} act={act} />; break;
      case "PUZZLE": scene = <Puzzle state={state} act={act} />; break;
      case "INTERROGATION": scene = <Interrogation state={state} act={act} />; break;
      case "EVIDENCE_REVIEW": scene = <Evidence state={state} act={act} />; break;
      case "PRIVATE_VOTE": scene = <section className="choice-scene"><p className="eyebrow">PRIVATE VOTE · FIRST INSTINCT</p><h1>Who sealed the passage?</h1><p>This is not the final accusation.</p><SuspectChoices selected={state.votes.solo} label="Vote" choose={(id) => act({ type: "CAST_VOTE", playerId: "solo", suspectId: id })} /><button className="game-button primary" disabled={!state.votes.solo} onClick={() => act({ type: "BEGIN_DISCUSSION" })}>Lock first instinct</button></section>; break;
      case "DISCUSSION": scene = <section className="choice-scene discussion-scene"><p className="eyebrow">SOLO DEDUCTION · {clock((state.discussionEndsAt ?? now) - now)}</p><h1>Challenge your first instinct</h1><ol><li>Whose route connects all three rooms after 11:42?</li><li>Whose lie explains the second bell pull?</li><li>Which secret is suspicious but unrelated?</li></ol><button className="game-button primary" onClick={() => act({ type: "BEGIN_FINAL_ACCUSATION" })}>I have my answer</button></section>; break;
      case "FINAL_ACCUSATION": scene = <section className="choice-scene accusation-scene"><div className="swinging-bell"><i /></div><p className="eyebrow">FINAL ACCUSATION</p><h1>When the bell stops, name them.</h1><p>This choice cannot be changed.</p><SuspectChoices choose={(id) => { audioDirector.bell(); act({ type: "FINAL_ACCUSE", suspectId: id }); }} /></section>; break;
      case "REVEAL": scene = <Reveal state={state} act={act} />; break;
      case "RESULTS": { const result = calculateScore(state); scene = <section className="results-scene"><p className="eyebrow">INVESTIGATION COMPLETE</p><h1>{result.rank}</h1><strong className="score">{result.score}</strong><div className="result-grid"><span><strong>{state.discoveredClues.length}</strong> clues found</span><span><strong>{result.optionalMissed}</strong> clues missed</span><span><strong>{state.puzzleMistakes}</strong> puzzle mistakes</span><span><strong>{isCorrectAccusation(state) ? "YES" : "NO"}</strong> correct accusation</span></div><div className="next-case"><span>CASE 02</span><strong>THE ROOM WITHOUT A DOOR</strong><em>LOCKED</em></div><div className="row-actions"><button className="game-button primary" onClick={replay}>Play again</button><button className="game-button ghost" onClick={() => { setLanding("title"); setState(null); }}>Return to title</button></div></section>; break; }
      default: scene = null;
    }
  }

  return <div className="black-bell-game">{landing === "solo" && state && <Hud state={state} now={now} muted={muted} onMute={() => { const next = !muted; setMuted(next); audioDirector.setMuted(next); }} />}{scene}{error && <div className="game-toast" role="alert">{error}</div>}</div>;
}
