# SpeakBloom V4 — Private AI Edition

SpeakBloom records a practice answer, transcribes it, plays it back, generates measured communication observations, and uses a local language model for additional feedback. Local profiles, roadmap milestones, interview practice, script editing, and progress history remain available.

## First-time setup (Windows)

1. Extract the entire ZIP into a normal folder. Do not run the project from inside the ZIP.
2. Install Python 3.11 or 3.12 if Python is not already installed.
3. Double-click **RUN_PRIVATE_AI.bat**.
4. Type **y** to approve the initial dependency and model downloads.
5. If Ollama isn't installed, the wizard offers to open its official download page. Install Ollama, return to the terminal window, and press Enter. If the new command is not detected, open a new terminal and run the launcher again.
6. The wizard checks the local service, pulls the default text model, preloads Whisper, and opens the application at **http://localhost:8000**.

The setup uses an isolated Python environment (.venv) and prepares multilingual Whisper base and Llama 3.2 3B. The first setup requires internet access and several GB of free space. It does not require an API key or an Ollama cloud account. Once the required packages and models are downloaded, local inference can work without an internet connection. Setup checks the actual local model service; it does not pretend a missing model is ready.

For later use, double-click RUN_PRIVATE_AI.bat again. The wizard reuses the installed packages and model cache, checks the local service, and starts the app. Keep the terminal open. Press Ctrl+C to stop the server.

Alternative VS Code command (from the folder containing setup_ai.py):

    python setup_ai.py

On macOS/Linux, install Ollama separately if needed and use:

    python3 setup_ai.py

For a lighter local model on a slower computer:

    python setup_ai.py --text-model llama3.2:1b --whisper-model tiny

For a larger Whisper model:

    python setup_ai.py --whisper-model small

If the port is occupied:

    python setup_ai.py --port 8001

## Using the complete local AI pipeline

1. Sign in to your local SpeakBloom profile or select Continue as guest.
2. Open Speaking Studio or Interview Lab.
3. Confirm the local-engine panel shows speech transcription and the language model as ready.
4. Select your speaking language. Camera is optional; microphone is needed for recorded speech.
5. Leave **Optional browser speech-to-text** unchecked. This ensures the browser's own remote speech-recognition service is not used.
6. Click Start recording and approve device permissions.
7. Speak your answer, then click Stop & evaluate.
8. Whisper transcribes the saved recording on your own computer, and the report renders automatically.
9. The local language model generates additional personalized text feedback automatically when ready and enabled.
10. Replay your recording and correct recognition errors if needed. Click Update report to reevaluate the corrected transcript.

You can explicitly use browser speech-to-text if local AI is not available. The app also supports typed answers.

The user can disable automatic local model feedback in Preferences, use the existing Get AI feedback button manually, and use a local model in the practice coach or Script Workshop. AI follow-ups can be added to the mock interview by clicking Generate with AI, then Use as next question.

## What the report actually measures

- Transcript word count, potential filler words and repetitive words.
- Average transcript words per recorded minute.
- Estimated internal low-volume gaps in the recorded audio.
- Language cues for supporting examples, actions, results, reasons and closing signals.
- Transcript-specific suggestions, a cleaned version and relevant model-generated feedback.
- Comparison across two comparable saved practice sessions.

English-oriented rules can miss context, especially in other languages. Whisper and a language model can make mistakes. Camera playback is not used to score appearance, facial expressions, personality, confidence or emotions. Results are coaching observations, not medical diagnoses or hiring predictions.

## Troubleshooting

**Ollama not detected:** install it from https://ollama.com/download/windows and reopen your terminal. Launch Ollama from the Start menu if the wizard cannot start the service.

**Download failed:** retry the same launcher once the internet connection is working. Already-downloaded packages and models can be reused.

**Insufficient memory or disk space:** use the lighter models shown above. Actual speed depends on hardware. Whisper runs on CPU using int8 (no CUDA setup needed), while Ollama uses supported acceleration when available.

**No camera/mic:** open the real localhost browser tab, allow devices in site permissions, close any other application using them and review Windows privacy settings. Uncheck Include camera for audio-only recording.

**Transcription incomplete:** select the language that matches your speech, listen back, correct the transcript and update the report.

**No model feedback:** open Preferences to check actual local engine status, restart Ollama or run the Private AI launcher again.

## Standard mode without local AI

Double-click RUN_SPEAKBLOOM.bat or run:

    python start.py

The standard mode has no extra Python dependency. Recording, manual/browser transcription and guided reports remain usable. To use local AI after setup, launch with RUN_PRIVATE_AI.bat.

## Privacy and technical scope

The Python server listens only on loopback (127.0.0.1). Media is processed by Whisper on the same computer via the localhost endpoint, held temporarily on disk for inference and removed after processing. The language-model endpoint communicates with Ollama at localhost:11434 and does not require a cloud API key. The optional browser speech service is separate and may process speech remotely. No full media files or transcripts are stored in practice history; downloads are explicit. A language model's output remains fallible. A local profile password is not server-backed production authentication.

## Source tree

- setup_ai.py: dependency/model setup and local service launcher.
- start.py: local HTTP server, model status, speech transcription, and local text feedback endpoints.
- requirements-ai.txt: optional speech AI dependency.
- RUN_PRIVATE_AI.bat: Windows setup & run launcher.
- RUN_WITH_LOCAL_AI.bat: alias for Private AI launcher.
- RUN_SPEAKBLOOM.bat: standard-mode launcher.
- dist/local-ai.js: readiness and local inference client.
- dist/recorder.js: microphone/camera capture, playback and transcription pipeline.
- dist/review.js: deterministic report analysis.
- dist/app.js: app, automatic AI report and interview flow.
- tests/: automated code-level checks for profiles, recording simulation, local speech and model integration, and origin restrictions.

## Development checks

    node tests/smoke-test.cjs
    node tests/local-record-flow.cjs
    python tests/test_local_ai.py

The tests substitute controlled recordings and model responses. Actual model installation and real microphone/camera testing require your computer; no model binaries are bundled.

Upstream references:
- Faster Whisper: https://github.com/SYSTRAN/faster-whisper
- Ollama Windows: https://ollama.com/download/windows
- Llama 3.2 model: https://ollama.com/library/llama3.2
