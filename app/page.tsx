"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import QrCode from "@/components/QrCode";
import { getSocket, type PlayerPinged } from "@/lib/socket";
import { clearHostSession, loadHostSession, saveHostSession } from "@/lib/session";
import { MAX_PLAYERS, type Ack, type CreateRoomResult, type RoomState } from "@/packages/shared/src";

function localJoinUrl(code: string): string {
  return `${window.location.origin}/join?code=${code}`;
}

export default function HostPage() {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [joinUrl, setJoinUrl] = useState("");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastPing, setLastPing] = useState<PlayerPinged | null>(null);
  const pingTimer = useRef<number | null>(null);

  useEffect(() => {
    const socket = getSocket();

    const resume = () => {
      setConnected(true);
      setError("");
      const saved = loadHostSession();
      if (!saved) return;
      socket.emit("resumeHost", saved, (ack) => {
        if (!ack.ok) {
          clearHostSession();
          setRoom(null);
          setError("Your previous room has expired. Create a new one.");
          return;
        }
        setRoom(ack.data.state);
        setJoinUrl(localJoinUrl(ack.data.state.code));
      });
    };
    const onDisconnect = () => setConnected(false);
    const onRoomState = (state: RoomState) => setRoom(state);
    const onPing = (payload: PlayerPinged) => {
      setLastPing(payload);
      if (pingTimer.current) window.clearTimeout(pingTimer.current);
      pingTimer.current = window.setTimeout(() => setLastPing(null), 2600);
    };
    const onConnectError = () => setError("The room service is unavailable. Retrying…");

    socket.on("connect", resume);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("roomState", onRoomState);
    socket.on("playerPinged", onPing);
    if (socket.connected) resume();
    else socket.connect();

    return () => {
      socket.off("connect", resume);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("roomState", onRoomState);
      socket.off("playerPinged", onPing);
      socket.disconnect();
      if (pingTimer.current) window.clearTimeout(pingTimer.current);
    };
  }, []);

  const createGame = () => {
    const socket = getSocket();
    if (!socket.connected) {
      setError("Still connecting. Try again in a moment.");
      return;
    }
    setBusy(true);
    setError("");
    socket.emit(
      "createRoom",
      { joinBaseUrl: `${window.location.origin}/join?code=` },
      (ack: Ack<CreateRoomResult>) => {
        setBusy(false);
        if (!ack.ok) {
          setError(ack.error.message);
          return;
        }
        saveHostSession({ code: ack.data.state.code, hostToken: ack.data.hostToken });
        setRoom(ack.data.state);
        setJoinUrl(localJoinUrl(ack.data.state.code));
      },
    );
  };

  if (!room) {
    return (
      <main className="bb-main bb-title-screen">
        <div className="bb-atmosphere" aria-hidden="true">
          <span className="bb-moon" />
          <span className="bb-tower" />
        </div>
        <section className="bb-title-card" aria-labelledby="game-title">
          <p className="bb-kicker">A mystery for one screen and many secrets</p>
          <h1 id="game-title" className="bb-logo">Black Bell</h1>
          <p className="bb-premise">
            At midnight, a bell silent for a century rings. A student vanishes.
            Find who is responsible before it tolls again.
          </p>
          <div className="bb-actions">
            <button className="bb-button bb-button-primary" onClick={createGame} disabled={!connected || busy}>
              {busy ? "Opening the hall…" : connected ? "Create Game" : "Connecting…"}
            </button>
            <Link className="bb-button bb-button-secondary" href="/join">Join with this screen</Link>
          </div>
          {error && <p className="bb-error" role="alert">{error}</p>}
          <p className="bb-footnote">No account. No installation. Phones are optional controllers.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="bb-main bb-lobby-screen">
      <header className="bb-lobby-header">
        <div>
          <p className="bb-kicker">The old assembly hall</p>
          <h1 className="bb-lobby-title">Gather your investigators</h1>
        </div>
        <span className={`bb-connection ${connected ? "is-live" : ""}`} role="status">
          {connected ? "Room live" : "Reconnecting"}
        </span>
      </header>

      <section className="bb-pairing" aria-label="Join details">
        <div className="bb-code-panel">
          <p>Enter room code</p>
          <strong aria-label={`Room code ${room.code.split("").join(" ")}`}>{room.code}</strong>
          <span>or scan with a phone camera</span>
        </div>
        <div className="bb-qr-panel">
          <QrCode value={joinUrl || localJoinUrl(room.code)} />
          <a href={joinUrl || localJoinUrl(room.code)}>{joinUrl || localJoinUrl(room.code)}</a>
        </div>
      </section>

      <section className="bb-player-section" aria-labelledby="players-title">
        <div className="bb-section-heading">
          <h2 id="players-title">Connected players</h2>
          <span>{room.players.filter((player) => player.connected).length} / {MAX_PLAYERS}</span>
        </div>
        <ol className="bb-player-grid" aria-live="polite">
          {Array.from({ length: MAX_PLAYERS }, (_, index) => {
            const player = room.players[index];
            return (
              <li className={`bb-player ${player?.connected ? "is-connected" : ""}`} key={player?.id ?? index}>
                <span className="bb-player-number">{String(index + 1).padStart(2, "0")}</span>
                <span className="bb-player-name">{player?.name ?? "Waiting for player"}</span>
                <span className="bb-player-status">{player ? (player.connected ? "Here" : "Away") : "Open"}</span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className={`bb-ping-toast ${lastPing ? "is-visible" : ""}`} role="status" aria-live="assertive">
        <span aria-hidden="true">◉</span>
        {lastPing ? `${lastPing.playerName} rang the bell` : ""}
      </div>
      {error && <p className="bb-error" role="alert">{error}</p>}
      <p className="bb-footnote">Ask each player to ring the bell. Their signal will appear here.</p>
    </main>
  );
}
