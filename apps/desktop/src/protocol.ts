export type SourceKind = "system_output" | "microphone" | "replay" | "typed";
export type Source = { kind: SourceKind; endpoint_id: string | null };
export type Span = { start_ms: number; end_ms: number };
export type Capture = "idle" | "capturing" | "paused" | "stopped" | "recovery";
export type Utterance = {
  id: number;
  revision: number;
  span: Span;
  stability: "interim" | "stable" | "final";
  text: string;
  /** A line from the user's own microphone, heard beside the session's main source. */
  you?: boolean;
};
export type Answer = {
  key: { session_id: number; question_id: number; revision: number; mode: "draft" | "checked" };
  status: "provisional" | "checked" | "superseded";
  text: string;
};
export type QuestionPhase =
  | "candidate" | "waiting" | "incomplete" | "ready" | "drafting"
  | "answering" | "checked" | "cancelled" | "error";
export type Question = {
  id: number;
  revision: number;
  phase: QuestionPhase;
  span: Span;
  source: Source;
  text: string;
  follow_up_to?: number;
  answer: Answer | null;
};
export type Session = {
  protocol_version: 1;
  sequence: number;
  session_id: number;
  source: Source;
  capture: Capture;
  speech_active: boolean;
  transcript: Utterance[];
  transcript_truncated: boolean;
  question: Question | null;
  history: { question: string; answer: Answer; follow_up_to?: number }[];
  dropped_ms: number;
  notice: string | null;
};
export type DesktopView = {
  update: number;
  session: Session;
  mode: "idle" | "audio";
  meter: number;
  audio_metrics: {
    frames: number;
    ready_ms: number | null;
    decode_ms: number | null;
    queue_ms: number | null;
  };
  loading: boolean;
  stopping: boolean;
  retryable: boolean;
  provider: ProviderSelection | null;
  shortcut_available: boolean;
  /** Live-session shortcuts registered right now. Absent from older builds. */
  shortcuts?: { microphone?: string | null; screen?: string | null };
  /** Screen snapshots waiting to go with answer requests: metadata only. Absent from older builds. */
  snapshots?: SnapshotInfo[];
  /** The user accepted the screen snapshot notice. */
  screen_consent?: boolean;
  /** Present while the session is a coding round, with its pinned problem. Absent from older builds. */
  coding?: { problem: string | null } | null;
  /** The user's own microphone beside system audio. Absent from older builds. */
  microphone?: "off" | "on" | "unavailable";
  auto_answer: boolean;
  /** The interview pack whose approved answers this session uses, if any. */
  pack: { id: string; name: string; revision: number; paraphrase: string | null } | null;
  /** Tentative local matches for a question still forming. Never an answer. */
  anticipation: Anticipation | null;
  prepared_answers: PreparedAnswer[];
};
export type SnapshotInfo = { id: number; at_ms: number; width: number; height: number; bytes: number };
export type Anticipation = {
  session_id: number; question_id: number; revision: number; pack_revision: number; forming: boolean;
  outcome: "prepared" | "community" | "unapproved" | "clarify" | "no_match";
  candidates: { family_id: string; question: string; score: number }[];
};
export type PreparedAnswer = { key: Answer["key"]; label: string; question: string; attribution: string | null; pack_revision: number };
export type Endpoint = { id: string; name: string; kind: SourceKind; is_default: boolean };
export type MeterUpdate = { update: number; session_id: number; peak: number; frames: number };
export type ProviderKind = "chatgpt" | "claude" | "ollama";
export type ProviderSelection = { kind: ProviderKind; model: string };
export type SpeechEngine = "whisper" | "parakeet";
export type CaptureConfig = { source: Source; engine: SpeechEngine; model_path: string; vocabulary: string; auto_answer: boolean; short_followups: boolean; consent: boolean; microphone?: string | null; microphone_on?: boolean; coding_round?: boolean };

export const emptyView: DesktopView = {
  update: -1,
  mode: "idle",
  meter: 0,
  audio_metrics: { frames: 0, ready_ms: null, decode_ms: null, queue_ms: null },
  loading: false,
  stopping: false,
  retryable: false,
  provider: null,
  shortcut_available: false,
  shortcuts: { microphone: null, screen: null },
  microphone: "unavailable",
  snapshots: [],
  screen_consent: false,
  coding: null,
  auto_answer: false,
  pack: null,
  anticipation: null,
  prepared_answers: [],
  session: {
    protocol_version: 1,
    sequence: 0,
    session_id: 0,
    source: { kind: "typed", endpoint_id: null },
    capture: "idle",
    speech_active: false,
    transcript: [],
    transcript_truncated: false,
    question: null,
    history: [],
    dropped_ms: 0,
    notice: null,
  },
};

export function acceptView(current: DesktopView, incoming: DesktopView): DesktopView {
  return incoming.session.protocol_version === 1 && incoming.update > current.update
    && incoming.session.session_id >= current.session.session_id
    && (incoming.session.session_id > current.session.session_id || incoming.session.sequence >= current.session.sequence)
    ? incoming : current;
}

export function meterForView(view: DesktopView, update: MeterUpdate | null): { peak: number; frames: number } {
  if (view.mode === "audio" && view.session.capture === "capturing" && !view.stopping
      && update?.session_id === view.session.session_id && update.update > view.update) {
    return { peak: update.peak, frames: update.frames };
  }
  return { peak: view.meter, frames: view.audio_metrics.frames };
}

/** Final speech heard after the current question: what to answer when no question was detected in it. */
export function unansweredSpeech(session: Session): string {
  const after = session.question?.span.end_ms ?? -1;
  return session.transcript.filter(line => line.stability === "final" && !line.you && line.span.start_ms > after)
    .slice(-3).map(line => line.text.trim()).join(" ").slice(-2_000);
}

/** Where the current answer came from, matched to its exact question revision. */
export function answerOrigin(view: DesktopView): string | null {
  const answer = view.session.question?.answer;
  if (!answer) return null;
  const same = (a: Answer["key"], b: Answer["key"]) => a.session_id === b.session_id && a.question_id === b.question_id && a.revision === b.revision && a.mode === b.mode;
  const prepared = view.prepared_answers.find(item => same(item.key, answer.key));
  if (prepared) return prepared.label + (prepared.attribution ? ` · ${prepared.attribution}` : "");
  return view.provider ? "AI-generated suggestion" : null;
}

/** Tentative interpretation, shown only while it matches the current question revision. */
export function currentAnticipation(view: DesktopView): Anticipation | null {
  const a = view.anticipation, q = view.session.question;
  return a && q && view.pack && a.session_id === view.session.session_id && a.question_id === q.id && a.revision === q.revision && a.pack_revision === view.pack.revision ? a : null;
}

export function microphoneState(view: DesktopView): "off" | "on" | "unavailable" {
  return view.microphone ?? "unavailable";
}

export function sourceLabel(kind: SourceKind): string {
  return { system_output: "System audio", microphone: "Microphone", replay: "Recorded audio", typed: "Typed input" }[kind];
}

export function providerLabel(provider: ProviderSelection | null): string {
  return provider ? `${{ chatgpt: "ChatGPT / Codex", claude: "Claude", ollama: "Ollama" }[provider.kind]} · ${provider.model}` : "Transcription only";
}

/** `caption` is the line still being heard, shown in place of the detail while it exists. */
export type Activity = { title: string; detail: string; tone: "idle" | "live" | "busy" | "done" | "warn"; caption?: string };

/** One plain-language answer to "what is the app doing right now?" */
export function activity(view: DesktopView): Activity {
  const { capture, speech_active, question } = view.session;
  if (view.loading) return { title: "Starting…", detail: "Loading the speech model. This takes a few seconds.", tone: "busy" };
  if (view.stopping) return { title: "Stopping…", detail: "Finishing the last words.", tone: "busy" };
  if (capture === "recovery") return { title: "Audio stopped", detail: view.retryable ? "The audio device stopped. Press Retry same source." : "Start a new session.", tone: "warn" };
  if (capture === "paused") return { title: "Paused", detail: "Not listening. Press Resume to continue.", tone: "idle" };
  if (capture === "stopped") return { title: "Session ended", detail: "Start a new session when you're ready.", tone: "idle" };
  if (capture !== "capturing") return { title: "Not listening", detail: "Press Start listening when the interview begins.", tone: "idle" };
  const phase = question?.phase;
  // "ready" means an answer was already requested and is queued.
  if (phase === "ready" || phase === "drafting" || phase === "answering") return { title: view.pack ? "Looking through your prepared answers…" : "Writing answer…", detail: "Putting together a suggested answer.", tone: "busy" };
  if (speech_active) return { title: "Hearing speech", detail: "Turning speech into text.", tone: "live",
    caption: view.session.transcript.filter(line => line.stability !== "final").at(-1)?.text.trim() || undefined };
  if (phase === "incomplete") return { title: "The question is still taking shape", tone: "live", detail: "We'll wait for a little more context before suggesting an answer." };
  if (phase === "candidate" || phase === "waiting") return { title: "Question heard", tone: "live",
    detail: !view.provider && !view.pack ? "Connect answers in Settings to get replies."
      : view.auto_answer ? "Waiting for them to finish…" : "Press Get answer when they finish." };
  if (phase === "error") return { title: "Answer failed", detail: "The message above says what to try next.", tone: "warn" };
  if (phase === "cancelled") return { title: "Answer cancelled", detail: "Press Retry answer.", tone: "warn" };
  if (phase === "checked") return { title: "Answer ready", detail: "Still listening for the next question.", tone: "done" };
  return { title: "Listening", detail: "Listening for the next question.", tone: "live" };
}
