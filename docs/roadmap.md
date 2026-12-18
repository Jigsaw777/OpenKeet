# OpenKeet roadmap

## In the Windows preview

- Local transcription from one Windows microphone or playback device, or from call audio and your microphone together, with question detection. Your microphone can be switched on and off during the session.
- Answers that use the recent conversation, and screen snapshots on request for models that read images.
- A coding round mode with a pinned problem and fixed asks for data-structures-and-algorithms practice.
- Optional answer providers, including local Ollama and Claude Console. ChatGPT plan usage is a preview integration.
- Local history with search, notes, export, and deletion.
- Interview prep in source builds: [interview packs](features/instantprep.md), [experience review](features/truestory.md), [prepared answers](features/anticipate.md), [practice](features/challenge-mode.md), and [community packs](features/community-packs.md).

## Before a public release

1. Finish the [source and distribution review](audit/OPENKEET_LAUNCH.md), including notices and installer signing.
2. Recheck install and first-run setup on a clean Windows 11 x64 account.
3. Verify physical microphones, headset changes, scaling, and keyboard recovery.
4. Verify real provider authorization, account limits, and disconnect behavior.

## Areas to explore

- Better recognition of technical terms and short follow-up questions.
- Easier first-run setup and clearer recovery messages.
- Accessibility feedback.
- More local model choices where compatibility and redistribution terms are clear.

See the [feature audit](audit/FEATURE_PARITY_MATRIX.md) for implementation gaps. Share your use case in [Discussions](https://github.com/Jigsaw777/OpenKeet/discussions).
