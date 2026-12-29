# Sori · AI 음성 대화

두 가지 방식으로 한국어 음성 대화를 시험하는 Cloudflare Workers 웹 앱입니다. 화면은 public/index.html 한 파일에 들어 있고 서버 로직은 worker.js에 있습니다.

## 사용 방법

- **실시간 음성**에서 대화 시작을 누르고 마이크를 허용하세요. AI 연결 시 WebRTC로 목소리를 주고받습니다. 말을 마치면 자동으로 답하며, 대화 종료를 누르면 마이크와 연결이 닫힙니다. 새로 연결할 때마다 새 음성 세션이 열립니다. 이전 세션의 기록은 화면에만 남습니다.
- **STT + TTS**에서 음성 입력을 누르고 최대 60초 동안 녹음하세요. 입력 완료를 누르면 인식 결과가 입력창에 나옵니다. 잘못 인식된 단어를 고친 뒤 화살표를 누르면 AI 답변을 기기의 음성 합성 기능으로 읽습니다. 설정에서 속도를 바꿀 수 있습니다.
- 채팅창에서 글로 질문할 수도 있습니다. 실시간 통화 중에는 음성 세션으로, 그 외에는 텍스트 모델로 보냅니다. 텍스트 모델에는 이 탭의 최근 메시지를 최대 12개까지 전송합니다.
- 오른쪽 상단의 내려받기 아이콘을 누르면 대화를 TXT로 저장합니다. 삭제 버튼으로 기록과 초안을 지울 수 있습니다. 새로고침하거나 체험 모드와 AI 모드를 전환하면 기록이 초기화됩니다.

## 배포된 Worker에서 실제 AI 켜기

임시 배포를 본인 계정에 연결한 후 진행하세요. 임시 연결 링크가 만료되면 아래의 새 배포 절차를 이용하세요.

1. https://dash.cloudflare.com/ 에서 Workers & Pages → sori-voice → Settings → Variables and Secrets로 이동합니다.
2. Add에서 유형을 Secret으로 고르고 아래 두 값을 등록한 뒤 Deploy를 누릅니다.
   - OPENAI_API_KEY에는 https://platform.openai.com/api-keys 에서 발급한 프로젝트 API 키를 입력합니다.
   - APP_PASSWORD에는 사용자가 직접 만든 12자 이상의 긴 임의 접속 암호를 입력합니다. 예시 문자열을 그대로 쓰지 마세요.
3. 페이지를 새로고침하고 상단의 AI 연결하기를 누릅니다. APP_PASSWORD로 지정한 암호를 입력합니다. 브라우저에는 OpenAI 키를 입력하지 않습니다.
4. 상단에 AI 연결됨이 보이면 접속 암호 검사가 완료된 것입니다. 첫 질문을 보내 모델 권한과 결제 상태까지 확인하세요. API 사용량에 따라 비용이 발생할 수 있습니다.

## 새로 배포하기

Node.js 22 이상과 npm을 준비합니다. 압축을 풀고 package.json이 있는 sori 폴더에서 터미널을 열어 실행하세요. 같은 이름의 Worker가 이미 있고 별도의 사이트를 만들려면 배포 전에 wrangler.jsonc의 name을 바꿔 주세요.

```sh
npm ci
npm test
npm run check
npx wrangler login
npm run deploy
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put APP_PASSWORD
```

각 secret put 명령의 입력 안내가 나오면 해당 값만 입력하세요. 배포 결과로 출력되는 workers.dev 주소를 엽니다. 임시 배포의 주소는 새로 배포할 때 달라질 수 있습니다.

## 로컬 개발 및 체험

```sh
npm ci
npm run dev
```

터미널에 표시된 localhost 주소로 접속하세요. 로컬에서 AI를 쓰려면 프로젝트 루트의 .dev.vars에 두 Secret을 각각 이름=값 형식으로 한 줄씩 저장하고 개발 서버를 다시 실행합니다. 해당 파일은 공유하지 마세요.

서버 설정이 없어도 예시 질문과 브라우저 음성 인식 및 읽기를 시험할 수 있습니다. 체험 모드의 두 탭은 브라우저 음성 인식과 미리 작성된 예문을 사용합니다. 실시간 음성 모델은 AI에 연결한 후에만 작동합니다. 파일을 직접 열 경우 마이크 권한이 제한될 수 있습니다.

## 운영 및 문제 해결

- 마이크가 작동하지 않으면 최신 Chrome에서 HTTPS 또는 localhost로 열고 사이트 마이크 권한을 허용하세요. 체험용 음성 인식은 브라우저, 언어, 네트워크에 따라 지원 여부가 달라집니다. 합성음이 없으면 소리 버튼과 운영체제의 한국어 음성 설치 상태를 확인하세요.
- 실제 AI 연결 시 음성 또는 텍스트가 OpenAI로 전송됩니다. 브라우저 음성 인식과 합성도 기기 설정에 따라 외부 서비스를 사용할 수 있습니다. 민감한 정보를 말하지 마세요. 이 앱은 자체 DB나 파일에 원본 음성이나 채팅을 저장하지 않습니다. 외부 서비스의 데이터 보관은 해당 서비스의 정책을 따릅니다.
- 소규모 실습용 공유 암호를 사용합니다. 여러 사람에게 공개하기 전에는 개별 인증과 요청 횟수 제한을 추가하고 API 프로젝트 사용량과 비용을 확인하세요. 접속 암호와 API 키를 소스에 넣지 마세요.
- 선택 사항으로 Worker의 일반 환경 변수 REALTIME_MODEL, CAPTION_MODEL, STT_MODEL, TEXT_MODEL을 사용해 모델을 변경할 수 있습니다. 기본값은 각각 gpt-realtime-2.1-mini, gpt-live-transcribe, gpt-transcribe, gpt-6-luna입니다. 각 API와 호환되는 모델을 지정하세요.
- npm test는 외부 API를 호출하지 않는 모의 테스트입니다. 실제 연결 확인 시 두 모드에서 한 문장씩 말하고 응답 청취, STT 수정, 마이크 종료를 확인하세요.

## 공식 문서

- https://developers.cloudflare.com/workers/configuration/secrets/
- https://developers.cloudflare.com/workers/static-assets/
- https://developers.openai.com/api/docs/guides/realtime-webrtc
- https://developers.openai.com/api/docs/guides/speech-to-text
