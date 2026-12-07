import { openai } from "@ai-sdk/openai"
import { NoTranscriptGeneratedError, transcribe } from "ai"
import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { consume, tooManyRequests } from "@/lib/rate-limit"

export const maxDuration = 60

/** About 3 minutes of compressed speech; also under Vercel's 4.5 MB request limit */
const MAX_BYTES = 4 * 1024 * 1024

/**
 * Voice Note Transcription API Route
 *
 * Turns a short voice recording (multipart field "audio", from the browser's MediaRecorder)
 * into text, so users can dictate notes instead of typing. The audio goes to OpenAI, the
 * same provider that already processes the CV, and isn't stored.
 *
 * Returns: { text }
 */
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 })
  }

  const form = await request.formData().catch(() => null)
  const audio = form?.get("audio")
  if (!(audio instanceof Blob) || audio.size === 0) {
    return NextResponse.json({ error: "No recording received" }, { status: 400 })
  }
  if (audio.size > MAX_BYTES) {
    return NextResponse.json({ error: "That recording is too long. Keep it under 3 minutes." }, { status: 413 })
  }
  if (audio.type && !audio.type.startsWith("audio/")) {
    return NextResponse.json({ error: "That isn't an audio recording" }, { status: 415 })
  }

  const limit = await consume("transcribe", session.user.id ?? session.user.email ?? "")
  if (!limit.ok) return tooManyRequests(limit)

  try {
    const { text } = await transcribe({
      model: openai.transcription(process.env.TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe"),
      audio: new Uint8Array(await audio.arrayBuffer()),
    })
    return NextResponse.json({ text: text.trim() })
  } catch (error) {
    await limit.refund()
    if (NoTranscriptGeneratedError.isInstance(error)) {
      return NextResponse.json({ error: "Couldn't hear anything in that recording. Please try again." }, { status: 422 })
    }
    console.error("Transcription failed:", error)
    return NextResponse.json({ error: "Couldn't transcribe the recording. Please try again." }, { status: 500 })
  }
}
