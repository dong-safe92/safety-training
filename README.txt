안전훈련 스테이션 v1 — 웹사이트 소스
=====================================
이미 실행한 setup.sql에 맞춰 작성한 웹앱입니다.
별도의 웹사이트 제작 AI, Node/npm 설치, 빌드 작업은 필요 없습니다.

[파일 설명]
index.html      직원용 입장 및 도상훈련 화면
admin.html      강사용 로그인 및 관리 화면
config.js       Supabase URL / 공개 publishable key / 서비스명
app.js          공통 데이터 통신 및 표시 함수
participant.js  직원 입장, 실시간 상황 수신, 답변 제출, 결과 확인
admin.js        강사 권한 확인, 훈련방, 편집, 조편성, QR, 집계, 진행 제어
scenarios.js    수정 가능한 예시 훈련문제 5개
style.css       화면 디자인 및 모바일 반응형 스타일
depot.webp      가상 차량기지 참고 이미지(AI 생성)
README.txt      설명서

setup.sql은 이전에 Supabase에서 이미 실행했으므로 다시 실행하지 않습니다.
강사 계정은 Supabase Authentication > Users에서 만든 이메일/비밀번호입니다.
훗날 다른 프로젝트로 이전할 때는 새 프로젝트에 setup.sql 실행, 관리자 UUID 등록,
Anonymous sign-ins 활성화, config.js의 URL과 publishable key 변경이 필요합니다.

[GitHub에 올리기]
1. github.com에 로그인하고 New repository에서 safety-training 저장소를 만듭니다.
2. 소스의 저장소는 Private을 권장합니다. (웹사이트 방문 권한과는 별개입니다.)
3. 저장소에서 Add file > Upload files를 선택합니다.
4. 압축을 푼 뒤, 이 파일들이 들어있는 폴더 안의 파일 전체를 업로드합니다.
   index.html과 admin.html이 저장소의 최상위에 있어야 합니다.
   ※ ZIP 파일 자체를 업로드하는 게 아닙니다.
5. Commit changes로 저장합니다.

[Cloudflare Pages 배포]
1. Cloudflare 계정의 Workers & Pages에서 Pages > Import an existing Git repository.
2. 본인 GitHub에 연결하고 safety-training 저장소를 선택합니다.
3. Production branch: main
   Framework preset: None
   Build command: exit 0
   Build output directory: . (파일을 최상위에 올린 경우)
4. 배포 후 생성되는 pages.dev 주소를 확인합니다.
5. 주소 끝에 /admin.html을 붙여 강사용 화면을 열고, 일반 주소로 직원 화면을 엽니다.

공식 연결 가이드:
https://developers.cloudflare.com/pages/get-started/git-integration/
https://developers.cloudflare.com/pages/framework-guides/deploy-anything/

[최초 실시간 테스트]
1. 강사용 화면에서 강사 계정으로 로그인하고 훈련방 개설.
2. "예시 5문항 등록" 버튼을 눌러 질문 등록.
3. 참가 화면을 다른 브라우저 또는 휴대폰에서 열고 코드/별칭으로 입장.
4. 강사용 화면에서 참가자 확인 → 조 편성 → 첫 문제 시작.
5. 직원용 화면에서 답안 선택 → 제출, 강사용 화면에서 응답 집계 확인.
6. 조별 합의 시작 → 대표자 제출 → 해설 공개 → 다음 문제.
7. 훈련 종료 후 결과 확인.
8. 필요 시 GitHub에서 파일을 직접 수정하고 Commit changes. Pages가 자동 배포.

[주의 및 확인사항]
- 실제 직원 교육 운영용 완성품이 아닌 소규모 시험용 구현입니다.
- 강사용 로그인 비밀번호, DB 비밀번호, secret key, service_role key는 절대 소스에 넣지 않습니다.
  config.js에 있는 publishable key는 브라우저 공개용이며 권한 제한은 DB의 RLS/RPC에 의존합니다.
- 익명 참가 인증은 사용자 데이터 증가와 남용 가능성이 있습니다. 공개 운영 전 CAPTCHA/요청 제한,
  접근권한 및 보안 검토, 사내 정보보안 절차, 교육 내용 검토를 완료해야 합니다.
  현재 CAPTCHA는 연동하지 않았습니다. 데모 동안은 참가 링크 공유 범위를 제한하세요.
- 익명 세션은 브라우저가 데이터를 삭제하면 기존 참가자로 돌아올 수 없습니다.
  재입장은 같은 브라우저의 저장된 인증을 이용합니다.
- 강사용과 직원용 화면의 브라우저 인증 저장 위치를 분리했습니다.
- Supabase의 PostgreSQL 변경 알림을 구독하며, 연결이 끊긴 경우 6.5초마다 동기화를 확인합니다.
  실시간 다수 접속, SQL 권한, CDN 네트워크 및 장비별 실제 동작 검증은 배포 후 진행합니다.
- 조별 판단 시간은 SQL에서 60초로 설정되어 있습니다. 개인 판단 시간은 문제 편집 화면에서 변경합니다.
- 실제 가상 훈련 상황과 해설은 사업장의 비상조치계획에 맞게 안전관리자가 검토·수정하십시오.
  본 도구는 실제 구조 실습, 비상조치계획 및 법정 교육 요구사항을 대체하지 않습니다.
- 이미지와 예시들은 실제 사업장 사고를 표현하지 않습니다.
- CDN에서 Supabase JS와 QRCode.js를 로드합니다. 사내망에서 해당 도메인이 차단되면
  연결 오류 또는 QR 코드 미표시가 발생할 수 있습니다. QR 오류 시 참가 링크를 직접 공유합니다.
- 예시 5문항 참고: 고용노동부 밀폐공간 질식사고 예방 안전수칙 안내.
  https://www.moel.go.kr/local/seoulseobu/news/notice/noticeView.do?bbs_seq=20260401455
- 출처 도우미 문서: https://supabase.com/docs/reference/javascript/installing
