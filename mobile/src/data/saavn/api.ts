// Copyright (C) 2024 - present, MissingCore
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Saavn catalogue client.
 *
 * This client deliberately handles catalogue metadata and stream references only.
 * It does not turn publicly reachable stream URLs into an offline-download
 * entitlement. Offline saving must be connected to an authorized provider flow.
 */

const DEFAULT_API_BASE = "https://saavn.dev";
const REQUEST_TIMEOUT_MS = 12_000;

export type SaavnEnvelope<T> = {
  success?: boolean;
  status?: string;
  data?: T;
  message?: string;
  error?: string;
};

export type SaavnSearchResult = {
  id: string;
  name?: string;
  title?: string;
  type?: string;
  image?: Array<{ quality?: string; url?: string }>;
  artists?: unknown;
  album?: unknown;
  duration?: number | string;
  url?: string;
  [key: string]: unknown;
};

export type SaavnSong = SaavnSearchResult & {
  id: string;
  downloadUrl?: Array<{ quality?: string; url?: string }>;
  encryptedMediaUrl?: string;
  mediaUrl?: string;
  lyrics?: string;
};

export type SaavnSearchData = {
  songs?: { results?: SaavnSearchResult[] } | SaavnSearchResult[];
  albums?: { results?: SaavnSearchResult[] } | SaavnSearchResult[];
  artists?: { results?: SaavnSearchResult[] } | SaavnSearchResult[];
  playlists?: { results?: SaavnSearchResult[] } | SaavnSearchResult[];
};

export type SaavnAlbum = SaavnSearchResult & {
  songs?: SaavnSong[];
  songCount?: number | string;
  year?: number | string;
  subtitle?: string;
};

export type SaavnPlaylist = SaavnSearchResult & {
  songs?: SaavnSong[];
  description?: string;
};

export type SaavnArtistSongs = {
  songs?: SaavnSong[];
  total?: number;
  [key: string]: unknown;
};

export type SaavnArtistAlbums = {
  albums?: SaavnSearchResult[];
  total?: number;
  [key: string]: unknown;
};

export type SaavnModules = {
  trending?: { songs?: SaavnSearchResult[]; albums?: SaavnSearchResult[] };
  charts?: SaavnSearchResult[];
  albums?: SaavnSearchResult[];
  playlists?: SaavnSearchResult[];
  [key: string]: unknown;
};

function getApiBase() {
  const configured = process.env.EXPO_PUBLIC_SAAVN_API?.trim();
  const base = (configured || DEFAULT_API_BASE).replace(/\/+$/, "");
  if (!/^https:\/\//i.test(base)) {
    throw new Error("Saavn API must use HTTPS.");
  }
  return base;
}

async function request<T>(path: string, params?: Record<string, string | number | undefined>, signal?: AbortSignal) {
  const url = new URL(`${getApiBase()}${path.startsWith("/") ? path : `/${path}`}`);
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && String(value).length > 0) {
      url.searchParams.set(key, String(value));
    }
  }

  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  if (signal?.aborted) controller.abort();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Saavn request failed (${response.status}).`);
    }
    const payload = (await response.json()) as SaavnEnvelope<T> | T;
    if (payload && typeof payload === "object") {
      const envelope = payload as SaavnEnvelope<T>;
      if (envelope.success === false || envelope.status === "FAILED") {
        throw new Error(envelope.message || envelope.error || "Saavn request failed.");
      }
      // Hayasaka reads response.data from these catalogue endpoints.
      if (Object.prototype.hasOwnProperty.call(payload, "data")) {
        return (envelope.data ?? null) as T;
      }
    }
    return payload as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Saavn request timed out. Please try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

export const SaavnApi = {
  modules(language: string | string[]) {
    const normalized = Array.isArray(language) ? language.join(",") : language;
    return request<SaavnModules>("/api/modules", { language: normalized });
  },

  search(query: string, signal?: AbortSignal) {
    const normalized = query.trim();
    if (!normalized) return Promise.resolve({ songs: [], albums: [], artists: [], playlists: [] } as SaavnSearchData);
    // Search requests use the same catalogue endpoint as the Hayasaka client.
    return request<SaavnSearchData>("/api/search", { query: normalized }, signal);
  },

  song(id: string) {
    return request<SaavnSong | SaavnSong[]>(`/api/songs/${encodeURIComponent(id)}`);
  },

  suggestions(id: string) {
    return request<SaavnSong[]>(`/api/songs/${encodeURIComponent(id)}/suggestions`);
  },

  album(id: string) {
    return request<SaavnAlbum>("/api/albums", { id });
  },

  playlist(id: string, limit = 50) {
    return request<SaavnPlaylist>("/api/playlists", {
      id,
      limit: Math.max(1, Math.min(100, Math.floor(limit))),
    });
  },

  artist(id: string) {
    return request<SaavnSearchResult>("/api/artists", { id });
  },

  artistSongs(id: string, page = 0) {
    return request<SaavnArtistSongs>(`/api/artists/${encodeURIComponent(id)}/songs`, {
      page: Math.max(0, Math.floor(page)),
    });
  },

  artistAlbums(id: string, page = 0) {
    return request<SaavnArtistAlbums>(`/api/artists/${encodeURIComponent(id)}/albums`, {
      page: Math.max(0, Math.floor(page)),
    });
  },
};

export function getSaavnArtwork(item: SaavnSearchResult): string | null {
  const images = item.image;
  if (!Array.isArray(images) || images.length === 0) return null;
  const preferred = [...images].reverse().find((entry) => typeof entry.url === "string");
  return preferred?.url ?? null;
}

export function getSaavnTitle(item: SaavnSearchResult): string {
  return String(item.name ?? item.title ?? "Unknown track");
}
