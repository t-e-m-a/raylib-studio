# cpp-studio

[웹 IDE 열기](https://t-e-m-a.github.io/raylib-studio/)

백준 번호를 입력하고 Enter를 누르면 기존 작업을 열거나 번호.cpp를 만들어. 1000번 예제로 시작해. 문제 탭에서 제목과 태그를 수정할 수 있어. 조회 시 문제 번호를 solved.ac와 필요하면 GitHub의 Hiyabye/solvedac 공개 기록에 보내. 조회 실패 시 직접 입력해. 원문은 상단 화살표로 열어.

- Ctrl 또는 ⌘ + Enter로 전체 실행해. 중지하려면 같은 단축키를 한 번 더 눌러. 현재 실행은 선택한 입력만 사용해. 출력 비교 체크로 빈 출력도 검사할 수 있어.
- 파일 탭 옆 +로 helper.h, include/math.hpp, calc.cpp 등을 만들어. 모든 cpp를 함께 컴파일하니 main은 하나만 둬.
- 풀이 기록에서 제출 결과를 직접 추가해. AC 기록을 추가하면 해결로 표시돼. 백준 제출과 채점은 백준에서 별도로 진행해.
- 왼쪽 메뉴에서 ZIP을 내보내고 다른 기기에서 가져와. studio.json이 복원 기준이야. 같은 번호와 설정은 확인 후 교체해. 브라우저 데이터 삭제 전에 백업하고 같은 사이트를 여러 탭에서 동시에 편집하지 마.
- 설정에서 화면과 코드의 글꼴, 편집기, 출력 비교 방식, 제한 시간을 바꿔. 터치 기기는 기본 편집기로 시작해. CRoundBold는 가변폭이라 열 정렬에는 고정폭을 권장해.

## 실행 환경

첫 컴파일 때 약 104 MB를 내려받아. YoWASP Clang C++17/20, wasm32 WASI, libc++, 예외 비활성화, 스택 8 MiB, 출력 합계 1 MiB. bits/stdc++.h는 주요 헤더를 모은 호환 파일이야. GCC 확장, 스레드, 일부 시스템 기능, 자료형 크기와 성능이 백준과 달라. 느린 기기나 메모리가 부족한 기기에서는 컴파일이 실패할 수 있어.

## 빌드

Node.js 24에서 아래 명령으로 정적 파일을 만들어.

~~~sh
npm ci
node build.mjs
python -m http.server 8080 -d dist
~~~

GitHub Pages의 배포 소스는 GitHub Actions로 설정해. main에 푸시하면 dist를 배포해. 프로젝트에 포함된 CRoundBold_tema_Num 웹폰트는 사이트에서 공개돼. 라이선스는 NOTICE.md와 빌드 결과의 licenses 폴더를 확인해.
