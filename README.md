# lint-base-verification-example

這個 repo 驗證一個想法：**把意圖寫進檔名與位置，再用 lint 檢查內容有沒有照著意圖寫。**

一段 code 有三個「意圖」平常只存在寫的人腦中，或寫在會過期的 markdown 裡：

| # | 意圖 | 寫在哪裡 | 從哪個資料夾看起 |
| --- | --- | --- | --- |
| 1 | 這段 code 在 server 還是 client 跑 | 檔名的 `.server` / `.client` | [src/features/feature-flag/](src/features/feature-flag/) |
| 2 | 這個檔案給誰用 | 它放在哪個資料夾 | [src/app/](src/app/) |
| 3 | 這段 code 是不是每一幀都跑 | 檔名的 `.hot` | [src/features/snow/](src/features/snow/) |

下面三節各對應一件事，每節都是同樣的四段：意圖、規則、看哪個檔、自己驗證一次。

## 先跑起來

需要 Node.js 24 以上與 pnpm。

```bash
pnpm install
pnpm lint        # 0 個 error
pnpm lint:demo   # 8 個 error
```

為什麼兩個數字不一樣：app 裡故意留了幾處違規，每一處都用一行 `eslint-disable` 註解壓住，註解裡寫著 `demo N: delete this line`。`pnpm lint:demo` 是無視這些註解的結果。要看某一條規則怎麼作用，就刪掉那一行註解再跑 `pnpm lint`。

## 1. Server 和 client 的作用域

**意圖**：這段邏輯該在 server 跑，就讓它留在 server。常見的失誤是邏輯明明該在 server 做，卻寫進 client 元件，首屏 HTML 變成空的，server render 的好處就沒了。

**規則**：檔名說這個檔在哪裡跑，lint 檢查內容有沒有對上。

| rule | 檢查什麼 |
| --- | --- |
| `arch/server-only-marker` | `*.server.*` 檔必須有 `import 'server-only'` |
| `arch/client-suffix-directive` | `'use client'` 與 client 專用的 API（`useState` 等）只能出現在 `*.client.*` 檔；`page.tsx`、`layout.tsx` 不能是 client |
| `arch/runtime-api-suffix` | `document`、`window` 只能出現在 `*.client.*` 檔；`next/headers` 只能出現在 `*.server.*` 檔或 Next 的 server 入口檔（`page.tsx`、`layout.tsx` 等） |
| `arch/import-boundaries` | client 檔不能 import server 模組 |
| `arch/no-children-gate` | 收 `children` 的 client 元件不能在某個分支 `return null` |

**看哪個檔**：兩個頁面要顯示同一個放在 cookie 裡的 feature flag，一個寫對、一個寫錯。

| | 寫對：`/deployment` | 寫錯：`/inference` |
| --- | --- | --- |
| 誰讀 cookie | `flag-provider.server.tsx`，在 server 用 `cookies()` 讀 | `cookie-sync.ts`，沒有後綴，用 `document.cookie` 讀 |
| client 怎麼拿到值 | 透過 context，第一次 render 就有 | `flag-gate.client.tsx` 等瀏覽器讀到才畫，之前 `return null` |
| 首屏 HTML | 已經是正確結果 | 空的 |

**自己驗證**

用 lint：`flag-provider.server.tsx` 是寫對的版本。對它做下面任何一件事再跑 `pnpm lint`，都會被擋下。

| 動作 | 擋下它的 rule |
| --- | --- |
| 刪掉第一行的 `import 'server-only'` | `arch/server-only-marker` |
| 在裡面讀 `document.cookie` | `arch/runtime-api-suffix` |
| 在裡面 import `useState` | `arch/client-suffix-directive` |
| 從 `flag-context.client.tsx` import 它 | `arch/import-boundaries` |

寫錯的那一邊：刪掉 `cookie-sync.ts` 第一行（demo 7）與 `flag-gate.client.tsx` 裡的 demo 3 註解。

看實際後果：`pnpm build && pnpm start` 之後，

```bash
curl -s -H 'Cookie: flag-new-table=1' localhost:3000/deployment | grep -c 'New table'   # 1：首屏 HTML 就有結果
curl -s -H 'Cookie: flag-new-table=1' localhost:3000/inference | grep -c 'New table'    # 0：首屏是空的
```

## 2. File structure

**意圖**：檔案放在哪裡，就決定誰可以用它。某個 route 自己的內部元件不該被別的 route 拿去用。

**規則**

| rule | 檢查什麼 |
| --- | --- |
| `arch/import-boundaries` | `app/<route>/_content/` 裡的檔案只能被同一個 route import |
| `arch/import-boundaries` | 依賴方向固定：`app` → `features` → `components`；`endpoints` 不 import 前三者 |
| `arch/import-boundaries` | 不能用爬兩層以上的相對路徑（`../../`），改用 `@/` |
| `arch/file-naming` | 檔名一律 kebab-case |
| `arch/no-default-export` | 元件用 named export，Next 的保留檔（`page.tsx` 等）除外 |

**看哪個檔**

- [src/app/deployment/_content/status-filter.client.tsx](src/app/deployment/_content/status-filter.client.tsx) 是 `/deployment` 的內部元件。
- [src/app/inference/page.tsx](src/app/inference/page.tsx) 第 7 行跨 route import 了它（demo 2）。
- [src/components/BetaBadge.tsx](src/components/BetaBadge.tsx) 檔名與 export 方式都不對（demo 4、5）。

**自己驗證**：刪掉 `src/app/inference/page.tsx` 裡 demo 2 那行註解，跑 `pnpm lint`：

```
'@/app/deployment/_content/status-filter.client' is private to the route 'src/app/deployment':
files in a _content folder may only be imported from inside that route's directory.
Move the shared code to src/features/<domain>/ or src/components/ and import it from there in both places
```

訊息直接寫明怎麼修，所以 agent 讀到就能改對。

**還沒涵蓋**：目前只有 `_content` 有「內部」的概念。`features/<domain>/` 裡的檔案誰都可以直接 import，沒有規則區分 feature 的公開入口與內部檔案。

## 3. 每幀執行的 code 不配置記憶體

**意圖**：這段 code 每一幀都會跑，所以裡面不能每次都建新的物件。每幀建物件會讓垃圾回收頻繁發生，畫面就會卡。

**規則**：`arch/no-alloc-in-hot` 檢查所有 `*.hot.ts` 檔。函式裡出現下面任何一種就報錯，檔案最上層的常數不受限，因為只執行一次。

- 物件或陣列字面值、`new`
- closure、spread、`for...of`
- `.map()`、`.filter()`、`.slice()` 這類會回傳新陣列的呼叫

**看哪個檔**：首頁的鏟雪遊戲拆成兩個檔。

| 檔案 | 什麼時候跑 | 做什麼 |
| --- | --- | --- |
| [snow-sim.hot.ts](src/features/snow/snow-sim.hot.ts) | 每一幀 | 模擬與繪圖。資料全放在事先配置好的 typed array |
| [snowfield.client.ts](src/features/snow/snowfield.client.ts) | 啟動、resize、使用者操作時 | 配置記憶體、建 DOM、掛事件 |

**自己驗證**

用 lint：在 `snow-sim.hot.ts` 搜尋 `demo 8`，刪掉那行註解，跑 `pnpm lint`：

```
An array literal allocates on every call, and 'snow-sim.hot.ts' is a .hot file whose functions run every frame.
Allocate once in the setup code (a file without .hot) and pass it in, keep it as a module-level constant,
or store the data in a preallocated typed array.
```

用眼睛看：`pnpm dev` 打開首頁，右上角面板的 Monitor 會顯示執行時的數字。

| 欄位 | 意思 |
| --- | --- |
| FPS | 畫面實際的更新頻率 |
| Frame work / Budget used | 雪景每一幀花的 JS 時間，以及佔 60 fps 預算（16.7 ms）的比例 |
| Worst frame / Slow frames | 最近半秒最慢的一幀；間隔超過 25 ms 的幀數累計 |
| Long tasks | 主執行緒被佔住超過 50 ms 的次數 |
| GC runs seen | 觀察到的垃圾回收次數，是下限，而且包含面板自己造成的 |
| JS heap | JS 使用的記憶體，只有 Chromium 系瀏覽器會顯示 |

**和 Rust 的差別**：這條規則只看語法，做不到 Rust 那種保證。

- 它看不到被呼叫的函式內部。`.hot` 檔呼叫一個別的檔案裡會配置記憶體的函式，不會被擋。
- 它不追蹤物件的生命週期與所有權，只是禁止「在這裡建立」。
- 它擋的是寫法，沒有量效能。有沒有變快要看 Monitor 或 profiler。

## 其他

**全部的 demo 註解**：搜尋 `demo` 可以找到。

| # | 檔案 | rule | 屬於哪一節 |
| --- | --- | --- | --- |
| 1 | `src/app/inference/page.tsx` | `arch/client-suffix-directive` | 1 |
| 2 | `src/app/inference/page.tsx` | `arch/import-boundaries` | 2 |
| 3 | `src/features/feature-flag/flag-gate.client.tsx` | `arch/no-children-gate` | 1 |
| 4 | `src/components/BetaBadge.tsx` | `arch/file-naming` | 2 |
| 5 | `src/components/BetaBadge.tsx` | `arch/no-default-export` | 2 |
| 7 | `src/features/feature-flag/cookie-sync.ts` | `arch/runtime-api-suffix` | 1 |
| 8 | `src/features/snow/snow-sim.hot.ts` | `arch/no-alloc-in-hot` | 3 |

沒有 demo 6。`arch/server-only-marker` 用第 1 節的「刪掉 `import 'server-only'`」示範。

**規則本身**：[eslint-rules/](eslint-rules/) 裡一條規則一個檔，旁邊是它的測試。`pnpm test` 跑全部。

**給 agent 用**：在這個資料夾開 Claude Code 並請它改檔案。每次編輯後 [.claude/hooks/lint-edited-file.mjs](.claude/hooks/lint-edited-file.mjs) 會 lint 那個檔，有 error 就把訊息回給 agent。[AGENTS.md](AGENTS.md) 因此只需要寫意圖；同樣的規則寫成文字的版本在 [docs/rules-as-markdown.md](docs/rules-as-markdown.md)，可以對照長度。

**完整文章**：背景、agent 實測結果、lint 耗時與導入建議在 [docs/lint-base-verification.md](docs/lint-base-verification.md)。
