"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import QrCode from "@/components/QrCode";
import { Evidence, Interrogation, Investigation, Puzzle, Reveal, SuspectChoices } from "@/components/BlackBellGame";
import { audioDirector } from "@/lib/audio";
import { createRoom, fetchRoom, sendRoomAction } from "@/lib/game-api";
import { clearHostSession, loadHostSession, saveHostSession } from "@/lib/session";
import { LOCATIONS, SUSPECTS, calculateScore, isCorrectAccusation, type GameAction, type GameRoomView, type GameState } from "@/packages/shared/src";

function hostState(view: GameRoomView): GameState {
  const { voteCounts: _counts, votesComplete: _complete, players, ...game } = view.game;
  void _counts; void _complete;
  return { ...game, players: players.map((player) => ({ ...player, roleId: "observer" })), votes: {} };
}

export default function MultiplayerHost() {
  const [session, setSession] = useState<{ code: string; hostToken: string } | null>(null);
  const [view, setView] = useState<GameRoomView | null>(null);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);

  const poll = useCallback(async (current = session) => {
    if (!current) return;
    try {
      const result = await fetchRoom({ code: current.code, kind: "host", token: current.hostToken });
      setView(result.view); setConnected(true); setError("");
    } catch (cause) {
      setConnected(false); setError(cause instanceof Error ? cause.message : "The connection was lost.");
    }
  }, [session]);

  useEffect(() => {
    const saved = loadHostSession();
    if (saved) queueMicrotask(() => setSession(saved));
  }, []);
  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => void poll(), view?.game.phase === "LOBBY" ? 1200 : 750);
    return () => window.clearInterval(timer);
  }, [poll, session, view?.game.phase]);

  const create = async () => {
    setBusy(true); setError("");
    try {
      const result = await createRoom();
      const next = { code: result.code, hostToken: result.hostToken };
      saveHostSession(next); setSession(next); setView(result.view); audioDirector.startRain();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The room could not be opened."); }
    finally { setBusy(false); }
  };
  const act = async (action: GameAction) => {
    if (!session) return;
    setBusy(true); setError("");
    try { const result = await sendRoomAction({ ...session, kind: "host", token: session.hostToken, action }); setView(result.view); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The investigation could not move."); }
    finally { setBusy(false); }
  };

  const state = useMemo(() => view ? hostState(view) : null, [view]);
  const joinUrl = session && typeof window !== "undefined" ? `${window.location.origin}/join?code=${session.code}` : "";
  const joinHost = joinUrl ? new URL(joinUrl).host : "this site";
  const audioToggle = <button className="host-audio-button" aria-label={muted ? "Turn audio on" : "Mute audio"} aria-pressed={muted} onClick={() => { const next = !muted; setMuted(next); audioDirector.setMuted(next); }}>{muted ? "AUDIO OFF" : "AUDIO ON"}</button>;

  if (!session || !view || !state) return <>{audioToggle}<main className="host-create-screen"><div className="sealed-envelope"><span>BB</span></div><p className="eyebrow">THE OLD ASSEMBLY HALL</p><h1>Open a multiplayer room</h1><p>Use this screen as the shared investigation. Phones will hold private roles, clues, and votes.</p><button className="game-button primary" disabled={busy} onClick={create}>{busy ? "Opening the hall…" : "Create room"}</button><Link className="game-button ghost" href="/">Return to title</Link>{error && <p className="host-error">{error}</p>}</main></>;

  if (state.phase === "LOBBY") return <>{audioToggle}<main className="host-lobby">
    <header><div><p className="eyebrow">THE OLD ASSEMBLY HALL</p><h1>Gather your investigators</h1></div><span className={connected ? "is-live" : ""}>{connected ? "ROOM LIVE" : "RECONNECTING"}</span></header>
    <section className="host-pairing"><div className="host-code"><small>ROOM CODE</small><strong>{session.code}</strong><p>Enter at {joinHost}/join</p></div><div className="host-qr"><QrCode value={joinUrl} /><small>SCAN WITH A PHONE CAMERA</small></div></section>
    <section className="dossier-grid">{Array.from({ length: 8 }, (_, index) => { const player = state.players[index]; return <article className={player ? "is-filled" : ""} key={player?.id ?? index}><span>{String(index + 1).padStart(2,"0")}</span><strong>{player?.name ?? "Sealed dossier"}</strong><small>{player ? (player.connected ? "CONNECTED" : "AWAY") : "OPEN"}</small></article>; })}</section>
    <button className="game-button primary" disabled={busy || state.players.filter((player) => player.connected).length < 2} onClick={() => void act({ type: "START_GAME" })}>{state.players.length < 2 ? "Waiting for two investigators" : "Begin Case 01"}</button>
    {error && <p className="host-error">{error}</p>}
  </main></>;

  let scene: React.ReactNode;
  switch (state.phase) {
    case "ROLE_REVEAL": scene = <section className="shared-wait-scene"><p className="eyebrow">PRIVATE ROLE REVEAL</p><h1>Break your seals.</h1><p>Each investigator’s role is visible only on their phone.</p><div className="ready-dossiers">{view.game.players.map((player) => <span className={player.ready ? "is-ready" : ""} key={player.id}><strong>{player.name}</strong><small>{player.ready ? "READY" : "READING…"}</small></span>)}</div><button className="game-button primary" disabled={busy || view.game.players.some((player) => !player.ready)} onClick={() => void act({ type: "ADVANCE" })}>Everyone is ready</button></section>; break;
    case "PROLOGUE": scene = <section className="cinematic-scene prologue-scene"><div className="hallway-perspective"><i/><i/><i/></div><div className="scene-panel"><p className="eyebrow">11:59 PM</p><h1>The bell has been silent for 103 years.</h1><p>Rain crosses the west windows. Lucian Rook is late.</p><button className="game-button primary" onClick={() => { audioDirector.bell(); void act({ type: "ADVANCE" }); }}>Wait for midnight</button></div></section>; break;
    case "INCIDENT": scene = <section className="cinematic-scene incident-scene"><div className="message-paper"><span>WHEN THE BLACK BELL RINGS AGAIN,</span><strong>ANOTHER DISAPPEARS.</strong></div><div className="scene-panel"><p className="eyebrow">MIDNIGHT</p><h1>Lucian is gone.</h1><p>Keep phones private. Different investigators will see different truths.</p><button className="game-button primary" onClick={() => void act({ type: "ADVANCE" })}>Begin the investigation</button></div></section>; break;
    case "LOCATION_SELECTION": scene = <section className="map-scene"><div className="map-heading"><p className="eyebrow">CHOOSE TOGETHER</p><h1>Where do you investigate?</h1></div><div className="academy-map">{LOCATIONS.map((location, index) => { const visited = state.visitedLocations.includes(location.id); return <button key={location.id} className={`map-location map-location-${index+1} ${visited ? "is-visited" : ""}`} disabled={visited} onClick={() => void act({ type: "SELECT_LOCATION", locationId: location.id })}><span>0{index+1}</span><strong>{location.name}</strong><small>{visited ? "INVESTIGATED" : location.subtitle}</small></button>; })}</div></section>; break;
    case "INVESTIGATION": scene = <Investigation state={state} act={(action) => void act(action)} />; break;
    case "PUZZLE": scene = <Puzzle state={state} busy={busy} act={(action) => void act(action)} />; break;
    case "INTERROGATION": scene = <Interrogation state={state} act={(action) => void act(action)} />; break;
    case "EVIDENCE_REVIEW": scene = <Evidence state={state} act={(action) => void act(action)} />; break;
    case "PRIVATE_VOTE": scene = <section className="shared-wait-scene"><p className="eyebrow">PRIVATE VOTE</p><h1>Phones down when you have voted.</h1><p>{view.game.votesComplete ? "All votes are sealed." : "Individual choices remain hidden."}</p><button className="game-button primary" disabled={!view.game.votesComplete} onClick={() => void act({ type: "BEGIN_DISCUSSION" })}>Reveal the split</button></section>; break;
    case "DISCUSSION": scene = <section className="choice-scene"><p className="eyebrow">30 SECOND DISCUSSION</p><h1>Defend your vote.</h1><div className="vote-distribution">{SUSPECTS.map((suspect) => <span key={suspect.id}><strong>{view.game.voteCounts[suspect.id] ?? 0}</strong>{suspect.name}</span>)}</div><p>Say the clue that convinced you. Then decide as one team.</p><button className="game-button primary" onClick={() => void act({ type: "BEGIN_FINAL_ACCUSATION" })}>Make the final accusation</button></section>; break;
    case "FINAL_ACCUSATION": scene = <section className="choice-scene accusation-scene"><div className="swinging-bell"><i/></div><p className="eyebrow">FINAL ACCUSATION</p><h1>Name the person who sealed the passage.</h1><SuspectChoices choose={(id) => { audioDirector.bell(); void act({ type: "FINAL_ACCUSE", suspectId: id }); }} /></section>; break;
    case "REVEAL": scene = <Reveal state={state} act={(action) => void act(action)} />; break;
    case "RESULTS": { const result = calculateScore(state); scene = <section className="results-scene"><p className="eyebrow">{isCorrectAccusation(state) ? "CASE CLOSED" : "FALSE ACCUSATION"}</p><h1>{result.rank}</h1><strong className="score">{result.score}</strong><div className="result-grid"><span><strong>{state.discoveredClues.length}</strong> clues</span><span><strong>{state.puzzleMistakes}</strong> mistakes</span><span><strong>{state.players.length}</strong> investigators</span><span><strong>{isCorrectAccusation(state) ? "YES" : "NO"}</strong> correct</span></div><button className="game-button primary" onClick={() => { clearHostSession(); window.location.assign("/host"); }}>Open a new case</button></section>; break; }
    default: scene = null;
  }
  return <div className="multiplayer-host-game">{audioToggle}{scene}{busy && <div className="host-sync">UPDATING THE CASE FILE…</div>}{error && <div className="game-toast">{error}</div>}</div>;
}
