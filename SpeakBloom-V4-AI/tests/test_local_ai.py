import importlib.util
import io
import json
import sys
import tempfile
import threading
import types
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.request import Request, build_opener, ProxyHandler
from urllib.error import HTTPError
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import start
import setup_ai

class LocalTests(unittest.TestCase):
    def setUp(self):
        self.config=start.CONFIG.copy()
    def tearDown(self):
        start.CONFIG.clear();start.CONFIG.update(self.config);start.MODEL=None
    def test_model_status_requires_actual_local_model(self):
        start.CONFIG["ollama_model"]="llama3.2:3b"
        fake=types.SimpleNamespace(open=lambda *a,**k:io.BytesIO(b'{"models":[]}'))
        with patch.object(start,"LOCAL_HTTP",fake):
            self.assertFalse(start.local_model_status()["available"])
        fake=types.SimpleNamespace(open=lambda *a,**k:io.BytesIO(b'{"models":[{"name":"llama3.2:3b"}]}'))
        with patch.object(start,"LOCAL_HTTP",fake):
            self.assertTrue(start.local_model_status()["available"])
    def test_local_model_contract(self):
        start.CONFIG["ollama_model"]="llama3.2:3b"
        calls=[]
        class FakeHTTP:
            def open(self, req, timeout=None):
                if isinstance(req,str):
                    self_url=req
                    assert self_url=="http://127.0.0.1:11434/api/tags"
                    return io.BytesIO(b'{"models":[{"name":"llama3.2:3b"}]}')
                calls.append(json.loads(req.data))
                assert req.full_url=="http://127.0.0.1:11434/api/chat"
                return io.BytesIO(b'{"message":{"content":"Use a concrete example."}}')
        with patch.object(start,"LOCAL_HTTP",FakeHTTP()):
            answer=start.local_model("Review a sample transcript.")
        self.assertEqual(answer,"Use a concrete example.")
        self.assertEqual(calls[0]["model"],"llama3.2:3b")
        self.assertFalse(calls[0]["stream"])
    def test_speech_contract_and_temp_cleanup(self):
        paths=[]
        class WhisperModel:
            def __init__(self,*a,**kw):
                self.kw=kw
                assert kw["local_files_only"]
            def transcribe(self,path,**kw):
                paths.append(path)
                assert Path(path).read_bytes()==b"simulated recording"
                return iter([types.SimpleNamespace(text=" Test phrase. ")]),None
        fake=types.SimpleNamespace(WhisperModel=WhisperModel)
        start.CONFIG.update(whisper=True,whisper_offline=True)
        with tempfile.TemporaryDirectory() as d,patch.object(start,"CACHE",Path(d)),patch.object(start,"whisper_available",return_value=True),patch.dict(sys.modules,{"faster_whisper":fake}):
            self.assertEqual(start.transcribe(b"simulated recording","audio/webm","en"),"Test phrase.")
        self.assertFalse(Path(paths[0]).exists())
    def test_private_http_endpoints(self):
        server=start.ThreadingHTTPServer(("127.0.0.1",0),start.Handler)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f"http://localhost:{server.server_port}"
        opener=build_opener(ProxyHandler({}))
        try:
            with patch.object(start,"whisper_available",return_value=True),patch.object(start,"local_model_status",return_value={"available":True,"model":"llama3.2:3b"}),patch.object(start,"transcribe",return_value="Hello from local speech"),patch.object(start,"local_model",return_value="Add a specific example."):
                with opener.open(url+"/api/local-ai/status") as res: self.assertTrue(json.load(res)["speech"]["available"])
                req=Request(url+"/api/transcribe?language=en",data=b"recording",headers={"Origin":url,"Content-Type":"audio/webm"},method="POST")
                with opener.open(req) as res:self.assertEqual(json.load(res)["text"],"Hello from local speech")
                req=Request(url+"/api/ai",data=json.dumps({"prompt":"Review this"}).encode(),headers={"Origin":url,"Content-Type":"application/json"},method="POST")
                with opener.open(req) as res:self.assertEqual(json.load(res)["text"],"Add a specific example.")
                req=Request(url+"/api/ai",data=b'{}',headers={"Origin":"https://foreign.invalid","Content-Type":"application/json"},method="POST")
                with self.assertRaises(HTTPError) as cm:opener.open(req)
                self.assertEqual(cm.exception.code,403)
        finally:
            server.shutdown();server.server_close();thread.join(2)
    def test_setup_wizard_completion_marker(self):
        with tempfile.TemporaryDirectory() as d,patch.object(setup_ai,"STATE",Path(d)/"ready.json"),patch.object(setup_ai,"ensure_venv",return_value=Path("python")),patch.object(setup_ai,"prepare_whisper") as speech,patch.object(setup_ai,"ensure_ollama",return_value=("llama3.2:3b",None)),patch.object(sys,"argv",["setup_ai.py","--yes","--setup-only"]):
            self.assertEqual(setup_ai.main(),0)
            speech.assert_called_once()
            self.assertEqual(json.loads(setup_ai.STATE.read_text()),{"speech":"base","text":"llama3.2:3b"})
    def test_setup_local_models_only(self):
        self.assertTrue(setup_ai.installed("llama3.2:3b",[{"name":"llama3.2:3b"}]))
        self.assertFalse(setup_ai.installed("llama3.2:3b",[{"name":"llama3.2:3b","remote_host":"cloud"}]))
        self.assertFalse(setup_ai.installed("llama3.2:3b",[{"name":"other"}]))

if __name__=="__main__":unittest.main()
