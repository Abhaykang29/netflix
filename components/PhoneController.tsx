"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fetchRoom, joinRoom, sendRoomAction } from "@/lib/game-api";
import { clearPlayerSession, loadPlayerSession, savePlayerSession } from "@/lib/session";
import { SUSPECTS, SYMBOL_LABELS, type GameAction, type GameRoomView, type SymbolId } from "@/packages/shared/src";

const cleanCode = (value: string) => value.toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 4);

export default function PhoneController() {
  const params = useSearchParams();
  const [code, setCode] = useState(() => cleanCode(params.get("code") ?? ""));
  const [name, setName] = useState("");
  const [session, setSession] = useState<{ playerId: string; playerToken: string } | null>(null);
  const [view, setView] = useState<GameRoomView | null>(null);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState("");

  const poll = useCallback(async (seat = session, roomCode = code) => {
    if (!seat || roomCode.length !== 4) return;
    try {
      const result = await fetchRoom({ code: roomCode, kind: "player", token: seat.playerToken, playerId: seat.playerId });
      setView(result.view); setConnected(true); setError("");
    } catch (cause) { setConnected(false); setError(cause instanceof Error ? cause.message : "The connection was lost."); }
  }, [session, code]);

  useEffect(() => {
    if (code.length !== 4 || session) return;
    const saved = loadPlayerSession(code);
    if (saved) queueMicrotask(() => { setSession(saved); void poll(saved, code); });
  }, [code, poll, session]);
  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => void poll(), view?.game.phase === "LOBBY" ? 1400 : 800);
    return () => window.clearInterval(timer);
  }, [poll, session, view?.game.phase]);

  const join = async (event: React.FormEvent) => {
    event.preventDefault(); if (code.length !== 4 || !name.trim()) return;
    setBusy(true); setError("");
    try {
      const result = await joinRoom(code, name.trim());
      const seat = { playerId: result.playerId, playerToken: result.playerToken };
      savePlayerSession(code, seat); setSession(seat); setView(result.view);
      if (navigator.vibrate) navigator.vibrate(35);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The room could not be joined."); }
    finally { setBusy(false); }
  };
  const act = async (action: GameAction) => {
    if (!session) return;
    setBusy(true); setError("");
    try {
      const result = await sendRoomAction({ code, kind: "player", token: session.playerToken, playerId: session.playerId, action });
      setView(result.view); if (navigator.vibrate) navigator.vibrate(25);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The case file did not move."); }
    finally { setBusy(false); }
  };

  if (!session || !view) return <main className="phone-controller phone-join"><div className="phone-crest">BB</div><p className="eyebrow">ENTER BLACKTHORN</p><h1>Join the investigation</h1><form onSubmit={join}><label htmlFor="room-code">Room code</label><input id="room-code" inputMode="text" autoCapitalize="characters" value={code} onChange={(event) => setCode(cleanCode(event.target.value))} placeholder="ABCD" required/><label htmlFor="player-name">Your name</label><input id="player-name" value={name} maxLength={24} autoComplete="name" onChange={(event) => setName(event.target.value)} placeholder="Investigator name" required/><button className="phone-action" disabled={busy || code.length !== 4 || !name.trim()}>{busy ? "Opening your dossier…" : "Join room"}</button></form>{error && <p className="phone-error">{error}</p>}<Link href="/">Return to title</Link></main>;

  const phase = view.game.phase;
  const me = view.game.players.find((player) => player.id === session.playerId);
  let content: React.ReactNode;
  if (phase === "LOBBY") content = <><p className="eyebrow">ROOM {code}</p><h1>Seat confirmed.</h1><div className="phone-seal"><span>{me?.name.slice(0,2).toUpperCase()}</span></div><p>Your private role will arrive when the host begins.</p><div className="phone-wait">WAITING FOR THE HOST</div></>;
  else if (phase === "ROLE_REVEAL") content = <><p className="eyebrow">YOUR ROLE</p><div className="role-phone-icon">{view.private?.roleId === "tracker" ? "⌁" : view.private?.roleId === "empath" ? "◐" : view.private?.roleId === "scholar" ? "✦" : "⌖"}</div><h1>{view.private?.roleName}</h1><blockquote>{view.private?.roleFlavor}</blockquote><p>Keep this screen private. Say your deductions aloud, not your role notes verbatim.</p><button className="phone-action" disabled={busy || me?.ready} onClick={() => void act({ type: "READY", playerId: session.playerId })}>{me?.ready ? "SEALED · READY" : "I understand"}</button></>;
  else if (phase === "PUZZLE") { const symbols = Object.keys(SYMBOL_LABELS) as SymbolId[]; content = <><p className="eyebrow">COOPERATIVE PUZZLE</p><h1>The four witnesses</h1><div className="phone-private-card"><small>{view.private?.roleName} OBSERVATION</small><p>{view.private?.clueText}</p></div><p>The sequence is shared. Speak first, then enter together.</p><div className="phone-symbols">{symbols.map((symbol) => <button disabled={busy || view.game.puzzleInput.length >= 4} key={symbol} onClick={() => void act({ type: "SET_PUZZLE_INPUT", symbols: [...view.game.puzzleInput, symbol] })}>{SYMBOL_LABELS[symbol]}</button>)}</div><div className="phone-sequence">{view.game.puzzleInput.map((symbol) => SYMBOL_LABELS[symbol]).join(" → ") || "No symbols entered"}</div></> }
  else if (phase === "PRIVATE_VOTE") content = <><p className="eyebrow">PRIVATE VOTE</p><h1>Who sealed the passage?</h1><p>Your choice stays hidden until everyone votes.</p><div className="phone-votes">{SUSPECTS.map((suspect) => <button key={suspect.id} onClick={() => void act({ type: "CAST_VOTE", playerId: session.playerId, suspectId: suspect.id })}><span>{suspect.monogram}</span><strong>{suspect.name}</strong></button>)}</div></>;
  else if (phase === "DISCUSSION") content = <><p className="eyebrow">VOTES REVEALED</p><h1>Defend your instinct.</h1><div className="phone-vote-split">{SUSPECTS.map((suspect) => <span key={suspect.id}><strong>{view.game.voteCounts[suspect.id] ?? 0}</strong>{suspect.name}</span>)}</div><p>Look up. You have thirty seconds to change the team’s mind.</p></>;
  else if (phase === "RESULTS" || phase === "REVEAL") content = <><p className="eyebrow">THE TRUTH</p><h1>{view.game.accusation === "mara" ? "Case closed." : "The wrong name."}</h1><p>Mara Vale used the second pull to seal Lucian below the west tower, then rang the Black Bell to hide what she had done.</p><div className="phone-wait">LOOK TO THE SHARED SCREEN</div></>;
  else content = <><p className="eyebrow">{phase.replaceAll("_", " ")}</p><h1>{phase === "INVESTIGATION" ? "A private deduction" : phase === "INTERROGATION" ? "Watch their answer" : "The case continues"}</h1>{view.private?.clueText ? <div className="phone-private-card"><small>{view.private.roleName} ONLY</small><strong>{view.private.clueTitle}</strong><p>{view.private.clueText}</p></div> : <div className="phone-wait">LOOK TO THE SHARED SCREEN</div>}<p>Tell the group what matters. Do not hand them your phone.</p></>;

  return <main className={`phone-controller phone-phase phase-${phase.toLowerCase()}`}><header><span>ROOM {code}</span><i className={connected ? "is-live" : ""}>{connected ? "CONNECTED" : "RECONNECTING"}</i></header><section>{content}</section>{busy && <div className="phone-sync">UPDATING…</div>}{error && <div className="phone-error"><strong>THE CONNECTION WAS LOST</strong><p>{error}</p><button onClick={() => void poll()}>Retry</button><button onClick={() => { clearPlayerSession(code); setSession(null); setView(null); }}>Leave</button></div>}</main>;
}
