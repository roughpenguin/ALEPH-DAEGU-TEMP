# 대구 기온 기록실

한국 시간으로 하루에 한 건씩 대구 도심의 지상 2m 기온을 저장합니다. [공개 화면](https://roughpenguin.github.io/ALEPH-DAEGU-TEMP/)에서 현재 기온, 공개 기록, 장애 재현을 선택할 수 있습니다.

## 데이터와 기록

[Open-Meteo](https://open-meteo.com/en/docs)의 current.temperature_2m과 current_units.temperature_2m을 사용합니다. 좌표는 대구 대표 지점 35.87, 128.60으로 고정합니다. 기상 모델의 현재값이며, 출처 시각은 current.time이 가리키는 시각입니다. 데이터는 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)으로 제공됩니다.

- 조회가 끝난 시각을 Asia/Seoul로 바꿔 저장일을 정합니다. 신호 ID와 저장일을 합친 ID로 IndexedDB 읽기·쓰기 트랜잭션 안에서 갱신합니다.
- 현재 기온은 방문한 브라우저에서 갱신됩니다. 공개 기록은 실제 조회 당시의 응답을 archive.js에 보존해 새 브라우저에서도 같은 자료를 열 수 있습니다. 공개 기록과 ALEPH의 서버 발급 과정영수증은 각각 확인해야 합니다.
- 두 기록의 단위와 신호가 같으면 뒤 날짜 값에서 앞 날짜 값을 뺍니다. 연속 날짜는 어제 대비, 간격이 더 길면 직전 기록 대비로 표시합니다. 한 건이면 비교를 보류합니다.
- 외부 요청은 8.5초 후 중단합니다. 장애가 발생하면 기존 정상 행은 보존하고 오류 코드와 재시도 방법을 표시합니다.

## 고정 자산과 재현

ALEPH T04 공개 합성 fixture, 원본 그대로

패키지 aleph-t04-real-information-board-public-contract-v2, 계약 2.0.0, fixture 1.1.0. [제공 ZIP](https://aleph-omega.vercel.app/assets/studio-task-assets/t04-real-information-board/t04-real-information-board-public-v1.zip)의 SHA-256은 ca123fc72b1b15e83d4fe3c9aab5189496eda489c2a06efe55049c0aa57ac899입니다. asset-manifest.json은 8adc0f6caea09e45c8fcdd42e239653e942227e306f688c780a18d441a6b7b41입니다.

fixtures 폴더에는 원본 파일을 한 단계로 모았습니다. samples.js는 네트워크가 끊겨도 시험할 수 있게 같은 9개 JSON을 포함합니다. 실제 기온과 합성 시험은 동일한 검증·갱신 함수를 거칩니다. 합성 상태만 메모리에 저장하며 초기화는 실제 기록에 영향을 주지 않습니다.

[장애 재현](https://roughpenguin.github.io/ALEPH-DAEGU-TEMP/#demo)에서 응답 지연을 누르면 D1-A, D1-B, TIMEOUT 순으로 재생합니다. 105 pt, 1건, stale / timeout에서 다시 시도를 누르면 RECOVER-D2로 120 pt, 2건, +15 pt, fresh / none이 됩니다. 접근 거부, 호출 제한, 오프라인, 형식 변경도 각각 정상값 105에서 시작합니다.

Node.js 20 이상에서 `node check.cjs`로 원본 17개 해시, 내장 데이터와 원본의 일치, 정상·실패·복구와 중복 재생, 한국 날짜 경계 검사를 실행합니다. 오류별 기대 코드는 timeout, auth, rate_limit, offline, schema_error입니다.
