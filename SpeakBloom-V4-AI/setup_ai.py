"""First-run assistant for private local AI. It installs into a project venv,
prepares a multilingual Whisper model, checks Ollama, and launches SpeakBloom.
No cloud API keys or accounts are required."""
from pathlib import Path
import argparse
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import time
import venv
import webbrowser
from urllib.request import build_opener, ProxyHandler, Request

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv"
CACHE = ROOT / ".models" / "whisper"
STATE = ROOT / ".ai-setup.json"
LOCAL = build_opener(ProxyHandler({}))
OLLAMA_DOWNLOAD = "https://ollama.com/download/windows" if os.name == "nt" else "https://ollama.com/download"
MODEL_CHOICES = ("llama3.2:3b", "llama3.2:1b")

def say(message):
    print(message, flush=True)

def run(args, **kwargs):
    return subprocess.run([str(a) for a in args], cwd=ROOT, check=True, **kwargs)

def python_in_venv():
    return VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")

def ask_yes(message):
    try:
        return input(message + " [y/N]: ").strip().lower() in ("y", "yes")
    except (EOFError, KeyboardInterrupt):
        return False

def has_whisper(python):
    return subprocess.run([str(python), "-c", "import faster_whisper"], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0

def ensure_venv():
    python = python_in_venv()
    if not python.exists():
        say("Creating the isolated Python environment...")
        venv.EnvBuilder(with_pip=True).create(VENV)
    if not has_whisper(python):
        say("Installing faster-whisper and its dependencies into .venv...")
        run([python, "-m", "pip", "install", "--disable-pip-version-check", "-r", ROOT / "requirements-ai.txt"])
    return python

def whisper_ready(python, model):
    cmd = [
        str(python), "-c",
        "from faster_whisper import WhisperModel; import sys; "
        "WhisperModel(sys.argv[1], device='cpu', compute_type='int8', download_root=sys.argv[2], local_files_only=True)",
        model, str(CACHE)
    ]
    return subprocess.run(cmd, cwd=ROOT, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL).returncode == 0

def prepare_whisper(python, model):
    CACHE.mkdir(parents=True, exist_ok=True)
    if whisper_ready(python, model):
        say("Whisper model is ready in the local model cache.")
        return
    say("Downloading and checking multilingual Whisper " + model + ". This may take a few minutes.")
    run([python, "-c",
         "from faster_whisper import WhisperModel; import sys; "
         "WhisperModel(sys.argv[1], device='cpu', compute_type='int8', download_root=sys.argv[2]); "
         "print('Whisper model loaded successfully.')", model, CACHE])
    if not whisper_ready(python, model):
        raise RuntimeError("The Whisper model could not be loaded offline after download.")

def find_ollama():
    exe = shutil.which("ollama")
    if exe:
        return Path(exe)
    if os.name == "nt":
        for base in [os.environ.get("LOCALAPPDATA", ""), os.environ.get("ProgramFiles", "")]:
            if base:
                for suffix in ["Programs/Ollama/ollama.exe", "Ollama/ollama.exe"]:
                    candidate = Path(base) / suffix
                    if candidate.is_file():
                        return candidate
    if os.name != "nt":
        for p in [Path("/usr/local/bin/ollama"), Path("/opt/homebrew/bin/ollama"), Path("/Applications/Ollama.app/Contents/Resources/ollama")]:
            if p.is_file():
                return p
    return None

def tags(timeout=3):
    try:
        with LOCAL.open("http://127.0.0.1:11434/api/tags", timeout=timeout) as response:
            return json.load(response).get("models", [])
    except (OSError, ValueError):
        return None

def installed(model, models):
    return isinstance(models, list) and any(
        model in (m.get("name"), m.get("model")) and not m.get("remote_host")
        for m in models if isinstance(m, dict)
    )

def request_install():
    exe = find_ollama()
    if exe:
        return exe
    say("Ollama is not installed. Install the free application from its official website.")
    if not ask_yes("Open the Ollama download page now?"):
        return None
    webbrowser.open(OLLAMA_DOWNLOAD)
    say("Complete the official installer, then return to this window.")
    try:
        input("Press Enter after installation (or Ctrl+C to leave setup): ")
    except (EOFError, KeyboardInterrupt):
        return None
    exe = find_ollama()
    if not exe:
        say("Ollama is still not detected. Open a new terminal after installing, then run setup again.")
    return exe

def ensure_ollama(model):
    current = tags()
    exe = find_ollama()
    process = None
    if current is None and not exe:
        exe = request_install()
        if not exe:
            return None, None
    if current is None:
        say("Starting the local Ollama service...")
        env = os.environ.copy()
        env["OLLAMA_HOST"] = "127.0.0.1:11434"
        env["OLLAMA_NO_CLOUD"] = "1"
        log = (ROOT / "ollama-local.log").open("a", encoding="utf-8")
        try:
            process = subprocess.Popen([str(exe), "serve"], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT)
        finally:
            log.close()
        for _ in range(30):
            current = tags()
            if current is not None:
                break
            if process.poll() is not None:
                break
            time.sleep(1)
        if current is None:
            if process.poll() is None:
                process.terminate()
            raise RuntimeError("Ollama did not start. Open the Ollama application, check ollama-local.log, then retry.")
    if not installed(model, current):
        if not exe:
            if process and process.poll() is None:
                process.terminate()
            raise RuntimeError("The local service is running but the CLI was not found. Install Ollama to pull the model.")
        say("Downloading the local " + model + " model. This is a multi-GB download.")
        try:
            env = os.environ.copy()
            env["OLLAMA_HOST"] = "127.0.0.1:11434"
            run([exe, "pull", model], env=env)
        except Exception:
            if process and process.poll() is None:
                process.terminate()
            raise
    if not installed(model, tags()):
        if process and process.poll() is None:
            process.terminate()
        raise RuntimeError("Ollama did not list the requested local model after setup.")
    say("Local language model is installed and reachable.")
    return model, process

def main():
    parser = argparse.ArgumentParser(description="Set up and launch SpeakBloom Private AI.")
    parser.add_argument("--whisper-model", choices=["tiny", "base", "small"], default="base")
    parser.add_argument("--text-model", choices=MODEL_CHOICES, default=MODEL_CHOICES[0])
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--setup-only", action="store_true")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--yes", action="store_true", help="Confirm Python/model downloads in advance.")
    args = parser.parse_args()
    if sys.version_info < (3, 10):
        raise SystemExit("Use Python 3.10 or newer. Python 3.11 or 3.12 is recommended.")
    say("\nSpeakBloom private AI setup")
    say("Speech: Whisper " + args.whisper_model + " | Feedback: " + args.text_model)
    say("First setup needs an internet connection and several GB of free disk space. After downloading, speech and model inference run locally.")
    try:
        previous = json.loads(STATE.read_text())
    except (OSError, ValueError):
        previous = {}
    previously_ready = previous == {"speech": args.whisper_model, "text": args.text_model}
    if not previously_ready and not args.yes and not ask_yes("Continue with Python dependencies and model downloads?"):
        say("Setup cancelled. You can run the standard launcher without AI.")
        return 0
    proc = None
    try:
        python = ensure_venv()
        prepare_whisper(python, args.whisper_model)
        text_model, proc = ensure_ollama(args.text_model)
        if not text_model:
            say("Whisper setup is complete. Local language-model setup is still pending.")
            if not args.setup_only and ask_yes("Launch with local speech transcription only?"):
                run([python, ROOT / "start.py", "--whisper", "--whisper-model", args.whisper_model, "--whisper-offline", "--port", str(args.port)])
            return 1
        STATE.write_text(json.dumps({"speech": args.whisper_model, "text": args.text_model}, indent=2))
        say("Both local AI engines are ready.")
        if args.setup_only:
            return 0
        cmd = [python, ROOT / "start.py", "--whisper", "--whisper-model", args.whisper_model,
               "--whisper-offline", "--ollama-model", text_model, "--port", str(args.port)]
        if args.no_browser:
            cmd.append("--no-browser")
        run(cmd)
        return 0
    except KeyboardInterrupt:
        say("\nSetup or server stopped.")
        return 130
    except Exception as err:
        say("\nSetup could not complete: " + str(err))
        say("Resolve the reported issue and run the same launcher again. Completed downloads will be reused.")
        return 1
    finally:
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()

if __name__ == "__main__":
    raise SystemExit(main())
