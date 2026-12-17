import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useMeter } from "./audio-meter";
import { Mark } from "./brand";
import type { Anticipation, DesktopView, Question, Session } from "./protocol";
import { activity, microphoneState, sourceLabel } from "./protocol";

export type Command = (name: string, args?: Record<string, unknown>) => Promise<boolean>;

export function Icon({ name }: { name: "home" | "wave" | "settings" | "focus" | "arrow" | "sun" | "lock" | "clock" | "plug" | "mic" | "mic-off" }) {
  const paths = {
    mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21",
    "mic-off": "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M4 4l16 16",
    home: "M3 11l9-7 9 7v8a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    wave: "M3 12h4l2-6 4 12 2-8 2 2h4",
    settings: "M5 6h14M5 12h14M5 18h14M8 4v4m8 2v4m-5 2v4",
    focus: "M8 4H4v4m12-4h4v4m0 8v4h-4m-8 0H4v-4M9 9h6v6H9z",
    arrow: "M4 12h14m-6-6 6 6-6 6",
    sun: "M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
    lock: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5zM12 14v3",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2",
    plug: "M9 3v5m6-5v5M7 8h10v3a5 5 0 0 1-10 0V8zm5 8v5",
  };
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export function CaptureControls({ view, command }: { view: DesktopView; command: Command }) {
  const { capture } = view.session;
  return <div className="controls">
    {view.retryable && <button className="primary" onClick={() => void command("resume_capture")}>Retry same source</button>}
    {capture === "paused" && <button className="primary" disabled={view.loading || view.stopping} onClick={() => void command("resume_capture")}>Resume</button>}
    {capture === "capturing" && !view.stopping && <button onClick={() => void command("pause_capture")}>Pause</button>}
    {(capture === "capturing" || capture === "paused" || view.loading || view.stopping) &&
      <button className="stop" disabled={view.stopping} onClick={() => void command("stop_capture")}>Stop</button>}
  </div>;
}

/** Switches the user's own microphone mid-session. The label says the state, not colour alone. */
export function MicrophoneButton({ view, command }: { view: DesktopView; command: Command }) {
  const state = microphoneState(view);
  if (state === "unavailable") return null;
  const on = state === "on";
  return <button className="mic-toggle" aria-pressed={on} disabled={view.stopping}
    title={view.shortcuts?.microphone ? `Your microphone. ${view.shortcuts.microphone} switches it.` : "Your microphone"}
    onClick={() => void command("set_microphone", { enabled: !on })}><Icon name={on ? "mic" : "mic-off"} />{on ? "Mic on" : "Mic off"}</button>;
}

/** Capture screen, the snapshots waiting to go with answer requests, and the notice first. */
export function ScreenControls({ view, command, notice, allow }: {
  view: DesktopView; command: Command; notice: string; allow: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const snapshots = view.snapshots ?? [];
  const ids = snapshots.map(shot => shot.id).join();
  useEffect(() => {
    for (const shot of snapshots) {
      if (thumbnails[shot.id]) continue;
      void invoke<string>("snapshot_thumbnail", { id: shot.id })
        .then(url => setThumbnails(current => ({ ...current, [shot.id]: url })), () => {});
    }
  }, [ids]);
  const full = snapshots.length >= 4;
  return <div className="snapshots">
    <div className="snapshot-row">
      <button disabled={full} title={full ? "Remove a snapshot to take another." : "One picture of the window in front, sent for an answer right away."}
        onClick={() => view.screen_consent ? void command("capture_screen") : setAsking(true)}>
        Capture screen{view.shortcuts?.screen && <> <kbd>{view.shortcuts.screen}</kbd></>}</button>
      {snapshots.map((shot, index) => <span className="snapshot-chip" key={shot.id}>
        {thumbnails[shot.id] ? <img src={thumbnails[shot.id]} alt={`Snapshot ${index + 1}, ${shot.width} by ${shot.height}`} /> : <span>Snapshot {index + 1}</span>}
        <button className="text-button" aria-label={`Remove snapshot ${index + 1}`} onClick={() => void command("remove_snapshot", { id: shot.id })}>Remove</button>
      </span>)}
    </div>
    {asking && !view.screen_consent && <div className="notice" role="group" aria-label="Screen snapshots">
      <p>{notice}</p>
      <div className="actions"><button className="primary" onClick={() => { allow(); setAsking(false); }}>Allow screen snapshots</button>
        <button onClick={() => setAsking(false)}>Not now</button></div>
    </div>}
  </div>;
}

const codingActions = [["clarify", "Clarify"], ["approach", "Approach"], ["code", "Code"], ["check", "Check my code"], ["dry_run", "Dry run"]] as const;

/** The coding round switch and, while it is on, the pinned problem and the fixed asks. */
export function CodingControls({ view, command }: { view: DesktopView; command: Command }) {
  const [reading, setReading] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const coding = view.coding;
  async function read(append: boolean) {
    setChoosing(false);
    setReading(true);
    try { await command("read_problem", { append }); } finally { setReading(false); }
  }
  return <div className="coding">
    <div className="coding-actions" role="group" aria-label="Coding round">
      <button className="mic-toggle" aria-pressed={Boolean(coding)} onClick={() => void command("set_coding_round", { enabled: !coding })}>
        {coding ? "Coding round on" : "Coding round off"}</button>
      {coding && <>
        <button disabled={reading} onClick={() => coding.problem ? setChoosing(!choosing) : void read(false)}>{reading ? "Reading problem…" : "Read problem"}</button>
        {choosing && <><button onClick={() => void read(true)}>Add to problem</button><button onClick={() => void read(false)}>Replace problem</button></>}
        {codingActions.map(([action, label]) => <button key={action} onClick={async () => {
          // Check my code looks at what is on screen now; the capture itself asks nothing.
          if (action !== "check" || await command("capture_screen", { send: false })) void command("coding_action", { action });
        }}>{label}</button>)}
      </>}
    </div>
    {coding && <details className="problem"><summary>{coding.problem ? "Problem" : "No problem pinned yet"}</summary>
      {coding.problem && <p className="problem-text">{coding.problem}</p>}</details>}
  </div>;
}

/** The pinned problem, editable in the main window. */
export function ProblemCard({ view, command }: { view: DesktopView; command: Command }) {
  const problem = view.coding?.problem ?? "";
  const [draft, setDraft] = useState(problem);
  useEffect(() => { setDraft(problem); }, [problem]);
  return <details className="card history"><summary>Coding round problem</summary>
    <label htmlFor="problem-text">Pinned problem</label>
    <textarea id="problem-text" rows={8} maxLength={8000} value={draft} placeholder="Use Read problem in Focus, or paste the problem here."
      onChange={event => setDraft(event.target.value)} />
    <div className="actions"><button className="primary" disabled={draft === problem} onClick={() => void command("set_problem", { text: draft })}>Save problem</button>
      <button className="stop" disabled={!problem} onClick={() => void command("set_problem", { text: "" })}>Clear problem</button></div>
  </details>;
}

export function Status({ view }: { view: DesktopView }) {
  return <span className={`pill tone-${activity(view).tone}`} role="status"><i />{activity(view).title}</span>;
}

const QUIET_MS = 12_000;

/** Big "what is happening" line with a live input level and a no-sound hint. */
export function LiveStatus({ view }: { view: DesktopView }) {
  const { peak } = useMeter(view);
  const listening = view.mode === "audio" && view.session.capture === "capturing" && !view.stopping;
  const lastSound = useRef(Date.now());
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!listening || peak > 300 || view.session.speech_active) lastSound.current = Date.now();
  }, [listening, peak, view.session.speech_active]);
  useEffect(() => {
    if (!listening) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [listening]);
  const state = activity(view);
  const quiet = listening && peak <= 300 && state.title === "Listening" && now - lastSound.current > QUIET_MS;
  return <div className={`live-status tone-${state.tone}`} role="status">
    <i aria-hidden="true" />
    <div className="live-text"><strong>{state.title}</strong>
      {state.caption ? <span className="caption" aria-hidden="true"><bdi>{state.caption}</bdi></span>
        : <span>{quiet ? "No sound from the selected device yet. Check that the call plays through it." : state.detail}</span>}</div>
    {listening && <meter aria-label="Input level" min={0} max={32768} value={peak} />}
  </div>;
}

export function Transcript({ session, useTranscript, hidden = false }: { session: Session; useTranscript: () => void; hidden?: boolean }) {
  const scroll = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);
  useLayoutEffect(() => { setFollowing(true); }, [session.session_id]);
  useLayoutEffect(() => {
    if (following && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [session.transcript, following, hidden]);
  return <section className="card transcript" aria-labelledby="transcript-title" hidden={hidden}>
    <div className="card-head"><div><p className="eyebrow">What was said</p><h2 id="transcript-title">Transcript</h2></div>
      <span className="soft-label">{sourceLabel(session.source.kind)}</span></div>
    <div ref={scroll} tabIndex={0} role="region" aria-label="Transcript timeline" className="transcript-scroll"
      onScroll={event => { const node = event.currentTarget; setFollowing(node.scrollHeight - node.scrollTop - node.clientHeight < 24); }}>
      {session.transcript_truncated && <p className="subtle">Older rows exceeded the in-memory limit.</p>}
      {session.transcript.length === 0 ? <Empty label="Nothing said yet" detail="Their words appear here as you listen. Live preview lines can still change." /> :
        session.transcript.map(line => <article className={`line ${line.stability}${line.you ? " you" : ""}`} key={`${session.session_id}:${line.you ? "you" : ""}${line.id}`}>
          <div className="line-meta"><time>{formatTime(line.span.start_ms)}</time><span>{line.you ? "You" : line.stability === "final" ? "Final" : "Live preview"}</span></div>
          <p>{line.text}</p>
        </article>)}
    </div>
    <div className="card-foot"><button onClick={useTranscript} disabled={!session.transcript.some(line => line.stability === "final") || session.transcript_truncated}>Use full transcript <Icon name="arrow" /></button>
      {!following && <button onClick={() => setFollowing(true)}>Jump to latest</button>}</div>
  </section>;
}

function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export function AnswerPanel({ question, copy, command, connected, chooseProvider, answerHeard, compact = false, footer, origin, anticipation }: {
  question: Question | null; copy: (text: string) => void; command: Command;
  connected: boolean; chooseProvider?: () => void; answerHeard?: () => void; compact?: boolean; footer?: ReactNode;
  origin?: string | null; anticipation?: Anticipation | null;
}) {
  const answer = question?.answer;
  const retry = question?.phase === "error" || question?.phase === "cancelled";
  const canRequest = retry || (question && question.source.kind !== "typed" &&
    ["candidate", "waiting", "incomplete"].includes(question.phase));
  const canCancel = question && ["answering", "drafting"].includes(question.phase);
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [question?.id, question?.revision]);
  const label = answer?.status === "checked" ? "Complete"
    : answer?.status === "provisional" ? "Writing"
    : canCancel ? "Answering" : retry ? "Try again" : answer?.status === "superseded" ? "Superseded"
    : question ? (connected ? "Ready to answer" : "Transcript only") : "Awaiting question";
  const title = "Answer";
  const text = question?.text || "A question will appear here.";
  // Detected but not settled: the interviewer may still be talking.
  const shaping = question && ["candidate", "waiting", "incomplete"].includes(question.phase);
  const followUp = question?.follow_up_to && <p className="follow-up">Follow-up to question {question.follow_up_to}</p>;
  return <section className={`card answer-panel ${compact ? "compact-answer" : ""}`} data-answer={answer?.status ?? "empty"} aria-labelledby="answer-title">
    {compact ? <div className="compact-question">
      {followUp}
      <details key={question?.id}>
        <summary aria-label="Show full current question"><span>{text}</span></summary>
        <div className="compact-question-full"><p>{text}</p></div>
      </details>
    </div> : <div className={shaping ? "question-block provisional" : "question-block"}>
      <div className="meta-line"><p className="eyebrow">{shaping ? "Question taking shape" : question ? "Question" : "Current question"}</p>{question && <span className="soft-label">Revision {question.revision}</span>}</div>
      <p className="question-text">{text}</p>
      {followUp}
      {shaping && anticipation && anticipation.candidates.length > 0 && <div className="possible" aria-live="polite">
        <p className="eyebrow">Possible interpretation · not final</p>
        <ul>{anticipation.candidates.map(c => <li key={c.family_id}>{c.question}{" "}
          <button className="text-button" onClick={() => void command("use_prepared", { familyId: c.family_id })}>Use this answer</button></li>)}</ul>
      </div>}
    </div>}
    <div className="card-head"><div>{!compact && <p className="eyebrow">Suggested answer</p>}<h2 id="answer-title">{title}</h2></div>
      <span className={`soft-label answer-${answer?.status ?? "empty"}`}>{label}</span></div>
    <div ref={scroll} className="answer-content" role="region" aria-label={`${title} text`} tabIndex={0}>
      {answer ? <>{origin && answer.status !== "superseded" && <p className="answer-origin"><span className="soft-label">{origin}</span></p>}
        <div className={answer.status === "superseded" ? "answer-body superseded" : "answer-body"}><AnswerText text={answer.text} /></div>
        {answer.status === "superseded" && <p className="subtle">This answer is from an earlier revision.</p>}</> :
        <Empty label={connected ? (canCancel ? "Waiting for an answer" : "Ready for your question") : "Transcription only"}
          detail={connected
            ? "Request an answer for a detected question or type your own." : "Connect an answer provider in Settings."} />}
    </div>
    <div className="card-foot">{canCancel ? <button onClick={() => void command("cancel_answer")}>Cancel answer</button>
      : canRequest && connected ? <button className="primary" onClick={() => void command("request_detected")}>{retry ? "Retry answer" : "Get answer"}</button>
      : !connected && chooseProvider && !answer ? <button onClick={chooseProvider}>Choose provider</button>
      : <button disabled={answer?.status !== "checked"} onClick={() => answer && copy(answer.text)}>Copy answer</button>}
      {answerHeard && <button title="Answer the interviewer's latest lines, even if no question was detected" onClick={answerHeard}>Answer what they said</button>}
      {footer}</div>
  </section>;
}

function AnswerText({ text }: { text: string }) {
  return text.split(/^```[^\n]*$/m).map((part, partIndex) => {
    if (partIndex % 2 === 1) {
      return <pre key={partIndex} tabIndex={0} aria-label="Code example"><code>{part.replace(/^\r?\n|\r?\n$/g, "")}</code></pre>;
    }
    return part.trim().split(/\n\s*\n/).filter(Boolean).map((block, index) => {
      const key = `${partIndex}:${index}`;
      const lines = block.split("\n");
      const steps = lines.map(line => /^(\d+)\.\s+(.+)$/.exec(line));
      if (steps.every(step => step !== null)) {
        return <ol key={key} start={Number(steps[0][1])}>{steps.map((step, i) => <li key={i}><InlineCode text={step[2]} /></li>)}</ol>;
      }
      const bullets = lines.map(line => /^[-*]\s+(.+)$/.exec(line));
      if (bullets.every(bullet => bullet !== null)) {
        return <ul key={key}>{bullets.map((bullet, i) => <li key={i}><InlineCode text={bullet[1]} /></li>)}</ul>;
      }
      const heading = /^#{1,6}\s+(.+)$/.exec(block);
      if (heading) return <h3 key={key}><InlineCode text={heading[1]} /></h3>;
      return <p key={key}><InlineCode text={block} /></p>;
    });
  });
}

/** Inline `code` and **bold**, the two marks answer models use inside a line. */
function InlineCode({ text }: { text: string }) {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part, index): ReactNode =>
    part.startsWith("`") && part.endsWith("`") ? <code key={index}>{part.slice(1, -1)}</code>
      : part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={index}>{part.slice(2, -2)}</strong> : part);
}

export function Empty({ label, detail }: { label: string; detail: string }) {
  return <div className="empty"><Mark size={24} /><strong>{label}</strong><p>{detail}</p></div>;
}
