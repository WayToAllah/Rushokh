"use client";
import { useEffect, useRef } from "react";
import type { Media } from "@/lib/media";
import { recordWatchAction } from "@/server/actions/learning";

/* Minimal types for the YouTube IFrame API */
type YTPlayer = { getCurrentTime(): number; getDuration(): number; getPlayerState(): number; destroy(): void };
type YTNamespace = { Player: new (el: HTMLElement, opts: unknown) => YTPlayer; PlayerState: { PLAYING: number } };
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytReady: Promise<YTNamespace> | null = null;
function loadYouTube(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  ytReady ??= new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    document.head.appendChild(s);
  });
  return ytReady;
}

const HEARTBEAT_MS = 15_000;

/**
 * The lesson player. For YouTube and video/audio files we measure actual watch time with a heartbeat every 15 seconds
 * while playing, and remember where the student stopped to resume from the same spot.
 */
export function LessonPlayer({ media, lessonId, title, resumeAt }: { media: Media; lessonId: number; title: string; resumeAt: number }) {
  const host = useRef<HTMLDivElement>(null);
  const mediaEl = useRef<HTMLVideoElement & HTMLAudioElement>(null);

  useEffect(() => {
    if (media.kind !== "youtube" || !media.videoId || !host.current) return;
    let player: YTPlayer | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;
    const beat = () => {
      if (!player || player.getPlayerState() !== window.YT!.PlayerState.PLAYING) return;
      void recordWatchAction({ lessonId, position: player.getCurrentTime(), duration: player.getDuration() || null });
    };
    loadYouTube().then((YT) => {
      if (cancelled || !host.current) return;
      const mount = document.createElement("div");
      host.current.replaceChildren(mount);
      player = new YT.Player(mount, {
        host: "https://www.youtube-nocookie.com",
        videoId: media.videoId,
        width: "100%",
        height: "100%",
        playerVars: {
          rel: 0,
          modestbranding: 1,
          hl: "ar",
          start: Math.max(media.start, resumeAt > 30 ? Math.floor(resumeAt) - 5 : 0),
          playsinline: 1,
          ...(media.listId ? { list: media.listId } : {}),
        },
        events: {
          onStateChange: (e: { data: number }) => {
            // On pause or end we record the position right away, so the student resumes from the same spot
            if (e.data === 2 || e.data === 0) void recordWatchAction({ lessonId, position: player!.getCurrentTime(), duration: player!.getDuration() || null });
          },
        },
      });
      timer = setInterval(beat, HEARTBEAT_MS);
    });
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      player?.destroy();
    };
  }, [media, lessonId, resumeAt]);

  useEffect(() => {
    const el = mediaEl.current;
    if (!el || (media.kind !== "video" && media.kind !== "audio")) return;
    if (resumeAt > 30) el.currentTime = resumeAt - 5;
    const timer = setInterval(() => {
      if (!el.paused && !el.ended) void recordWatchAction({ lessonId, position: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : null });
    }, HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [media, lessonId, resumeAt]);

  if (media.kind === "youtube" && media.videoId) {
    return (
      <div
        ref={host}
        className="aspect-video w-full overflow-hidden rounded-[var(--radius-lg)] bg-black [&_iframe]:h-full [&_iframe]:w-full"
        aria-label={title}
      />
    );
  }
  if (media.kind === "video") {
    return (
      <video ref={mediaEl} src={media.src} controls preload="metadata" className="aspect-video w-full rounded-[var(--radius-lg)] bg-black" aria-label={title} />
    );
  }
  if (media.kind === "audio") {
    return (
      <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-6">
        <audio ref={mediaEl} src={media.src} controls preload="metadata" className="w-full" aria-label={title} />
      </div>
    );
  }
  return (
    <iframe
      src={media.src}
      title={title}
      className={
        media.ratio === "doc"
          ? "h-[75vh] w-full rounded-[var(--radius-lg)] border border-line bg-white"
          : "aspect-video w-full rounded-[var(--radius-lg)] bg-black"
      }
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
