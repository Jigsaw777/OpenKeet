# Desktop runtime and data boundaries

The [baseline audit](../audit/CURRENT_ARCHITECTURE.md) maps the original crates. The updated build keeps the same Rust workspace and React bridge.

```mermaid
flowchart LR
  UI[React overview, live, providers, audio, library and focus] <-->|Versioned state snapshots| Desktop[Tauri workspace]
  Desktop --> Core[Session and question lifecycle]
  Desktop --> Audio[copilot-audio]
  Audio -->|"Meter events"| UI
  Audio --> Core
  Desktop -->|Selected text route| Providers[ChatGPT, Claude API or loopback Ollama]
  Desktop -->|Windows user scope| Vault[DPAPI provider settings]
  Desktop -->|Explicit save and export| Store[SQLite on blocking workers]
  CLI[copilot CLI] --> Audio
  CLI --> Core
```

```mermaid
sequenceDiagram
  participant W as WASAPI shared mode
  participant V as PCM queue and WebRTC VAD
  participant A as SpeechRecognizer
  participant S as Session
  W->>V: 16 kHz PCM and capture timestamps
  V->>S: Speech onset and source via the session
  V->>A: Optional bounded preview and final job
  A->>S: Interim or final revision
  Note over W,A: On capture error, drain queued PCM before Recovery
  S->>S: Group final text, suppress repeats, link follow-ups
  S->>S: Manual request or opt-in automatic settling
  S->>S: Accept answers for current revision only
```

One selected Windows route runs per session. The audio pipeline owns separate capture, segment and decoder workers. `SpeechRecognizer` handles bounded PCM segments and allows the pipeline to test recovery independently of native inference. Full duplex, GPU, process-isolated ASR, and external transcription routing remain open.

Live automatic answers are disabled by default. Explicit requests preserve the detected question ID and revision. Short punctuated live questions can settle sooner than long or revised questions. Ongoing speech still prevents automatic commitment. Connected provider requests stream text through the same revision guard. A provider switch cancels active work. Request context contains the current question, an available linked parent question and answer, and, unless the user turns it off, up to 24 recent finished turns labelled by speaker. The user's own speech ends the interviewer's question, so a follow-up after the user answered gets its own question ID. Screen snapshots the user took travel as IDs; the desktop adds the images, held in memory only, when it calls the provider. [Request context](../adr/0003-request-context.md) [Provider authorization audit](../audit/PROVIDER_AUTHORIZATION.md)

Windows owns a tray icon and registers the global Ctrl+Alt+I shortcut. While a session is live it also registers Ctrl+Alt+M, which switches the microphone, and Ctrl+Alt+S, which takes a screen snapshot, and releases both when the session stops. The main workspace and Focus use native tool-window styles. Their style callback preserves those bits when the framework changes visibility or pinning.

Saved sessions use a versioned SQLite library in the Tauri app-local data directory. An explicit save stores retained final text and checked answers with a user-selected title. Endpoint identifiers and diagnostics are excluded. SQLite operations run off the main and audio threads. The store serializes save updates in a transaction and leaves existing notes intact. Search is a literal substring across the most recent matching titles and transcripts, limited to 50 rows. A native Save dialog chooses new export files. The library can delete saved data independently of the current workspace.
