"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CURATED_PLAYLISTS,
  curatedSelection,
  customSelection,
  embedHeight,
  loadMusicSelection,
  parseSpotifyLink,
  saveMusicSelection,
  toEmbedUrl,
  type SpotifySelection,
} from "@/lib/music";

const CUSTOM_VALUE = "__custom";

function isCurated(selection: SpotifySelection): boolean {
  return (
    !selection.custom &&
    selection.kind === "playlist" &&
    CURATED_PLAYLISTS.some((playlist) => playlist.id === selection.id)
  );
}

export default function MusicPlayer({ inline = false }: { inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [selection, setSelection] = useState<SpotifySelection | null>(null);
  const [urlInput, setUrlInput] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setSelection(loadMusicSelection());
    setReady(true);
  }, []);

  const selectedValue = !selection
    ? ""
    : isCurated(selection)
      ? selection.id
      : CUSTOM_VALUE;

  const embedUrl = useMemo(
    () => (selection ? toEmbedUrl(selection, "light") : null),
    [selection]
  );

  function choose(next: SpotifySelection | null) {
    setError("");
    setSelection(next);
    saveMusicSelection(next);
    setNotice(
      next
        ? `Saved ${next.title} for next time.`
        : "Saved preference cleared."
    );
  }

  function handleSelect(value: string) {
    if (value === CUSTOM_VALUE) return;
    if (!value) {
      choose(null);
      return;
    }
    const playlist = CURATED_PLAYLISTS.find((item) => item.id === value);
    if (!playlist) return;
    choose(curatedSelection(playlist));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseSpotifyLink(urlInput);
    if (!parsed) {
      setError(
        "That is not a valid Spotify playlist, album, or track link. Paste a link from open.spotify.com or a spotify: URI."
      );
      setNotice("");
      return;
    }
    choose(customSelection(parsed));
    setUrlInput("");
    setCustomOpen(false);
  }

  return (
    <aside
      className={inline ? "music-dock music-dock-inline" : "music-dock"}
      aria-label="Music player"
    >
      <section
        id="music-panel"
        className="card music-card music-dock-panel"
        aria-labelledby="music-title"
        hidden={!inline && !open}
      >
        <div className="music-head">
          <div>
            <h2 id="music-title">Music</h2>
            <p className="music-lead">
              Listen while you focus or rest. Playback is always up to you.
            </p>
          </div>
          <span className="music-badge">Spotify</span>
        </div>

        <label className="music-field">
          <span>Curated playlist</span>
          <select
            value={selectedValue}
            onChange={(event) => handleSelect(event.target.value)}
            disabled={!ready}
          >
            <option value="">No music</option>
            {CURATED_PLAYLISTS.map((playlist) => (
              <option key={playlist.id} value={playlist.id}>
                {playlist.title}
              </option>
            ))}
            {selection?.custom ? (
              <option value={CUSTOM_VALUE}>{selection.title}</option>
            ) : null}
          </select>
        </label>

        <div className="music-custom">
          <button
            type="button"
            className="music-custom-toggle"
            onClick={() => setCustomOpen((current) => !current)}
            aria-expanded={customOpen}
            aria-controls="music-url-form"
          >
            <span>Use a custom Spotify link</span>
            <span aria-hidden="true">{customOpen ? "−" : "+"}</span>
          </button>
          {customOpen ? (
            <form
              id="music-url-form"
              className="music-form"
              onSubmit={handleSubmit}
              noValidate
            >
              <label htmlFor="music-url">
                Paste a Spotify playlist, album, or track link
              </label>
              <div className="music-url-row">
                <input
                  id="music-url"
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://open.spotify.com/playlist/…"
                  value={urlInput}
                  onChange={(event) => {
                    setUrlInput(event.target.value);
                    if (error) setError("");
                  }}
                  maxLength={500}
                />
                <button
                  type="submit"
                  className="music-submit"
                  disabled={!urlInput.trim()}
                >
                  Use
                </button>
              </div>
            </form>
          ) : null}
        </div>

        {error ? (
          <p className="profile-msg error music-msg" role="alert">
            {error}
          </p>
        ) : null}
        {notice && !error ? (
          <p className="profile-msg ok music-msg" role="status">
            {notice}
          </p>
        ) : null}

        {embedUrl && selection ? (
          <div className="music-embed">
            <iframe
              key={embedUrl}
              src={embedUrl}
              title={`${selection.title} on Spotify`}
              width="100%"
              height={embedHeight(selection.kind)}
              loading="lazy"
              allow="clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            />
          </div>
        ) : (
          <p className="music-empty">
            Choose a playlist or paste a link to show the player.
          </p>
        )}

      </section>

      {inline ? null : (
        <button
          type="button"
          className="music-toggle"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-controls="music-panel"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 18V5l12-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="18" cy="16" r="3" />
          </svg>
          {open ? "Close music" : "Music"}
        </button>
      )}
    </aside>
  );
}
