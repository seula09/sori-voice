# Sori · 내 PC에서 실행하는 한국어 음성 대화

Windows와 Linux용 로컬 추론 웹 앱입니다. OpenAI API 키와 계정이 필요하지 않습니다. Cloudflare 배포판은 화면과 실행 파일을 제공합니다. 모델의 계산은 페이지를 연 기기에서 이루어집니다.

## 바로 실행하기

배포용 ZIP에는 빌드한 dist 폴더가 있어 Node.js 22 이상만 설치하면 실행할 수 있습니다. GitHub에서 받은 소스는 첫 실행 때 npm으로 필요한 모듈을 설치하고 빌드합니다.

1. [Node.js](https://nodejs.org/) 22 이상을 설치하고 ZIP을 풀어 주세요.
2. Windows는 Start-Windows.cmd를 실행합니다. Linux는 프로젝트 폴더에서 `bash Start-Linux.sh`를 실행합니다. 터미널은 사용하는 동안 열어 두세요.
3. 최신 Chrome이나 Edge로 http://127.0.0.1:8787 을 엽니다. HTML을 직접 더블클릭하면 마이크와 모델이 정상 동작하지 않습니다.
4. STT + TTS 탭에서 **모델 불러오기**를 누릅니다. 초기 다운로드가 끝나면 음성 입력 → 입력 완료 → 문장 확인 → 화살표로 질문을 보냅니다. 한 번에 최대 25초까지 녹음합니다. 키보드로도 입력할 수 있습니다.
5. 음성 모델 탭은 모델을 불러온 후 **대화 시작**을 누릅니다. 발화가 끝나면 음성 질문을 바로 분석합니다. 답변을 읽은 후 다시 듣고, 대화 종료를 누르면 마이크를 끕니다. 이 모드는 녹음한 음성을 모델에 직접 입력하며, 글로 생성된 답변을 별도 음성 합성기로 읽습니다. 전이중 음성 통화는 지원하지 않습니다.

| 방식 | 입력과 답변 | 다운로드 예상량 |
| --- | --- | --- |
| STT + TTS | Whisper Tiny 다국어판으로 한국어 인식 → Qwen3 0.6B로 답변 | 약 0.7 GB |
| 음성 모델 | Gemma 4 E2B가 녹음된 질문을 직접 이해해 답변 | 약 3.5 GB |

두 방식 모두 OS에 설치된 한국어 음성만 사용합니다. 해당 음성이 없으면 글로 답합니다. 브라우저가 외부 서비스를 호출하는 음성 인식이나 원격 음성은 사용하지 않습니다. 인식 결과는 잘못될 수 있고 소형 모델은 부정확한 답을 할 수 있습니다. 직접 음성 모드에서 사용자 발화는 별도로 전사하지 않으므로 대화 기록에는 녹음 길이만 나타납니다.

## NVIDIA 사용 확인

- **브라우저 방식**은 WebGPU 고성능 어댑터를 요청합니다. GPU 선택은 브라우저와 OS가 결정합니다. 상단 상태와 chrome://gpu를 확인하세요. Windows 그래픽 설정에서 브라우저의 고성능 GPU를 NVIDIA로 지정할 수 있습니다. WebGPU 또는 FP16을 지원하지 않으면 기본 탭은 CPU로 실행됩니다. Whisper는 항상 CPU에서 실행합니다. 음성 모델 탭에는 WebGPU FP16 또는 아래 CUDA 방식이 필요합니다.
- **CUDA 방식**은 NVIDIA용 [llama.cpp](https://github.com/ggml-org/llama.cpp/releases)와 호환 드라이버가 필요합니다. NVIDIA GPU가 있는 동일 PC에서 아래 명령을 실행합니다. 필요하면 Windows에서는 llama-server.exe 경로를 지정하세요.

```sh
llama-server -hf ggml-org/gemma-4-E2B-it-GGUF:Q4_0 -ngl 99 -c 4096 --host 127.0.0.1 --port 8091
```

시작 로그에서 CUDA 장치, GPU에 올라간 레이어 수, 음성용 mmproj가 로드됐는지 확인합니다. 자동으로 내려받지 못하면 [모델 저장소](https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF/tree/main)에서 gemma-4-E2B-it-Q4_0.gguf와 mmproj-gemma-4-E2B-it-Q8_0.gguf를 받아 아래와 같이 실행하세요.

```sh
llama-server -m gemma-4-E2B-it-Q4_0.gguf --mmproj mmproj-gemma-4-E2B-it-Q8_0.gguf -ngl 99 -c 4096 --host 127.0.0.1 --port 8091
```

다른 터미널에서 Windows는 `Start-Windows.cmd --cuda`, Linux는 `bash Start-Linux.sh --cuda`를 실행하고 로컬 주소를 엽니다. 두 탭 모두 답변은 이 서버의 Gemma가 생성합니다. STT + TTS는 브라우저의 Whisper를 앞에 사용합니다. `nvidia-smi`와 llama-server 로그에서 실제 사용량을 확인하세요. 이 옵션은 로컬 서버로 페이지를 열 때만 사용 가능합니다. GPU 메모리가 부족하면 GPU 레이어 수를 줄이거나 기본 탭의 CPU 옵션을 사용하세요.

## 한국어 읽기 음성이 없을 때

로컬 서버에서 Supertonic 3를 선택할 수 있습니다. Python 3.11 또는 3.12 가상 환경에서 아래 명령을 실행합니다. 첫 실행 시 모델 약 400 MB를 받습니다.

```sh
python -m pip install -r requirements-tts.txt
python tts.py
```

준비 완료 후 다른 터미널에서 `Start-Windows.cmd --tts` 또는 `bash Start-Linux.sh --tts`를 실행합니다. CUDA와 함께 쓸 때에는 두 옵션을 모두 붙이세요. 기존 8787 서버가 있다면 Ctrl+C로 종료하고 다시 실행합니다. 음성은 로컬에서 생성하며 임시 WAV는 재생용 데이터를 준비한 뒤 지웁니다.

## 네트워크와 파일

최초 설치, 브라우저 모델 다운로드, 캐시 삭제 후 재다운로드에는 인터넷이 필요합니다. 캐시 공간이 부족하거나 시크릿 창을 사용하면 모델을 다시 받을 수 있습니다. 화면에서 입력한 음성이나 텍스트를 클라우드 추론 서비스로 보내지 않습니다. 브라우저의 작업 탭을 닫으면 대화 내용이 사라집니다. 저장 버튼은 현재 기록을 TXT로 내려받습니다. 8787, 8091, 8092 포트는 외부에 개방하지 마세요.

## 소스에서 실행 및 배포

```sh
npm ci --ignore-scripts
npm test
npm run dev
```

Cloudflare 배포는 `npx wrangler login` 후 `npm run deploy`를 사용합니다. 배포 대상은 dist 정적 파일만입니다. API 키를 설정할 필요가 없습니다. 배포판은 웹 브라우저의 WebGPU 또는 CPU를 사용합니다.

모델 및 사용 조건은 [Whisper Tiny](https://huggingface.co/onnx-community/whisper-tiny), [Qwen3](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX), [Gemma 4](https://huggingface.co/onnx-community/gemma-4-E2B-it-ONNX), [Supertonic](https://pypi.org/project/supertonic/)에서 확인하세요. 모델 가중치는 ZIP과 Git 저장소에 포함하지 않습니다.
