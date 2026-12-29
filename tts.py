"""Optional Korean TTS on the user's PC. Run beside npm run dev."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import tempfile
from supertonic import TTS

def make_engine():
    tts = TTS(auto_download=True, intra_op_num_threads=2, inter_op_num_threads=1)
    return tts, tts.get_voice_style(voice_name="F1")

def render(tts, style, text):
    waveform, _ = tts.synthesize(text=text, voice_style=style, lang="ko", total_steps=5)
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / "answer.wav"
        tts.save_audio(waveform, str(path))
        return path.read_bytes()

class SpeechHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        if (self.path != "/speak" or self.headers.get("Host") != "127.0.0.1:8092"
            or self.headers.get("Origin") or self.headers.get("X-Sori") != "local"):
            return self.send_error(403)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 1 <= size <= 5000:
                return self.send_error(413)
            text = self.rfile.read(size).decode().strip()
            if not text:
                return self.send_error(400)
            audio = render(tts, style, text[:800])
        except Exception:
            return self.send_error(500)
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(audio)))
        self.end_headers()
        self.wfile.write(audio)

if __name__ == "__main__":
    tts, style = make_engine()
    print("Korean TTS ready on 127.0.0.1:8092", flush=True)
    HTTPServer(("127.0.0.1",8092), SpeechHandler).serve_forever()
