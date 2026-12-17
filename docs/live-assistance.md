# Live interview assistance

OpenKeet follows a live interview as it happens. It transcribes the selected audio, flags likely questions, and shows answer suggestions in Focus when an answer model is connected. Get permission before processing someone else's audio.

1. Select one source under **Listen to**. Choose your microphone or the Windows playback device carrying the call. With a playback device selected, **Also transcribe my microphone** adds your own side: those lines are labelled **You** and are never read as a question. The checkbox sets how the session starts. During the session, **Mic on** and **Mic off** in Focus and the live bar switch it, as does **Ctrl+Alt+M**. Off closes the microphone, so the Windows microphone indicator goes out, and the call keeps being transcribed. Wear headphones for it. Through speakers the microphone hears the call too. Where Windows offers echo cancellation for your microphone, OpenKeet uses it. Lines that still overlap the call's speech are dropped as echo, and a notice suggests headphones when that keeps happening.
2. Set up the **Speech model**. If you connect an [answer model](ai-providers.md), review **Answer detected questions automatically** before you start. Turn it off if you want to request each suggestion yourself.
3. Select **Start listening**. The Focus window shows the listening status, detected question, and current answer. While someone is speaking, the status line shows the words heard so far and updates as they continue. The transcript fills in a sentence at a time, without waiting for them to stop. Select **Get answer** to request a suggestion. If a question is missed, try **Answer what they said** or type it in the main window and press **Enter**.
4. Use **Pause** or **Stop** when appropriate. Pause, hide and stop apply to your microphone too, and **Resume** brings it back as you left it. Hiding the window pauses listening. Bring it back through the tray icon or **Ctrl+Alt+I**, then select **Resume**. **Ctrl+Alt+M** is registered only while a session is running or paused, so other apps keep that key the rest of the time. If another app already owns it, OpenKeet uses **Ctrl+Alt+Shift+M** instead; point at **Mic on** or **Mic off** to see which. If Windows refuses both, the button still works. A paused session keeps its speech model in memory for 10 minutes, so resuming within that time starts at once. After that, or after **Stop**, the model is released and loads again on the next start.
5. If a notice says the output is muted or at zero volume, turn its sound on or switch to headphones. A muted output can reach OpenKeet as silence.
6. If the audio device drops out mid-session, OpenKeet reopens it up to three times and then switches to the Windows default device of the same kind. A notice says audio was interrupted. If that also fails, the session stops with **Retry same source**. A microphone failure only ends the **You** lines: the button returns to **Mic off**, and **Mic on** tries the microphone again.

Answers see the recent conversation, so they build on what you already said and use constraints the interviewer gave earlier. When you answer and the interviewer then asks more, that becomes a new follow-up question instead of a revision of the old one. Turn this off with **Send recent conversation with each request** in **Settings → Answers**.

## Coding round

For a data-structures-and-algorithms problem, tick **Coding round** on the start card, or select **Coding round off** in Focus to switch it on. It changes what goes with each request and the instructions the model follows. Listening and question detection stay the same.

1. Open **Settings**, then **Answers**. Enter your **Coding round language**, such as Kotlin, and choose what automatic answers give: **A hint**, **The approach** (default) or **A full solution**.
2. Bring the problem into view and select **Read problem** in Focus. OpenKeet captures the screen once and asks the model to copy the statement, constraints, examples and function signature as text. Expand **Problem** to check it. For a long statement, scroll and select **Read problem** again, then **Add to problem**. **Replace problem** starts over. Edit or clear it under **Coding round problem** in the main window.
3. Use the actions in Focus. Each sends the language, the problem, your snapshots, the recent conversation, and a fixed request:
   - **Clarify**: the problem in two lines and up to three clarifying questions the conversation has not settled.
   - **Approach**: the simplest correct idea, then a better one, why it works, and its complexity. It builds on an approach you already stated.
   - **Code**: complete code in your language with the problem's signature.
   - **Check my code**: captures the screen first, then reviews your code for bugs, edge cases and complexity, with corrected lines.
   - **Dry run**: the first example walked through step by step, then edge cases.
4. Questions the interviewer asks are answered against the problem, your snapshots and what you said. The depth setting limits only these automatic answers; the actions always do what their name says.

Answers in a coding round can be up to about 4,000 tokens, so a full solution is not cut off. **Read problem** and **Check my code** need screen snapshots allowed and a model that reads images.

## Show the answer model your screen

1. In Focus, select **Capture screen**, or press **Ctrl+Alt+S** during a session. The first time, read the notice and select **Allow screen snapshots**, then press it again.
2. OpenKeet takes one picture of the window in front of it, such as your editor, never of its own windows. A chip with a small preview appears in Focus. **Remove** takes it away.
3. With an answer provider connected, the snapshot goes for an answer right away: for the detected question still waiting for one, or else for what is on your screen at this point of the conversation. Later requests (**Get answer**, **Answer what they said**, a typed question) send it too until you remove it. Up to 4 are kept.

To capture the whole screen instead, open **Settings**, then **Answers**, and change **Capture screen takes**. Snapshots need a model that reads images. When you choose a model in **Settings → Answers**, the list marks each one **reads images** or **text only**. If you use a text-only model anyway, the answer says so: choose another model, or remove the snapshots. **Ctrl+Alt+S** works only while a session is running or paused. If another app already owns it, OpenKeet uses **Ctrl+Alt+Shift+S**, shown on the button. The button always works.

Question detection can miss short follow-ups or misread a statement as a question. Check the transcript and the current question before relying on a suggestion. Select **Transcription only** for a session without AI answers.

After stopping, save to **History** only if you want to keep the retained text. [What OpenKeet processes and stores](privacy.md)

## Screen-share privacy on Windows

1. Open **Settings**, then **Audio and display**.
2. Turn on **Screen-share privacy**. It applies to the workspace and the Focus overlay until you turn it off or quit OpenKeet.
3. Check the receiving view in your screen-sharing app before relying on the setting.

The setting starts off each time you launch OpenKeet. It uses Windows display affinity, which applies to compatible capture methods. [Microsoft's display affinity documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowdisplayaffinity)
