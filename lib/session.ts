"use client";

const HOST_KEY = "black-bell:host";
const PLAYER_PREFIX = "black-bell:player:";

export interface HostSession {
  code: string;
  hostToken: string;
}

export interface PlayerSession {
  playerId: string;
  playerToken: string;
}

function read<T>(key: string): T | null {
  try {
    const value = window.sessionStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null;
  }
}

export function loadHostSession(): HostSession | null {
  return read<HostSession>(HOST_KEY);
}

export function saveHostSession(session: HostSession): void {
  window.sessionStorage.setItem(HOST_KEY, JSON.stringify(session));
}

export function clearHostSession(): void {
  window.sessionStorage.removeItem(HOST_KEY);
}

export function loadPlayerSession(code: string): PlayerSession | null {
  return read<PlayerSession>(`${PLAYER_PREFIX}${code}`);
}

export function savePlayerSession(code: string, session: PlayerSession): void {
  window.sessionStorage.setItem(`${PLAYER_PREFIX}${code}`, JSON.stringify(session));
}

export function clearPlayerSession(code: string): void {
  window.sessionStorage.removeItem(`${PLAYER_PREFIX}${code}`);
}
