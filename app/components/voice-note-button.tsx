"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import toast from "react-hot-toast";
import { MicrophoneIcon, StopIcon } from "@phosphor-icons/react/ssr";

const MAX_SECONDS = 180;

/** Recording formats in order of preference: Chrome, Edge and Firefox record WebM; Safari records MP4 */
const FORMATS = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

const canRecord = () =>
  typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia;

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * "Speak instead" button: records a voice note with the microphone, sends it to
 * /api/transcribe and hands back the text. Hidden in browsers that can't record.
 */
export function VoiceNoteButton({ onText, disabled }: { onText: (text: string) => void; disabled?: boolean }) {
  const supported = useSyncExternalStore(() => () => {}, canRecord, () => false);
  const [state, setState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  // Release the microphone if the component goes away mid-recording
  useEffect(
    () => () => {
      clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const transcribe = async (audio: Blob) => {
    setState("transcribing");
    try {
      const form = new FormData();
      form.append("audio", audio, "voice-note");
      const response = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Couldn't transcribe the recording");
      if (data.text) onText(data.text);
      else toast.error("Couldn't hear anything in that recording");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't transcribe the recording");
    } finally {
      setState("idle");
    }
  };

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      toast.error(denied ? "Microphone access is blocked. Allow it in your browser's site settings." : "Couldn't find a microphone");
      return;
    }

    const mimeType = FORMATS.find((type) => MediaRecorder.isTypeSupported(type));
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    rec.onstop = () => {
      clearInterval(timer.current);
      stream.getTracks().forEach((track) => track.stop());
      const audio = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (audio.size) transcribe(audio);
      else setState("idle");
    };

    recorder.current = rec;
    rec.start();
    setSeconds(0);
    setState("recording");
    const startedAt = Date.now();
    timer.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS && rec.state === "recording") rec.stop();
    }, 1000);
  };

  const stop = () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  };

  if (!supported) return null;

  return (
    <>
      <button
        type="button"
        onClick={state === "recording" ? stop : start}
        disabled={disabled || state === "transcribing"}
        className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${
          state === "recording"
            ? "border-destructive/60 text-destructive hover:bg-destructive/10"
            : "border-input text-foreground hover:bg-accent"
        }`}
      >
        {state === "recording" ? (
          <>
            <StopIcon weight="fill" className="size-4" aria-hidden="true" />
            Stop recording ({formatTime(seconds)})
          </>
        ) : (
          <>
            <MicrophoneIcon className="size-4" aria-hidden="true" />
            {state === "transcribing" ? "Transcribing…" : "Speak instead"}
          </>
        )}
      </button>
      {/* Announces the change for screen reader users (the timer itself isn't read out every second) */}
      <span className="sr-only" role="status">
        {state === "recording" ? "Recording. Press stop when you've finished." : state === "transcribing" ? "Transcribing your voice note" : ""}
      </span>
    </>
  );
}
