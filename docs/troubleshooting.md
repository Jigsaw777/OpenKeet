# Troubleshoot OpenKeet

Start with the status line. It says what OpenKeet is doing and what to try next. To separate audio problems from answer problems, connect an answer model and send a typed question under **Ask a question**. If an answer arrives, check the audio setup next.

| What you see | What to try |
| --- | --- |
| Build or install fails | Use Windows 11 x64. Check WebView2, the MSVC C++ tools and Windows SDK, CMake, LLVM/libclang, Rust, and Node.js 24. The [build guide](desktop-slice.md#build-and-test) explains `LIBCLANG_PATH`. Use the exact first error in a bug report. |
| The window disappears or startup seems stuck | Check the Windows tray for **Show OpenKeet**. Try **Ctrl+Alt+I**. If the app never appears, check the build or installer output and the WebView2 runtime. |
| Microphone is missing | Plug it in, check that Windows lists it as an input, allow desktop-app microphone access, then refresh the device list. |
| Your lines are missing or a notice suggests headphones | Your microphone is hearing the call through the speakers, and those lines are dropped as echo. Wear headphones. Check that the button says **Mic on**. |
| An answer says the model can't read screen snapshots | The selected model is text only. Choose a vision model in **Settings → Answers**, or select **Remove** on each snapshot in Focus. For Ollama, pick a model whose page lists vision. |
| **Read problem** copied the wrong text or missed part | Bring the whole problem into view and select **Read problem**, then **Replace problem**. For a long statement use **Add to problem** after scrolling. You can also edit it under **Coding round problem** in the main window. |
| Ctrl+Alt+S does nothing | It works only while a session is running or paused. If another app owns it, OpenKeet uses **Ctrl+Alt+Shift+S**: point at **Capture screen** to see which. If neither is free, use the button. |
| Ctrl+Alt+M does nothing | It works only while a session is running or paused. If another app owns it, OpenKeet uses **Ctrl+Alt+Shift+M**: point at **Mic on** or **Mic off** to see which. If neither is free, use the button. |
| Playback is silent in OpenKeet | Play a short speech clip. Under **Listen to**, select the same speakers or headset your call uses. If the device was unplugged, reconnect it or stop and choose a new device. |
| Listening starts but text is missing | Check the input meter and the selected source. Wait for the speech model download to finish. If you selected a model manually, check that the [Whisper file or Parakeet folder](getting-started.md#3-practice-with-audio) matches your selected engine. |
| No answer appears | Try **Get answer** or **Ask a question**. Under **Settings**, open **Answers** and check which provider is active. |
| Ollama model list is empty | Start Ollama, download a local model, and reload the list. Cloud models are filtered out. |
| Claude key is missing or rejected | Save a current Console API key from an enabled workspace. Check workspace billing and model access. Keep the key out of bug reports. |
| ChatGPT sign-in fails or usage is limited | Finish browser consent, then check that the account is eligible and has usage available. If needed, try another answer route. |
| High memory use or slow answers | Try a smaller Ollama model or the standard Whisper model. Close other heavy apps and retry a short question. |

If the problem persists, see [Support](../SUPPORT.md) for what to include and where to report it.
