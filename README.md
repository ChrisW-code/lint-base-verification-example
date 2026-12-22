# lint-base-verification-example

給 coding agent 的架構規則，不寫成一條一條的 markdown，改寫成 lint rule。這個 repo 是一個小型 Next.js 16 app，用來示範這件事；首頁是一個鏟雪小遊戲。

- [AGENTS.md](AGENTS.md) 只有 201 字，只寫意圖。
- 原本要寫成文字的 8 條規則（[docs/rules-as-markdown.md](docs/rules-as-markdown.md)，1,142 字）由 [eslint-rules/](eslint-rules/) 的規則強制。
- 每條錯誤訊息都寫明怎麼修，agent 讀訊息就能改對。

## Demo

app 有兩個頁面，都要顯示同一個放在 cookie 裡的 feature flag override：

- `/deployment` 照規則寫：`flag-provider.server.tsx` 這個 server provider 在伺服器讀 cookie，再透過 context 傳給 client 元件。
- `/inference` 這條路徑故意寫錯六個地方，每一處都用 `eslint-disable` 壓住，所以 `pnpm lint` 是綠的。

```bash
pnpm install
pnpm lint        # 0 個 error
pnpm lint:demo   # 無視所有 eslint-disable：8 個 error，七條規則出現（第八條 `server-only-marker` 見下面的 server provider）
```

要一條一條看，就刪掉對應的那行 `eslint-disable` 註解（搜尋 `demo`），再跑 `pnpm lint`：

| # | 檔案 | rule | 寫錯了什麼 |
| --- | --- | --- | --- |
| 1 | `src/app/inference/page.tsx` | `arch/client-suffix-directive` | `page.tsx` 加了 `'use client'` |
| 2 | `src/app/inference/page.tsx` | `arch/import-boundaries` | import 另一個 route 的 `_content` |
| 3 | `src/features/feature-flag/flag-gate.client.tsx` | `arch/no-children-gate` | cookie 讀到之前 `return null` |
| 4 | `src/components/BetaBadge.tsx` | `arch/file-naming` | 檔名不是 kebab-case |
| 5 | `src/components/BetaBadge.tsx` | `arch/no-default-export` | 用了 default export |
| 7 | `src/features/feature-flag/cookie-sync.ts` | `arch/runtime-api-suffix` | 沒有後綴的檔案用了 `document.cookie` |
| 8 | `src/features/snow/snow-sim.hot.ts` | `arch/no-alloc-in-hot` | 每幀執行的函式裡建了一個陣列 |

### 在 server provider 上動手試

`src/features/feature-flag/flag-provider.server.tsx` 是寫對的版本，沒有任何 `eslint-disable`。對它做下面任何一件事，`pnpm lint` 都會報錯：

| 動作 | rule | lint 說什麼 |
| --- | --- | --- |
| 刪掉第一行的 `import 'server-only'` | `arch/server-only-marker` | `.server` 檔必須有這個 import |
| 在裡面讀 `document.cookie` | `arch/runtime-api-suffix` | `document` 只存在於瀏覽器，改用 `cookies()` |
| 在裡面 import `useState` | `arch/client-suffix-directive` | 這個 API 只能用在 `.client` 檔 |
| 從 `flag-context.client.tsx` import 它 | `arch/import-boundaries` | client 檔不能 import server 模組 |

### demo 7 和 3：沒決定這個 domain 在哪裡跑

`cookie-sync.ts` 沒有 `.client` 也沒有 `.server`，裡面用 `typeof document === 'undefined'` 判斷後讀 `document.cookie`。寫的人沒有決定 override 該在伺服器還是瀏覽器讀，結果是：

- 伺服器 render 時讀不到 override，只能先用預設值或什麼都不畫（demo 3 的 `return null`）。
- 瀏覽器接手後才讀到，畫面再換一次。

`arch/runtime-api-suffix` 在這個檔案用到 `document` 的那一刻就要求決定：首屏需要這個值，就改在伺服器讀（`cookies()`，放在 `*.server.ts`）；真的只在瀏覽器用，就改名成 `*.client.ts`。`/deployment` 是前者的寫法，寫 cookie 的動作留在 `new-table-toggle.client.tsx` 的 click handler 裡。

### demo 8：`.hot` 檔不配置記憶體

首頁的雪景每一幀都要更新上千片雪花。`src/features/snow/` 把它拆成兩個檔案：

- `snow-sim.hot.ts`：每幀執行的模擬與繪圖。資料放在事先配置好的 typed array，函式裡不建物件、陣列或 closure。
- `snowfield.client.ts`：只在啟動、resize、使用者操作時執行，負責配置記憶體、建 DOM、掛事件。

`arch/no-alloc-in-hot` 檢查所有 `*.hot.ts` 檔：函式內出現物件或陣列字面值、`new`、closure、spread、`for...of`，或 `.map()`、`.filter()` 這類會回傳新陣列的呼叫，就報錯。檔案最上層的常數不受限，因為只執行一次。

首頁右上角的浮動面板有降雪速度、Reset，以及一顆 Monitor 開關。打開時會顯示效能監控，每半秒更新一次：

| 欄位 | 意思 |
| --- | --- |
| FPS | 畫面實際的更新頻率 |
| Frame work / Budget used | 雪景每一幀花的 JS 時間，以及佔 60 fps 預算（16.7 ms）的比例 |
| Worst frame | 最近半秒內最慢的一幀 |
| Slow frames | 間隔超過 25 ms 才出現的幀數，累計 |
| Long tasks | 主執行緒被佔住超過 50 ms 的次數，累計 |
| GC runs seen | 觀察到的垃圾回收次數，累計 |
| JS heap | JS 使用的記憶體，只有 Chromium 系瀏覽器會顯示 |

頁面沒有 API 可以直接問「剛剛有沒有 GC」。這裡的做法是每半秒丟一個用完即棄的物件給 `FinalizationRegistry`，它被回收時就代表剛發生過一次 GC，所以數字是下限，而且包含面板自己造成的回收。

後果看得到。`pnpm build && pnpm start` 之後：

```bash
curl -s -H 'Cookie: flag-new-table=1' localhost:3000/deployment | grep -c 'New table'   # 1：首屏 HTML 就是 override 後的結果
curl -s -H 'Cookie: flag-new-table=1' localhost:3000/inference | grep -c 'New table'    # 0：整頁被 FlagGate 擋住，首屏是空的
```

用 agent 示範：在這個資料夾開 Claude Code，請它改任何一個檔案。每次編輯後 [.claude/hooks/lint-edited-file.mjs](.claude/hooks/lint-edited-file.mjs) 會 lint 那個檔案，有 error 就把訊息回給 agent。

## 目錄

```
src/
  app/deployment/        照規則寫的頁面
  app/inference/         故意寫錯的頁面（demo 1、2）
  app/page.tsx           首頁
  features/feature-flag/ 同一個 cookie override 的兩種寫法：server provider，以及 demo 3、7
  features/snow/         首頁的鏟雪遊戲（demo 8）
  components/            page-header、BetaBadge（demo 4、5）
  endpoints/             deployment.server
eslint.config.mjs        基本規則 + 八條 arch/* 規則
eslint-rules/            八條規則的實作，每條旁邊是它的測試（pnpm test）
.claude/                 編輯後 lint 該檔的 hook
AGENTS.md                給 agent 的意圖
docs/                    文章、規則的 markdown 版本、lint 耗時資料
```

完整說明與導入建議在 [docs/lint-base-verification.md](docs/lint-base-verification.md)。
