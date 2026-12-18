import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Command } from "./components";
import { providerLabel } from "./protocol";
import type { DesktopView, ProviderKind } from "./protocol";

type Connections = {
  chatgpt_account: string | null;
  chatgpt_registered: boolean;
  claude_key_saved: boolean;
  error: string | null;
};
/** `vision`: reads images, so screen snapshots work. Absent or null when the provider does not say. */
type Model = { id: string; name: string; vision?: boolean | null };
type Route = ProviderKind | "off";

const names = { chatgpt: "ChatGPT / Codex", claude: "Claude", ollama: "Ollama" };

const optionsKey = "copilot-answer-options";
/** How answer requests are put together. Kept here and sent to the desktop when they change. */
export type AnswerOptions = { dialogue: boolean; screen_consent: boolean; screen_target: "window" | "screen"; language: string; depth: "hint" | "approach" | "full" };

function storedOptions(): AnswerOptions {
  try {
    const saved = JSON.parse(localStorage.getItem(optionsKey) || "{}");
    return { dialogue: saved.dialogue !== false, screen_consent: saved.screen_consent === true,
      screen_target: saved.screen_target === "screen" ? "screen" : "window",
      language: typeof saved.language === "string" ? saved.language.slice(0, 60) : "",
      depth: saved.depth === "hint" || saved.depth === "full" ? saved.depth : "approach" };
  } catch {
    return { dialogue: true, screen_consent: false, screen_target: "window", language: "", depth: "approach" };
  }
}

export function useAnswerOptions(enabled: boolean) {
  const [options, setOptions] = useState(storedOptions);
  const [error, setError] = useState("");
  // The overlay and the main window each keep a copy. A change in one reaches the other.
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === optionsKey) setOptions(storedOptions()); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    localStorage.setItem(optionsKey, JSON.stringify(options));
    void invoke("set_answer_options", { options }).then(() => setError(""), problem => setError(String(problem)));
  }, [enabled, options]);
  return { options, error, change: (fields: Partial<AnswerOptions>) => setOptions(current => ({ ...current, ...fields })) };
}

/** What a screen snapshot holds and where it goes, shown before the first one and in Settings. */
export function screenNotice(kind: ProviderKind | undefined) {
  const where = kind === "ollama" ? "With Ollama the picture stays on this PC."
    : kind ? `With ${names[kind]} the picture goes to ${names[kind]}.` : "It goes to the answer provider you connect.";
  return `Capture screen takes one picture of the window in front of OpenKeet, or the whole screen, when you press it, and asks for an answer with it right away. OpenKeet's own windows are never in it. It stays in memory, goes with your answer requests until you remove it, and is never saved. ${where} Your screen may show other people's content: capture only what you have permission to share.`;
}

export function ProviderSetup({ view, enabled, visible, command, done, answerOptions }: {
  view: DesktopView;
  enabled: boolean;
  visible: boolean;
  command: Command;
  done: () => void;
  answerOptions: ReturnType<typeof useAnswerOptions>;
}) {
  const { options } = answerOptions;
  const [connections, setConnections] = useState<Connections | null>(null);
  const [kind, setKind] = useState<Route>(view.provider?.kind ?? "off");
  const [models, setModels] = useState<Model[]>([]);
  const [model, setModel] = useState(view.provider?.model ?? "");
  const [key, setKey] = useState("");
  const [editingKey, setEditingKey] = useState(false);
  const [pending, setPending] = useState<"sign-in" | "models" | "saving" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const active = view.provider?.kind === kind && view.provider.model === model;
  const chosen = models.find(item => item.id === model);
  const connected = kind === "chatgpt" ? Boolean(connections?.chatgpt_account) :
    kind === "claude" ? Boolean(connections?.claude_key_saved) : kind === "ollama";
  const disabled = !enabled || !connections || pending !== null || Boolean(connections.error);

  useEffect(() => {
    if (!enabled || !visible || connections) return;
    let current = true;
    void invoke<Connections>("provider_connections").then(value => {
      if (!current) return;
      setConnections(value);
      // Fill the model list for the active provider so switching models needs no extra click.
      const active = view.provider?.kind;
      if (active && !value.error) void perform("models", () => loadModels(active));
    }).catch(problem => { if (current) setError(String(problem)); });
    return () => { current = false; };
  }, [enabled, visible, connections]);

  function setCatalog(provider: ProviderKind, catalog: Model[]) {
    setModels(catalog);
    const previous = view.provider?.kind === provider ? view.provider.model : "";
    setModel(catalog.find(entry => entry.id === previous)?.id ?? catalog[0]?.id ?? "");
    if (!catalog.length) setNotice(provider === "ollama" ? "Ollama is running. Install a local model and try again." : "This account returned no models.");
  }

  async function perform(step: NonNullable<typeof pending>, action: () => Promise<void>) {
    setPending(step);
    setError("");
    setNotice("");
    try { await action(); }
    catch (problem) { setError(String(problem)); }
    finally { setPending(null); }
  }

  async function loadModels(provider: ProviderKind) {
    setCatalog(provider, await invoke<Model[]>("provider_models", { kind: provider }));
  }

  function chooseRoute(route: Route) {
    setKind(route);
    setModels([]);
    setModel(view.provider?.kind === route ? view.provider.model : "");
    setError("");
    setNotice("");
    setKey("");
    setEditingKey(false);
    if (route === "ollama" || (route === "chatgpt" && connections?.chatgpt_account) ||
        (route === "claude" && connections?.claude_key_saved)) {
      void perform("models", () => loadModels(route));
    }
  }

  function signIn(differentAccount: boolean) {
    void perform("sign-in", async () => {
      setConnections(await invoke<Connections>("sign_in_chatgpt", { differentAccount }));
      setModels([]);
      setModel("");
      setPending("models");
      await loadModels("chatgpt");
    });
  }

  function disconnect(provider: "chatgpt" | "claude") {
    void perform("saving", async () => {
      try { setConnections(await invoke<Connections>(provider === "chatgpt" ? "sign_out_chatgpt" : "clear_claude_key")); }
      catch (problem) {
        setConnections(await invoke<Connections>("provider_connections"));
        throw problem;
      } finally {
        setModels([]);
        setModel("");
      }
    });
  }

  function saveClaude() {
    void perform("saving", async () => {
      const [next, catalog] = await invoke<[Connections, Model[]]>("save_claude_key", { key });
      setConnections(next);
      setKey("");
      setEditingKey(false);
      setCatalog("claude", catalog);
    });
  }

  function apply() {
    void perform("saving", async () => {
      const saved = kind === "off" ? await command("disable_answer_provider")
        // The button sits under the disclosure below, so pressing it is the consent.
        : await command("select_answer_provider", { route: { kind, model }, consent: true });
      if (saved) done();
    });
  }

  return <section className="card settings-card" aria-labelledby="answers-title">
    <div className="section-heading"><h2 id="answers-title">Answers</h2></div>
    <p aria-label="Active answer provider" role="status" className="provider-account">Now using <strong>{providerLabel(view.provider)}</strong></p>
    <label htmlFor="answer-provider">Answer provider</label>
    <select id="answer-provider" value={kind} disabled={disabled} onChange={event => chooseRoute(event.target.value as Route)}>
      <option value="off">Transcription only</option>
      <option value="chatgpt">{names.chatgpt}</option><option value="claude">{names.claude}</option><option value="ollama">{names.ollama}</option>
    </select>
    {kind === "off" && <p className="subtle">You can start a session with a local transcript.</p>}
    {kind === "chatgpt" && <>
      {!connected && <button disabled={disabled} onClick={() => signIn(false)}>Continue with ChatGPT</button>}
      {connected && <details className="advanced-settings"><summary>ChatGPT account</summary>
        <p className="subtle provider-account">{connections?.chatgpt_account}</p>
        <div className="actions"><button disabled={disabled} onClick={() => signIn(false)}>Reconnect</button>
          <button disabled={disabled} onClick={() => signIn(true)}>Use another account</button>
          <button disabled={disabled} onClick={() => disconnect("chatgpt")}>Sign out</button></div>
      </details>}
      {!connected && connections?.chatgpt_registered && <button className="text-button" disabled={disabled} onClick={() => signIn(true)}>Use another account</button>}
      {pending === "sign-in" && <div className="actions"><p role="status">Finish sign-in in your browser.</p>
        <button onClick={() => void invoke("cancel_chatgpt_sign_in").catch(problem => setError(String(problem)))}>Cancel sign-in</button></div>}
    </>}
    {kind === "claude" && <>
      {(!connected || editingKey) && <>
        <p className="subtle">Use a Claude Console API key. Requests use that workspace’s billing.</p>
        <button disabled={disabled} onClick={() => void perform("saving", () => invoke("open_claude_console"))}>Open Claude Console</button>
        <label htmlFor="claude-key">Claude Console API key</label>
        <div className="field-row">
          <input id="claude-key" type="password" autoComplete="off" maxLength={512} value={key} disabled={disabled} onChange={event => setKey(event.target.value)} />
          <button disabled={disabled || !key.trim()} onClick={saveClaude}>Check and save key</button>
        </div>
      </>}
      {connected && !editingKey && <details className="advanced-settings"><summary>Claude key</summary>
        <div className="actions"><button disabled={disabled} onClick={() => setEditingKey(true)}>Replace key</button>
          <button disabled={disabled} onClick={() => disconnect("claude")}>Remove key</button></div>
      </details>}
    </>}
    {kind !== "off" && connected && !editingKey && <>
      <label htmlFor="answer-model">Model</label>
      <div className="field-row">
        <select id="answer-model" value={model} disabled={disabled || !models.length} onChange={event => setModel(event.target.value)}>
          {!models.some(item => item.id === model) && <option value={model}>{model || "Load available models"}</option>}
          {models.map(item => <option key={item.id} value={item.id}>{item.name}{item.vision === true ? " · reads images" : item.vision === false ? " · text only" : ""}</option>)}
        </select>
        <button disabled={disabled} onClick={() => void perform("models", () => loadModels(kind))}>Refresh models</button>
      </div>
      {chosen?.vision === true && <p className="subtle" role="status">This model reads images, so Capture screen, Read problem and Check my code work with it.</p>}
      {chosen?.vision === false && <p className="notice" role="status">This model is text only. Capture screen, Read problem and Check my code need a model that reads images.</p>}
      {kind !== "ollama" && models.length > 0 && !active && <p className="subtle">
        Pressing Use {names[kind]} sends detected questions and recent transcript to {names[kind]} to write answers.</p>}
    </>}
    {kind !== "off" && <>
      <label className="checkbox"><input type="checkbox" checked={options.dialogue} disabled={!enabled} aria-describedby="dialogue-help"
        onChange={event => answerOptions.change({ dialogue: event.target.checked })} /> Send recent conversation with each request</label>
      <p id="dialogue-help" className="subtle">Up to the last 24 turns: what the interviewer said, and what you said while your microphone was on. Answers then build on your points and use what they told you. Off sends only the question.</p>
      <label htmlFor="screen-target">Capture screen takes</label>
      <select id="screen-target" value={options.screen_target} disabled={!enabled} onChange={event => answerOptions.change({ screen_target: event.target.value as AnswerOptions["screen_target"] })}>
        <option value="window">The window in front (default)</option>
        <option value="screen">The whole screen it is on</option>
      </select>
      <label className="checkbox"><input type="checkbox" checked={options.screen_consent} disabled={!enabled} aria-describedby="screen-consent-help"
        onChange={event => answerOptions.change({ screen_consent: event.target.checked })} /> Allow screen snapshots</label>
      <p id="screen-consent-help" className="subtle">{screenNotice(view.provider?.kind)}</p>
      <label htmlFor="coding-language">Coding round language</label>
      <input id="coding-language" value={options.language} maxLength={60} placeholder="Kotlin" disabled={!enabled}
        onChange={event => answerOptions.change({ language: event.target.value })} />
      <label htmlFor="coding-depth">In a coding round, automatic answers give</label>
      <select id="coding-depth" value={options.depth} disabled={!enabled} onChange={event => answerOptions.change({ depth: event.target.value as AnswerOptions["depth"] })}>
        <option value="hint">A hint</option>
        <option value="approach">The approach (default)</option>
        <option value="full">A full solution</option>
      </select>
      <p className="subtle">Clarify, Approach, Code, Check my code and Dry run always do what their name says.</p>
      {answerOptions.error && <p className="notice" role="alert">{answerOptions.error}</p>}
    </>}
    {(error || connections?.error) && <p className="notice" role="alert">{error || connections?.error}</p>}
    {notice && <p className="subtle" role="status">{notice}</p>}
    {pending === "models" && <p className="subtle" role="status">Checking available models…</p>}
    {pending === "saving" && <p className="subtle" role="status">Checking the connection…</p>}
    <div className="actions">
      {kind === "off" ? (view.provider && <button className="primary" disabled={disabled} onClick={apply}>Use transcription only</button>) :
        <button className="primary" disabled={disabled || active || editingKey || !models.some(item => item.id === model)} onClick={apply}>Use {names[kind]}</button>}
      <button onClick={done}>Back to session</button>
    </div>
  </section>;
}
