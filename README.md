# Raylib Studio — static, browser-compiled C++ / raylib IDE

이 저장소는 실제 Clang + LLD + WASI + raylib-wasi를 브라우저에서 사용하는 [breeze833/wasm-c-ide](https://github.com/breeze833/wasm-c-ide)를 GitHub Actions에서 가져와 **Monaco 기반 Raylib Studio 테마**로 빌드·배포하는 설정이야. JavaScript로 C++ 코드를 흉내 내지 않아. 실행 후 컴파일은 브라우저의 Web Worker에서 수행돼. Docker, 켜진 PC, 별도 컴파일 서버가 필요 없어.

## 배포하기

1. GitHub에서 빈 저장소(`raylib-studio`)를 만들고 이 ZIP의 **내용물**을 저장소 루트에 올려. `.github/workflows/pages.yml` 파일도 반드시 포함해.
2. 저장소의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 선택해.
3. **Actions → Build and publish Raylib Studio (browser only) → Run workflow**를 눌러. 또는 `main` 브랜치로 push해.
4. Actions가 성공하면 `https://<사용자명>.github.io/<저장소명>/`에서 접속해. Actions의 `raylib-studio-web` artifact에서도 정적 사이트 ZIP을 받을 수 있어.

## C++ + raylib 실행

- 이 사이트의 **C++ 모드**를 선택한 다음 프로젝트 설정에서 **Enable Raylib**을 켜.
- 파일 트리에서 `.cpp` 및 `.h`를 만들거나 **Import ZIP**으로 `examples/Starter`를 압축한 ZIP을 가져와. 메인 파일은 `main.cpp`.
- `-lraylib`을 링크하도록 설정하고 빌드/실행해. 예시 명령은 `clang++ -std=c++17 -I. main.cpp -lraylib -o a.out && ./a.out`이야. IDE의 기본 셸에서는 `g++` 별칭이 제공될 수 있으므로 프로젝트 설정의 빌드 명령으로 조정할 수 있어.
- 그래픽 창은 IDE의 **Canvas / Graphics** 버튼으로 열어. 클릭해서 키보드 포커스를 준 뒤 WASD와 마우스를 시험해.

## 파일과 리소스

- 파일 탐색기에서 `src/`, `include/`, `assets/fonts/`, `assets/images/`를 직접 관리하고 ZIP 가져오기/내보내기를 이용할 수 있어.
- 저장소 `examples/Starter/`는 .h 파일을 포함하는 최소 C++ 예제야.
- 폰트는 직접 업로드해야 해. 이 프로젝트에는 사용자 폰트를 포함하지 않았어.
- WASI 런타임의 파일 경로는 `/workspace/assets/fonts/...` 또는 현재 작업 디렉터리 기준 `assets/fonts/...`로 다뤄. Emscripten의 `/assets/...`와는 달라.
- 기본 raylib 글꼴은 한글을 자동으로 모두 지원하지 않아. 한글은 해당 글리프가 있는 TTF와 Unicode 코드포인트 목록을 준비해야 해.

## 중요한 호환성/제약

- 실제 raylib 5.5 기반 `raylib-wasi` 구현이므로 raylib API 일부는 데스크톱/Emscripten 타깃과 차이가 있어.
- C++17 / WebAssembly, WASI Preview 1을 사용하고 Windows 전용 API, pthread, native DLL은 사용할 수 없어.
- 첫 접속 시 큰 컴파일러·라이브러리 파일을 다운로드하므로 모바일 데이터/저장소에 부담이 갈 수 있어. iPad Safari 환경은 별도 실기기 검증하지 않았어.
- HTTPS, Service Worker 및 cross-origin isolation이 중요해. 첫 접속 후 페이지가 자동으로 재로딩될 수 있어.
- 이 ZIP은 배포 소스와 빌드 자동화 설정이야. 빌드에 필요한 대형 WASM 컴파일러 바이너리는 **GitHub Actions가 업스트림에서 다운로드**해.
- 외부 오픈소스의 런타임 구현/기능 및 배포는 업스트림 코드와 라이선스에 따르며, 사용자 편집기를 동일한 DOM/레이아웃으로 완전히 복제한 것은 아니고 Monaco 및 다크 스타일을 유지하는 방향이야.

## 출처

- https://github.com/breeze833/wasm-c-ide
- https://github.com/breeze833/raylib-wasi
- https://github.com/raysan5/raylib

## 편집기 설정

Project Settings에서 Editor font (Default monospace / CRoundBold · TEMA)와 Tab width (1~8칸)를 선택하고 Save를 누르면 적용돼. 기본 너비는 4칸이며 Tab 키는 실제 탭 문자를 입력해. 기존 코드의 공백은 자동 변환하지 않아. 설정은 브라우저별로 보관돼. TEMA가 제공한 CRoundBold 웹폰트는 편집기 표시용으로 공개 배포해.

## 모바일 메모리 절약

Android, iOS 및 저메모리 기기에서는 컴파일러를 필요할 때 시작하고 실행 전에 유휴 컴파일러 워커를 종료해. 그래픽 워커는 모바일 환경에서 20 FPS로 화면을 표시하도록 조절하고, GPU에서 이미지 비트맵을 만들기 전에 프레임 전송량을 제한해. 데스크톱 표시 목표는 60 FPS야. 모든 기기에서 시스템 라이브러리의 동일한 읽기 전용 파일 데이터를 공유해. 브라우저 자체 종료를 완전히 방지할 수는 없어.


### Tablet compatibility mode
Android/iOS and low-memory devices use a 20 FPS shared CPU framebuffer rather than allocating/transferring GPU ImageBitmaps. WebGL still renders the program; readback bounds the GPU command queue. Frame delivery waits for the UI to release the mailbox. A first-visit isolation reload is permitted only before the IDE starts, never on delayed service-worker updates. Large WASM and sysroot downloads bypass the Service Worker response clone to avoid transient memory pressure. Desktop graphics remain on the normal path.

### Isolated tablet runner
Mobile and low-memory devices launch raylib executables in the same tab's separate `runner.html` document after saving the workspace. No Monaco editor, compiler, shell worker or system library archive is loaded by that document. Executable and project resources are read from IndexedDB and transferred to the runtime worker; generated build object files are omitted. The runner preserves mouse/touch/key input and uses CPU framebuffer delivery. The previous run does not restart automatically after a browser crash. For manual testing on desktop or Android desktop-site mode, add `?lite=1` to the IDE URL.

### FPS setting
The graphics window (desktop) and standalone runner (tablet) have a live FPS selector from 10 to 120 FPS. The selection persists separately for mobile (20 FPS default) and desktop (60 FPS default). This is a maximum, not a guarantee; the program's own SetTargetFPS and hardware performance still matter. On tablets, higher frame rates may worsen stability.
