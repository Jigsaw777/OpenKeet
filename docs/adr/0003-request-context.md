# 0003 · Request context: conversation and turn-taking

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
