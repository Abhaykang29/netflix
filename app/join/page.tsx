"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getSocket } from "@/lib/socket";
import { clearPlayerSession, loadPlayerSession, savePlayerSession } from "@/lib/session";
import { normalizeCode, type Ack, type JoinRoomResult, type PingResult, type RoomState } from "@/packages/shared/src";

function JoinController() {
  const search = useSearchParams();
  const [code, setCode] = useState(() => normalizeCode(search.get("code") ?? ""));
  const [name, setName] = useState("");
  const [room, setRoom] = useState<RoomState | null>(null);
  const [playerId, setPlayerId] = useState("");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pinged, setPinged] = useState(false);
  const activeCode = useRef(code);
  const pingTimer = useRef<number | null>(null);

  useEffect(() => {
    activeCode.current = code;
  }, [code]);

  useEffect(() => {
    const socket = getSocket();
    const rejoin = () => {
      setConnected(true);
      setError("");
      const currentCode = activeCode.current;
      const saved = currentCode.length === 4 ? loadPlayerSession(currentCode) : null;
      if (!saved) return;
      socket.emit("joinRoom", { code: currentCode, playerToken: saved.playerToken }, (ack) => {
        if (!ack.ok) {
          clearPlayerSession(currentCode);
          setRoom(null);
          setPlayerId("");
          setError("That saved seat is no longer available. Join again below.");
          return;
        }
        setRoom(ack.data.state);
        setPlayerId(ack.data.playerId);
      });
    };
    const onDisconnect = () => setConnected(false);
    const onRoomState = (state: RoomState) => {
      if (state.code === activeCode.current) setRoom(state);
    };
    const onConnectError = () => setError("Cannot reach the room service. Retrying…");

    socket.on("connect", rejoin);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("roomState", onRoomState);
    if (socket.connected) rejoin();
    else socket.connect();

    return () => {
      socket.off("connect", rejoin);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("roomState", onRoomState);
      socket.disconnect();
      if (pingTimer.current) window.clearTimeout(pingTimer.current);
    };
  }, []);

  const joinRoom = () => {
    const normalized = normalizeCode(code);
    if (normalized.length !== 4 || !name.trim()) return;
    const socket = getSocket();
    if (!socket.connected) {
      setError("Still connecting. Try again in a moment.");
      return;
    }
    setBusy(true);
    setError("");
    socket.emit("joinRoom", { code: normalized, name: name.trim() }, (ack: Ack<JoinRoomResult>) => {
      setBusy(false);
      if (!ack.ok) {
        setError(ack.error.message);
        return;
      }
      activeCode.current = normalized;
      setCode(normalized);
      setRoom(ack.data.state);
      setPlayerId(ack.data.playerId);
      savePlayerSession(normalized, { playerId: ack.data.playerId, playerToken: ack.data.playerToken });
    });
  };

  const ringBell = () => {
    const socket = getSocket();
    socket.emit("pingHost", {}, (ack: Ack<PingResult>) => {
      if (!ack.ok) {
        setError(ack.error.message);
        return;
      }
      setPinged(true);
      if (pingTimer.current) window.clearTimeout(pingTimer.current);
      pingTimer.current = window.setTimeout(() => setPinged(false), 1200);
    });
  };

  const me = room?.players.find((player) => player.id === playerId);

  if (room) {
    return (
      <main className={`bb-main bb-controller ${pinged ? "has-rung" : ""}`}>
        <header className="bb-controller-header">
          <p className="bb-kicker">Room {room.code}</p>
          <span className={`bb-connection ${connected ? "is-live" : ""}`} role="status">
            {connected ? "Connected" : "Reconnecting"}
          </span>
        </header>
        <section className="bb-role-card">
          <span>Your seat</span>
          <h1>{me?.name ?? "Investigator"}</h1>
          <p>The shared screen is waiting for your signal.</p>
        </section>
        <button className="bb-bell-button" onClick={ringBell} disabled={!connected}>
          <span aria-hidden="true" className="bb-bell-shape" />
          <strong>{pinged ? "Bell rung" : "Ring the bell"}</strong>
          <small>The host will see your name</small>
        </button>
        {error && <p className="bb-error" role="alert">{error}</p>}
        <p className="bb-footnote">Keep this screen private. Future clues will appear here.</p>
      </main>
    );
  }

  return (
    <main className="bb-main bb-controller bb-join-screen">
      <section className="bb-join-card" aria-labelledby="join-title">
        <p className="bb-kicker">Enter the academy</p>
        <h1 id="join-title" className="bb-logo bb-logo-small">Black Bell</h1>
        <form
          className="bb-form"
          onSubmit={(event) => {
            event.preventDefault();
            joinRoom();
          }}
        >
          <label htmlFor="room-code">Room code</label>
          <input
            id="room-code"
            value={code}
            onChange={(event) => setCode(normalizeCode(event.target.value).slice(0, 4))}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="ABCD"
            required
          />
          <label htmlFor="player-name">Your name</label>
          <input
            id="player-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            maxLength={24}
            placeholder="What should we call you?"
            required
          />
          <button className="bb-button bb-button-primary" disabled={busy || !connected || code.length !== 4 || !name.trim()}>
            {busy ? "Finding the room…" : connected ? "Join Game" : "Connecting…"}
          </button>
        </form>
        {error && <p className="bb-error" role="alert">{error}</p>}
        <Link className="bb-text-link" href="/">Return to the host screen</Link>
      </section>
    </main>
  );
}

export default function JoinPage() {
  return (
    <Suspense fallback={<main className="bb-main bb-controller"><p>Opening the gate…</p></main>}>
      <JoinController />
    </Suspense>
  );
}
