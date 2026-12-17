# Validation

These results apply to the Python prototype. See the [migration guide](docs/legacy-python.md) for the current Windows app and its test paths.

November 4, 2026. Windows 11 25H2, build 26200.9711, Python 3.12.10.

## Windows checks

| Check | Method | Observed result |
| --- | --- | --- |
| Display affinity | Native Windows readback before show and after map | Main window, file-path dialog, and dropdown returned `0x11`. Reposting after recreating the dropdown's HWND also returned `0x11` before it mapped. |
| Desktop shortcut | Windows Script Host and PowerShell launcher | Built a fresh virtual environment, installed dependencies, and opened the app under `pythonw.exe`. The second launch reused the environment. The main window returned `0x11`, and `tiny.en` loaded before listening started. Python and Claude Code were already installed, so the missing-tool WinGet paths were not exercised. |
| Local recording | FFmpeg 9.0.2, `gdigrab` desktop-region recording, 10 fps, 8 frames per run | The assistant covered the test background with exclusion off. With exclusion on, all recorded frames showed the background while the assistant remained mapped and its text remained visible locally. |
| Controlled screen share | Chrome 156.0.8078.80, full-display `getDisplayMedia`, separate local WebRTC receiving tab | The decoded video showed the synthetic answer with exclusion off. After fresh frames arrived with exclusion on, the receiver showed only the background in that region. The app remained mapped on the sending display. |
| WASAPI | Windows default and explicit `Speaker (Realtek(R) Audio)` output. Synthetic playback and a fixture recognizer. | Silence produced no transcript events. Playback produced a rolling partial and final. Stop, restart, and second stop completed on both routes. The test restored the endpoint's initial mute state. SoundCard reported data discontinuity warnings during playback transitions. |
| Local transcription | Default Realtek output and real `tiny.en` Whisper | A spoken process-versus-thread question and a follow-up constraint each produced rolling partials and a correct final transcript. |
| Other receiving views | Second device, Meet, Teams, or Zoom | Unverified. The Chrome test used two local tabs. |
| Headset and physical endpoint changes | Headset and a second playback endpoint | Unverified. Windows exposed one playback endpoint. Signed-in provider behavior also remains unverified. |

## November 5 update

- The visible assistant window and file-path prompt had the native Windows tool-window flag, with the taskbar-forcing flag cleared and capture affinity at `0x11`. Direct inspection of the taskbar and Alt+Tab views remains pending.
- On five synthetic technical questions totaling 28.29 seconds, `small.en` made 1 word error out of 68. `base.en` and `tiny.en` each made 7. Decode times were 12.32, 3.50, and 1.84 seconds, respectively, on this PC.
- The default `small.en` produced a rolling partial before the end of a 6.48-second WASAPI playback clip and correctly transcribed “idempotency keys” in its final. The faster models misspelled that term on the same samples. A separate loopback clip still produced “codelink” for “Kotlin.” The probe restored the endpoint's initial mute state.

## Window recall and pause checks

- Pressing **Ctrl+Alt+I** from a separate foreground app restored and focused the hidden assistant. The visible window still had the tool-window style and capture affinity `0x11`.
- In a compact window, the Assistant and Audio tabs scrolled. The answer and transcript held their reading positions during streaming and followed new text when already at the end.
- With `small.en`, a synthetic question containing 0.60- and 1.60-second pauses yielded one checked question with the follow-up constraint intact. Controlled timestamps also verified a 1.75-second pause, speech resuming before its transcript, and a distinct next question.

## Transcript accuracy and controls

- On synthetic audio, the previous decoder wrote “LRU Cash” for a short fragment. With speech hints and the updated final decoder, `small.en` produced “LRU cache,” kept “cash” in a business question, and returned no completed transcript for a non-speech tone. A supplied local name hint preserved its spelling. The original interview audio was unavailable for comparison.
- A Windows app check copied the full transcript despite an active selection and sent more than 4,000 characters through a test provider. Clearing while listening kept delayed results for earlier speech out of the cleared box. Sonnet was selected on startup and when switching back to Claude.

## Complete the remaining Windows checks

1. Open the **OpenKeet (Legacy)** desktop shortcut and put synthetic text in the assistant. In a test meeting, share the full display to a second device. Compare the receiver's view with exclusion off and on. Repeat with window sharing if you use that mode.
2. Open an assistant dropdown and an import path prompt during the test. Record the Windows build, meeting app and version, share mode, and what each device displays.
3. Connect a headset, route playback to it, refresh inputs, and select its system output. Load a speech model and play a known spoken clip. Confirm a rolling partial, a completed transcript, and no transcript during silence.
4. Change the Windows default while listening to **System output (default)**. Confirm the app asks you to restart and then listens to the new default. Repeat with the headset explicitly selected and unplug it. Confirm a visible error, then refresh, select an available output, and restart.
5. Check a signed-in provider and play a question with a late constraint. Confirm the provisional draft gives way to a checked revision and the session export contains the checked answer.

## Desktop app: microphone switch

December 17, 2026. Desktop debug build, Windows 11 build 26300.10251. Output `Speaker (Realtek(R) Audio)`, microphone `Microphone Array (Intel® Smart Sound Technology for Digital Microphones)`, Whisper `small.en`. A script drove the app through its own commands and read the microphone's Windows audio sessions to see whether OpenKeet still held it open.

| Check | Observed result |
| --- | --- |
| **Mic off** mid-session | The app's capture session on the microphone ended within 1.5 s: the device was closed. The call kept being transcribed: frames kept rising and the session's ready time did not change, so the call capture and the speech model were not restarted. |
| **Mic on** again | The microphone reopened in the same session. |
| **Pause**, **Resume**, **Stop** | Pause closed the microphone, Resume reopened it as it was left, and Stop closed it and released the shortcut. |
| Ctrl+Alt+M | Taken by OpenKeet only while a session was running or paused, and free again after Stop. On December 18, a real key press with Notepad in front switched the microphone in the release build; the update counter moved. Ctrl+Alt+I brought Focus back. Keys sent from the test shell itself reach no hotkey, so these presses went through computer use. |
| Windows echo cancellation | With the GameChat stream category, the microphone reported the echo-cancellation effect and let OpenKeet set the call's output as its reference. |
| Ctrl+Alt+S | Already registered by another app on this PC. |
| Microphone discontinuity | Once, during a screen takeover, Windows flagged a discontinuity on the microphone and the lane switched off. The microphone now fills such a gap with up to 0.5 s of silence and keeps going; the call still stops. A following 2-minute run stayed on. |

## Desktop app: screen snapshots

December 17, 2026. Same PC: one 1920 × 1080 display at 125% scaling. The OpenKeet window under test was painted magenta. A separate PowerShell screen copy, which uses the ordinary capture path, served as the control.

| Capture | Visible OpenKeet window | Screen-share privacy | Control before | Snapshot | Control after |
| --- | --- | --- | --- | --- | --- |
| Whole screen | Focus | Off | 278,440 magenta pixels | 1920 × 1080, no magenta | 278,440 |
| Whole screen | Focus | On | none | 1920 × 1080, no magenta | none |
| Whole screen | Main window | Off | 275,544 | 1920 × 1080, no magenta | 275,544 |
| Whole screen | Main window | On | none | 1920 × 1080, no magenta | none |
| Window in front | Focus or main window | Off and on | as above | 1920 × 1020 app window, no magenta | as above |

With privacy off, OpenKeet was excluded for the capture only: the control saw it again right after. With privacy on, it stayed excluded. The whole-screen snapshot has physical pixels at 125% scaling. Not checked: a second monitor and 150% scaling (one display), and an answer from a vision model on each route. On December 18, Ctrl+Alt+S still belonged to another app, so OpenKeet registered Ctrl+Alt+Shift+S; a real press of it with Notepad in front took one snapshot and sent it for an answer at once, with the image.

## Desktop app: coding round

December 17, 2026. The desktop debug build against a local stand-in for Ollama on `127.0.0.1:11434`, which listed one vision model and one text-only model, kept the last chat request, and streamed a short answer.

- **Approach** with two snapshots, language Kotlin and a pinned problem: the request used the coding instructions without a depth line, carried the language, then the problem, then the question, both images, and `num_predict` 4,000. The answer streamed and was checked.
- **Read problem**: one capture with the extraction instructions; the returned text was pinned.
- A question with snapshots on the text-only model failed before any chat request with "This model can't read screen snapshots. Choose a vision model in Settings → Answers, or remove the snapshots."
- Focus at 420 × 510 showed the snapshot chips, the coding row and the answer together.

Not checked: a real model's answers, and the ChatGPT and Claude routes with images.
