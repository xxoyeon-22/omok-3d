# 오목 3D

들어온 사람과 바로 두는 1대1 온라인 오목: https://xxoyeon-22.github.io/omok-3d/

| | 렌주룰 | 일반룰 |
|---|---|---|
| 3·3 | 흑만 금지 | 흑백 모두 금지 |
| 4·4 | 흑만 금지 | 가능 |
| 6목 이상 | 흑 금지, 백은 승리 | 놓을 수 있지만 승리 아님 |

- 한 수에 60초, 시간이 다 되면 집니다.
- 서버 없이 공개 MQTT 중계 서버로 수를 주고받습니다. 닉네임과 수순은 비공개가 아닙니다.

## 개발

```
npm install
npm run dev
npm test
npm run build   # docs/ 에 빌드, main에 push하면 GitHub Pages에 반영
```
