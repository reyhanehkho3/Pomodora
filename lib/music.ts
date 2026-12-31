export type MusicKind = "playlist" | "album" | "track";

export type SpotifySelection = {
  provider: "spotify";
  kind: MusicKind;
  id: string;
  title: string;
  custom: boolean;
};

export type MusicSelection = SpotifySelection;

export type CuratedPlaylist = {
  id: string;
  title: string;
};

export type ParsedSpotifyLink = {
  provider: "spotify";
  kind: MusicKind;
  id: string;
};

export type MusicTheme = "dark" | "light";

const MUSIC_KEY = "pomodoro.music.v1";
const SPOTIFY_HOSTS = new Set(["open.spotify.com", "play.spotify.com"]);
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const SPOTIFY_KINDS: readonly MusicKind[] = ["playlist", "album", "track"];
const LOCALE_SEGMENT = /^intl-[a-z]{2}(?:-[a-z]{2})?$/i;
const SPOTIFY_URI = /^spotify:(playlist|album|track):([A-Za-z0-9]{22})$/i;

export const CURATED_PLAYLISTS: readonly CuratedPlaylist[] = [
  { id: "37i9dQZF1DWWQRwui0ExPn", title: "lofi beats" },
  { id: "37i9dQZF1DWZeKCadgRdKQ", title: "Deep Focus" },
  { id: "37i9dQZF1DX4sWSpwq3LiO", title: "Peaceful Piano" },
  { id: "37i9dQZF1DX8NTLI2TtZa6", title: "Intense Studying" },
  { id: "37i9dQZF1DX4WYpdgoIcn6", title: "Chill Hits" },
  { id: "37i9dQZF1DWXRqgorJj26U", title: "Rock Classics" },
];

function isMusicKind(value: string): value is MusicKind {
  return (SPOTIFY_KINDS as readonly string[]).includes(value);
}

function isAllowedPrefix(segments: string[]): boolean {
  const rest = [...segments];
  if (rest.length > 0 && LOCALE_SEGMENT.test(rest[0])) rest.shift();
  if (rest.length > 0 && rest[0].toLowerCase() === "embed") rest.shift();
  if (rest.length === 0) return true;
  return (
    rest.length === 2 &&
    rest[0].toLowerCase() === "user" &&
    /^[A-Za-z0-9._-]+$/.test(rest[1])
  );
}

export function parseSpotifyLink(raw: string): ParsedSpotifyLink | null {
  const value = raw.trim();
  if (!value) return null;

  const uri = SPOTIFY_URI.exec(value);
  if (uri) {
    const kind = uri[1].toLowerCase();
    if (!isMusicKind(kind)) return null;
    return { provider: "spotify", kind, id: uri[2] };
  }

  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`
    );
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!SPOTIFY_HOSTS.has(url.hostname.toLowerCase())) return null;

  const segments = url.pathname.split("/").filter(Boolean);
  for (let index = 0; index < segments.length - 1; index++) {
    const kind = segments[index].toLowerCase();
    if (!isMusicKind(kind)) continue;
    const id = segments[index + 1];
    if (!SPOTIFY_ID.test(id)) continue;
    if (!isAllowedPrefix(segments.slice(0, index))) continue;
    return { provider: "spotify", kind, id };
  }
  return null;
}

export function curatedSelection(playlist: CuratedPlaylist): SpotifySelection {
  return {
    provider: "spotify",
    kind: "playlist",
    id: playlist.id,
    title: playlist.title,
    custom: false,
  };
}

export function customSelection(parsed: ParsedSpotifyLink): SpotifySelection {
  return {
    provider: "spotify",
    kind: parsed.kind,
    id: parsed.id,
    title: `Custom ${parsed.kind}`,
    custom: true,
  };
}

export function loadMusicSelection(): SpotifySelection | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MUSIC_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const candidate = parsed as Partial<SpotifySelection>;
    if (candidate.provider !== "spotify") return null;
    if (typeof candidate.kind !== "string" || !isMusicKind(candidate.kind)) {
      return null;
    }
    if (typeof candidate.id !== "string" || !SPOTIFY_ID.test(candidate.id)) {
      return null;
    }
    const title =
      typeof candidate.title === "string" && candidate.title.trim()
        ? candidate.title.trim()
        : `Custom ${candidate.kind}`;
    return {
      provider: "spotify",
      kind: candidate.kind,
      id: candidate.id,
      title,
      custom: candidate.custom === true,
    };
  } catch {
    return null;
  }
}

export function saveMusicSelection(selection: SpotifySelection | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!selection) {
      window.localStorage.removeItem(MUSIC_KEY);
      return;
    }
    window.localStorage.setItem(MUSIC_KEY, JSON.stringify(selection));
  } catch {
    // Storage can be blocked or full. The player still works for this visit.
  }
}

export function toEmbedUrl(selection: SpotifySelection, theme: MusicTheme): string {
  const params = new URLSearchParams({
    utm_source: "generator",
    theme: theme === "light" ? "1" : "0",
  });
  return `https://open.spotify.com/embed/${selection.kind}/${selection.id}?${params.toString()}`;
}

export function embedHeight(_kind: MusicKind): number {
  return 152;
}
