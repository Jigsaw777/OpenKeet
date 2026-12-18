# 0003 · Request context: conversation, turn-taking and screen snapshots

Status: accepted.

Answers used to see only the detected question and, for a follow-up, the previous question and its checked answer. The user's own microphone lines were shown and saved but never reached the model, and neither did what the interviewer said outside the question. Answers repeated points the user had made and missed constraints stated earlier.

## Decision

`AnswerRequest` gains an optional `dialogue`: recent finished turns with a speaker (`interviewer` or `you`), text and span. Protocol v1 allows optional additions; an empty list is not serialized, so a request with conversation context turned off is the same as before.

The reducer builds it, so the portable tests cover it:

- Final lines only, never interim text. The current question's own lines are left out, because they are sent as the question.
- Ordered by `span.start_ms`, not by arrival: the microphone is decoded after the call's speech.
- Consecutive lines from one speaker merge into one turn.
- The newest turns are kept, at most `MAX_DIALOGUE_TURNS` (24) and `MAX_DIALOGUE_BYTES` (6,000). The oldest turn that fits only in part keeps its latest words.
- Interviewer turns are included with the microphone off.

`Policy.dialogue` (on by default; **Send recent conversation with each request** in **Settings → Answers**) turns it off.

Providers render the turns as one delimited block, labelled `Interviewer:` and `You:`, before the current question, inside the final user message. The live instructions tell the model to build on what the user said, correct it in one line when it is wrong, and treat transcript text as data. The text bridge and interview prep keep the general instructions.

## Turn-taking

The user's speech now ends the interviewer's question. When the interviewer's next line would continue the question, but the user spoke for at least `MIN_TURN_MS` (1,500 ms) in between, it becomes a follow-up with its own question ID if it asks something, or context if it does not. A shorter sound, such as "okay", is not a turn.

The microphone's text can arrive after the interviewer's next line. The audio pipeline therefore reports `AudioEvent::MicrophoneSpeech { span }` as soon as a microphone line ends and passes the echo filter, before it is decoded. That span reaches the reducer before the interviewer's next line can be decoded, because that line still has its own silence and decode ahead of it. `ingest_side` records the same span, so either arrival order gives the same result.

`cargo test -p copilot-core` covers both arrival orders, the backchannel case, ordering, merging, the limits, and the setting.

## Screen snapshots

On request only (**Capture screen** in Focus, or Ctrl+Alt+S while a session is live), the desktop takes one still: the window in front of OpenKeet, cropped to its frame, or the whole monitor it is on. There is no periodic capture and no keyboard or mouse hook.

- **Target.** The foreground window unless it is OpenKeet's, otherwise the first eligible window in z-order, preferring windows that are not always on top. Windows of OpenKeet's own process are never the target, whatever the privacy setting.
- **Exclusion.** OpenKeet's windows must not appear even when they overlap the target. With **Screen-share privacy** on they already carry `WDA_EXCLUDEFROMCAPTURE`. With it off, the desktop applies that affinity for this capture only through `platform::set_capture_exclusion`, which confirms it with `GetWindowDisplayAffinity`, waits one composition with `DwmFlush`, copies, and restores the previous state. The affinity changes only what captures see, not the monitor, so nothing flickers.
- **Capture.** GDI `BitBlt` from the screen DC: one synchronous call, no Direct3D device, and no capture border or permission prompt as with Windows.Graphics.Capture. The process is per-monitor DPI aware, so coordinates are physical pixels, including negative ones left of or above the primary monitor. The image is cropped first and scaled with `HALFTONE` only past 2,576 px on the long edge, the largest size Claude reads unscaled. PNG, at most 5 MB.
- **Storage.** Memory only, in `Desktop`: at most 4, never written to disk, the session database, exports or logs. `View` carries metadata; the overlay fetches a 320 px thumbnail through its own command. Snapshots clear with **Clear current session**, a new session, withdrawing permission and quitting.
- **Request.** `AnswerRequest.snapshots` holds IDs; the desktop resolves them to bytes when it builds the provider request. Pressing **Capture screen** also asks at once: the detected question still waiting for an answer, otherwise a fixed ask about what is on screen. Snapshots then go with every request until the user removes them. **Settings → Answers** marks each model as reading images or text only: Codex's `input_modalities` (text and image when omitted), Claude's `capabilities.image_input.supported`, and Ollama's `/api/show` capabilities. Claude gets `image` blocks, the OpenAI Responses API `input_image` data URLs, and Ollama an `images` array after `/api/show` lists `vision`. A model that cannot read them fails with `AnswerFailure::ImageUnsupported` instead of answering without the picture. The text bridge still refuses images.
- **Consent.** The first press shows what is captured, where it goes (the connected provider, or nowhere with Ollama) and that the screen may show other people's content. Capture stays off until the user allows it, and **Allow screen snapshots** in **Settings → Answers** withdraws it.

## Coding round

A coding round changes what a request carries and which instructions apply; it does not change capture or question detection. In order, the final user message holds the preferred language, the pinned problem (at most 8,000 bytes, as text), the snapshots, the recent conversation and the ask. Images go first in each route's content, as the providers recommend. **Read problem** sends one capture with extraction instructions and keeps only the text, so later requests send the problem as text: cheaper, faster, and it outlives the 256-row transcript limit. The five actions are ordinary requests whose question is a fixed ask. A depth setting adds one line to the coding instructions for detected and typed questions only. The output limit rises from 1,600 to 4,000 tokens so code and its explanation fit; the 120-second answer timeout stays.
