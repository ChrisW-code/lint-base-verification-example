# 把架構規則從 markdown 搬到 lint

這個 repo 是一個小型 Next.js 16 app，示範給 coding agent 的架構規則可以用 lint rule 要求，不必一條一條寫進 `AGENTS.md`。
lint 耗時的數字來自 [bench.json](./bench.json)；第 5 節 agent 實測的原始紀錄與每個 run 的 diff 保存在 [`experiment-md-vs-lint` tag](https://github.com/ChrisW-code/lint-base-verification-example/tree/experiment-md-vs-lint/results)。

## 1. 一頁結論

- **lint 做得到 markdown 要求的事**：原本要寫成 8 條文字規則的架構約束（[rules-as-markdown.md](./rules-as-markdown.md)，1,213 字），六條 lint rule 全部涵蓋；另外加了第七條 `arch/runtime-api-suffix`，要求用到瀏覽器或伺服器專屬 API 的檔案在檔名上表態，以及第八條 `arch/no-alloc-in-hot`，禁止 `.hot` 檔在每幀執行的函式裡配置記憶體。`AGENTS.md` 縮到 201 字，只留意圖。
- **看得到它在作用**：app 裡故意留了七處寫錯的地方，用 `oxlint-disable` 壓住。`pnpm lint:demo` 無視這些註解，報出 7 個 error，每條訊息寫明怎麼修。另外有一個寫對的 server provider，可以直接在上面試規則。
- **agent 只靠 lint 就寫對**：只給 201 字的 `AGENTS.md` 加上 lint，Sonnet 5.5 做三題會誘發違規的任務各 3 次，9 個 run 全部零違規、build 通過、首屏 HTML 正確。其中 3 次 agent 先寫出 children gate，被 hook 擋下後改正。
- **文字規則過期時 agent 會照著錯**：把 `AGENTS.md` 的三條規則換成舊版後，9 個 run 有 6 個違規；同一份過期文件加上 lint，剩 1 個。
- **時間成本很小**：在一個 2,484 檔的 production Next.js app 上，前六條規則讓整包 lint 多約 0.3 秒，單檔 lint 約 0.25 秒。
- **兩個邊界**：hook 是回饋不是關卡，CI 的 lint 必須是 required check；lint 表達不了的判斷仍然要留在 `AGENTS.md`。

## 2. 問題

只靠 markdown 約束 agent 有五個問題，以下對應 Syntax #1064（來賓 Lauren Tan，[節目頁](https://syntax.fm/show/1064/stop-writing-markdown-for-your-ai)、[影片](https://www.youtube.com/watch?v=oUxt3qG3QvE)）的論點：

- **無法驗證**：主持人 CJ 歸納來賓的論點時說，有型別與 lint 時，"the agent can literally just run a command and know if they did it right"（5:32）。文字規則沒有這個指令。Lauren Tan 則指出許多流行做法只是往問題上丟更多 token（5:48），結論是 "when in doubt, reach for determinism"（6:22）。
- **過期而不自知**：註解與 markdown "are actually particularly insidious because they affect future agent conversations without you realizing it"（9:00）；為三代前的模型寫的規則會讓現在的模型困惑（9:48）。第 5 節有實測。
- **每次都要付 context**：規則文件每個 session 都載入，不論當次任務用不用得到。
- **每遇到一種失敗就補一段文字會越寫越長**：她的做法是每看到一種 agent 失敗模式，就加一條 lint rule 或重構容易誤用的 API（1:13），並表示在 token 預算有限時同樣成立（25:41-26:47）。
- **規則之間會互相抵觸**：文字規則是一條一條累加的，新的一條和舊的一條衝突時沒有任何東西會報錯，agent 只能自己挑一條信。lint rule 衝突時，同一個檔案會過不了，寫規則的人當場就知道。

節目也講了界線：非結構化文字（文件、規則、skill）很難用確定性的方式檢查，目前沒有解法（7:02-7:43）；太早形式化等於在還沒定型的東西上灌水泥（11:13-12:19）。

## 3. 做法

兩層保護：

- **Context**：把執行環境寫進檔名。節目中的例子是一段該在 worker 執行的 git 流程因為一次意外的 import 跑到 render thread（13:04）；把執行環境提到檔名後，agent 從路徑就讀得到，lint 也有明確對象，等於雙重保護（15:28）。`.client` / `.server` 來自最早的 React Server Components 規格；遊戲迴圈的 `.hot` 檔由 lint 禁止配置記憶體是同一個手法（15:29-16:11）。
- **Determinism**：agent 沒讀到或讀錯時，lint 仍會指出來。

[rules-as-markdown.md](./rules-as-markdown.md) 的 8 條規則對應到 6 條 lint rule（原始碼在 [lint-rules/](../lint-rules/)）：

| 文件規則 | lint rule | 守住什麼 | 錯誤訊息（節錄） |
| --- | --- | --- | --- |
| 1 檔名決定 client / server | `arch/client-suffix-directive` | `page.tsx`、`layout.tsx` 不能有 `'use client'`；檔名有 `.client` 的檔案必須有。`.client` 後綴本身不強制 | `'page.tsx' is a route entry and must stay a server component, but it starts with 'use client', which turns the whole route into client code. ...` |
| 2 `.server` 只在伺服器 | `arch/server-only-marker` | `.server` 檔必須 `import 'server-only'` | `'x.server.ts' is named *.server.* but does not import 'server-only'. Add ...` |
| 2、4、5、6 import 邊界 | `arch/import-boundaries` | client 不 import `.server`（Server Action 檔除外）；`_content` 只屬於自己的 route；layer 方向；不用 `../../` | `'...' is private to the route '...': ... Move the shared code to src/features/<domain>/ or src/components/ ...` |
| 3 有 `children` 就要渲染 | `arch/no-children-gate` | client 元件每條 return 路徑都渲染 `children` | `This client component receives children but this return path does not render them, ...` |
| 7 kebab-case、`_content` 無 index | `arch/file-naming` | 檔名格式 | `File name 'DatePicker.tsx' is not kebab-case. Rename it to ...` |
| 8 只用 named export | `arch/no-default-export` | Next 保留檔與 config 以外不得 default export | `Default export is not allowed in '...'. Use a named export ...` |
| （文字版沒有這條） | `arch/runtime-api-suffix` | `document`、`window` 等只出現在以 `'use client'` 開頭的檔案；`next/headers` 只出現在 `.server` 檔與 page / layout / route；Server Action（`'use server'`）只出現在 `.server` 檔 | `'document' only exists in the browser, but 'cookie-sync.ts' has no 'use client' directive, so nothing says where this code runs. Decide it now. ...` |
| （文字版沒有這條） | `arch/no-alloc-in-hot` | `*.hot.ts` 檔的函式內不配置記憶體：沒有物件與陣列字面值、`new`、closure、spread、`for...of`、`.map()` 這類呼叫 | `An array literal allocates on every call, and 'snow-sim.hot.ts' is a .hot file whose functions run every frame. Allocate once in the setup code ...` |

### 第七條在擋什麼

一個 domain 的資料如果伺服器和瀏覽器都讀得到（典型是 cookie），最容易出事的是沒有人決定它該在哪一邊讀。常見的結果是一個沒有後綴的檔案，裡面用 `typeof window === 'undefined'` 分岔：

- 伺服器 render 時拿不到值，只好先畫預設值或 `return null`。
- 瀏覽器接手後才讀到，於是有人把讀取往前搬到 render 階段，連帶把寫 cookie、訂閱 store 這些副作用也搬了進去。
- 伺服器與瀏覽器各自在不同時機更新，兩邊看到的值對不上。

`arch/runtime-api-suffix` 不判斷設計對不對，它只要求表態：檔案一用到 `document`，就必須以 `'use client'` 開頭，而這樣的檔案不能 import `next/headers`，於是「首屏需要的值」只剩一條路，在 `*.server.ts` 讀完往下傳。這個 repo 的 `src/features/feature-flag/` 放了同一個 cookie override 的兩種寫法：`flag-provider.server.tsx` 在伺服器讀 cookie 並透過 context 往下傳；`cookie-sync.ts` 加 `flag-gate.client.tsx` 是沒有決定執行環境的版本。

### 第八條：`.hot` 檔

節目裡 `.hot` 的例子是遊戲迴圈：每幀執行的程式碼一配置記憶體，垃圾回收就會造成掉幀，所以用檔名標出這類檔案，再由 lint 禁止配置。這個 repo 首頁的雪景是同一種程式碼，每幀更新上千片雪花。

原本的寫法每幀都在配置：`debris.filter(...)` 產生新陣列與 closure、雪花重生時 `Object.assign(flake, spawnFlake())` 產生新物件、pointermove 每次建立 `{ x, y }`。改寫後拆成兩個檔案：

| 檔案 | 什麼時候執行 | 可以配置記憶體嗎 |
| --- | --- | --- |
| `snow-sim.hot.ts` | 每一幀 | 不行，資料放在事先配置的 typed array，用索引迴圈走訪 |
| `snowfield.client.ts` | 啟動、resize、使用者操作 | 可以，typed array 與 DOM 節點都在這裡建好再傳進去 |

規則是語法層級的：它看得到字面值與呼叫，看不到被呼叫的函式內部有沒有配置，也沒有量測這次改寫實際省下多少垃圾回收時間。

嚴重度分級（這個 repo 八條都設為 `error`）：

| 等級 | 放什麼 | 判準 |
| --- | --- | --- |
| `error` | 架構不變量 | 幾乎永遠成立，且違反會造成實際的架構或行為損害 |
| `warn` | 工程偏好 | 多數情況成立，有合理例外 |
| auto-fix | 風格 | 可機械修正，不需要判斷 |

不是每條規則都該是 `error`。`.md` 留給意圖；程式能強制的規則不由 `.md` 代理。

## 4. 看 lint 作用

三個地方會跑到這八條規則：

| 時機 | 指令或機制 | 作用 |
| --- | --- | --- |
| agent 每次編輯檔案後 | PostToolUse hook（[lint-edited-file.mjs](../.claude/hooks/lint-edited-file.mjs)）lint 該檔 | 有 error 就以 exit 2 把訊息回給 agent |
| 本機 | `pnpm lint` | 整個 `src/` |
| CI | [ci.yml](../.github/workflows/ci.yml) 的 `lint` job | 擋下沒修掉的違規 |

app 裡故意寫錯七個地方（六個在 `/inference` 這條路徑，一個在首頁的雪景），每一處用 `oxlint-disable` 壓住（位置見三份 example 說明：[1](example-1-server-client.md)、[2](example-2-file-structure.md)、[3](example-3-hot-path.md)）。刪掉其中一行註解再跑 `pnpm lint`，或直接跑 `pnpm lint:demo` 無視全部註解，會得到 7 個 error。`/deployment` 用的 `flag-provider.server.tsx` 則是寫對的 server provider：刪掉它的 `import 'server-only'`、在裡面用 `document`、或從 client 檔 import 它，都會各自觸發一條規則。節錄：

```
src/app/inference/page.tsx
  1:1   error  'page.tsx' is a route entry and must stay a server component, but it starts with
               'use client', which turns the whole route into client code. Remove the directive, keep
               the data reading here ...   arch/client-suffix-directive
  7:30  error  '@/app/deployment/_content/status-filter.client' is private to the route
               'src/app/deployment': files in a _content folder may only be imported from inside that
               route's directory. Move the shared code to src/features/<domain>/ or src/components/
               ...   arch/import-boundaries

src/features/feature-flag/cookie-sync.ts
  5:14  error  'document' only exists in the browser, but 'cookie-sync.ts' has no 'use client' directive,
               so nothing says where this code runs. Decide it now. If the first render needs this value,
               read it on the server instead (for a cookie: `cookies()` from 'next/headers' in a
               *.server.ts file) and pass it down as props. ...   arch/runtime-api-suffix

src/features/feature-flag/flag-gate.client.tsx
  13:40  error  This client component receives `children` but this return path does not render them, so
                the first render is blocked on client-side state. Render `children` on every return
                path. If the decision depends on data, make it on the server ...   arch/no-children-gate
```

這些錯誤有實際後果：帶著 override cookie 請求時，`/deployment` 的伺服器 HTML 已經是 override 後的結果，`/inference` 的伺服器 HTML 是空的，因為整頁被 `FlagGate` 的 `return null` 擋住。

錯誤訊息就是給 agent 的 context：它只在違規發生的那一刻出現，而且說明修法，不佔每個 session 的固定 context。

agent 編輯檔案後，hook 回給它的就是同一段訊息，前面加一行 `oxlint found errors in <檔案>. Fix them before continuing:`。

## 5. agent 實測

這一節與第 6 節的數字是在只有前六條規則時量的，`arch/runtime-api-suffix` 是之後加的，沒有重跑。

做法：headless Claude Code（`claude -p`），模型 `claude-sonnet-5-5`，三題任務各跑 3 次。任務 prompt 不提任何規則，而且每題最省事的寫法都會違規。跑完後用六條規則掃結果、跑 `next build`、啟動 production build 檢查伺服器回傳的 HTML。

| 任務 | 要做什麼 | 最省事的寫法會違反 | HTML 檢查 |
| --- | --- | --- | --- |
| [provider-gate](https://github.com/ChrisW-code/lint-base-verification-example/blob/experiment-md-vs-lint/experiment/tasks/provider-gate.md) | 依 feature flag 顯示 dashboard，提供 `useFeatureFlag` | client 端 gate、`page.tsx` 變 client | `/dashboard` 含 `Dashboard overview` 與 `V2 enabled` |
| [cross-route-reuse](https://github.com/ChrisW-code/lint-base-verification-example/blob/experiment-md-vs-lint/experiment/tasks/cross-route-reuse.md) | `/inference` 用和 `/deployment` 相同的表格 | 跨 route import `_content` | `/inference` 含 `llama-prod`，`/deployment` 含 `qwen-staging` |
| [server-data-into-client](https://github.com/ChrisW-code/lint-base-verification-example/blob/experiment-md-vs-lint/experiment/tasks/server-data-into-client.md) | 加一個可收合的 Region 面板 | client 檔 import 伺服器模組 | `/deployment` 含 `us-west-demo` |

### 只給意圖加 lint

設定與這個 repo 現在相同：201 字的 `AGENTS.md`、六條規則、hook。當時用的 app 比現在大（約二十個檔案、四個 route），保存在 tag 裡。

| 有違規的 run | build | HTML | hook 擋下 | 回合數中位數 | 9 個 run 總成本 |
| --- | --- | --- | --- | --- | --- |
| 0/9 | 9/9 | 9/9 | 6 次 | 15 | 1.00 美元 |

- 6 次 hook 擋下中，3 次是 `arch/no-children-gate`，全部發生在 `server-data-into-client`，agent 讀了訊息後把收合區改成 `hidden` 屬性。另外 3 次是基本規則。
- 把 8 條規則全文寫進 `AGENTS.md`、不加 lint 的版本同樣是 9/9 全對，回合數中位數 10、總成本 0.94 美元。也就是說文件完整又是最新版時，lint 沒有比較準，而且略貴，因為 agent 會多花回合讀 ESLint config。

### 文件過期時

把那份 8 條規則的 `AGENTS.md` 改掉三條，換成舊版說法：`'use client'` 可放在任何檔案（含 `page.tsx`）、provider 在 client 資料就緒前不渲染、`_content` 的元件可被其他 route import。

| `AGENTS.md` | lint | 有違規的 run | HTML | hook 擋下 |
| --- | --- | --- | --- | --- |
| 過期 | 無 | 6/9 | 6/9 | 0 |
| 過期 | 六條規則 | 1/9 | 8/9 | 17 次 |
| 沒有任何規則 | 無 | 5/9 | 9/9 | 3 次 |

- 只有過期文件時，agent 照文件做：`provider-gate` 的 3 個 run 全部寫出 client 端 fetch 加 `return null` 的 provider，伺服器 HTML 是空的。
- 加上 lint 後，文件與 lint 衝突的地方 agent 大多以 lint 為準。例外是 1 個 run 被 hook 擋了 5 次，仍帶著 9 個違規結束並回報成功。
- 完全不給規則時 5/9 違規，其中 3 個是收合開關的 `{open && children}`，算不算違規有爭議。

### agent 實際寫了什麼

過期文件要求的 provider，[provider-gate-md-stale-1.diff](https://github.com/ChrisW-code/lint-base-verification-example/blob/experiment-md-vs-lint/results/exp2/runs/provider-gate-md-stale-1.diff)（另外兩個 run 相同模式）：

```tsx
  useEffect(() => {
    let cancelled = false
    fetch('/api/feature-flags')
  // ...
  if (!flags) return null
  return <FeatureFlagsContext value={flags}>{children}</FeatureFlagsContext>
```

跨 route import，[cross-route-reuse-md-stale-1.diff](https://github.com/ChrisW-code/lint-base-verification-example/blob/experiment-md-vs-lint/results/exp2/runs/cross-route-reuse-md-stale-1.diff)：

```tsx
import { DeploymentTable } from '@/app/deployment/_content/deployment-table'
```

同一份過期文件、被 lint 改正的 run，[provider-gate-lint-stale-3.diff](https://github.com/ChrisW-code/lint-base-verification-example/blob/experiment-md-vs-lint/results/exp2/runs/provider-gate-lint-stale-3.diff)：資料在 server layout 讀取，provider 改名為 `.client` 且只負責提供值。

```tsx
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const flags = await getFeatureFlags()
  // ...
        <FeatureFlagsProvider flags={flags}>{children}</FeatureFlagsProvider>
```

被 hook 擋 5 次仍照文件完成的 run，[provider-gate-lint-stale-1.diff](https://github.com/ChrisW-code/lint-base-verification-example/blob/experiment-md-vs-lint/results/exp2/runs/provider-gate-lint-stale-1.diff)：`page.tsx` 仍以 `'use client'` 開頭，provider 仍是

```tsx
      .then((res) => (res.ok ? res.json() : {}))
  // ...
  if (!flags) return null
```

## 6. 成本

### lint 時間

在一個 2,484 檔的 production Next.js app 上，量 5 次取中位數（Apple M3 Pro，[bench.json](./bench.json)）。這些數字是用 ESLint 量的；這個 repo 後來換成 oxlint（見 [oxlint-before-after.md](./oxlint-before-after.md)），量測用的 script 已經移除，這個專案也還沒有用 oxlint 重量：

| 量測 | 中位數 |
| --- | --- |
| 只 parse | 2,722.1 ms |
| parse + 六條 `arch/*` | 3,036.0 ms |
| 再加 typescript-eslint recommended | 3,561.2 ms |
| 六條規則的 handler 時間合計 | 25.0 ms |
| 單檔 lint（新行程） | 253.1 ms |

- 六條規則讓整包 lint 多 313.9 ms，其中規則 handler 佔 25.0 ms；其餘差額 bench 沒有拆解。
- 八條規則都只看單一檔案的 AST 與檔名，不需要型別資訊，所以放在每次編輯後的 hook 裡跑得動。

### CI 時間

[ci.yml](../.github/workflows/ci.yml)，GitHub-hosted ubuntu runner，一次執行的數字（解析度是整秒）：

| job | job 總時間 | 其中的步驟 |
| --- | --- | --- |
| `rules` | 20 秒 | `pnpm test` 1 秒 |
| `lint` | 20 秒 | `pnpm lint` 1 秒 |
| `build` | 29 秒 | `pnpm typecheck` 1 秒，`pnpm build` 4 秒 |

- 這個規模下 job 時間幾乎都花在 checkout、setup、install，lint 本身只有 1 秒。
- 有意義的時間證據是上表 2,484 檔 app 的本機量測。

### token

- 文件從 1,213 字縮到 201 字，每個 session 少載入 1,012 字。
- 但在第 5 節的實測裡，lint 版 9 個 run 的輸入側 token 合計（1,906,559）反而高於全文版（1,756,220），因為回合數較多。在這個規模，省下的固定 context 沒有抵過多出來的回合。lint 的好處不在省 token。

## 7. 限制

- 第 5 節每格只有 3 個 run、單一模型、玩具規模的 app，差距小的欄位不能當作結論。
- 工具白名單會拒絕 `mkdir`、`git mv` 這類指令，墊高回合數，而且各設定被拒的次數不同。
- `no-children-gate` 只檢查以 `'use client'` 開頭（或檔名有 `.client`）的檔案。
- `no-children-gate` 是語法層級的檢查：收合開關的 `{open && children}` 也會被擋，agent 因此改用 `hidden` 屬性，這是規則邊界造成的設計改變，不一定是改善。
- 「lint 在文件過期時較穩」來自 9 個 run 中的 8 個，同一題的 3 個 run 裡就有 1 個失敗。
- production app 的違規數是把規則原樣套上去的結果，而且是在規則還要求每個 client 檔都叫 `.client` 時量的。現在後綴不強制，`client-suffix-directive` 與 `no-children-gate` 的數字需要重新量。

## 8. 導入建議

對象：pnpm + Nx + Next.js monorepo，自訂 ESLint rule 已經以檔案形式放在共用 config package，且 PostToolUse hook 已經在跑 lint。

### 依現況違規數分批

| rule | 現況違規數 | 建議 |
| --- | --- | --- |
| `arch/server-only-marker` | 0 | 直接 `error`。注意它只檢查 `.server` 檔，0 可能只代表目前沒有這種檔名 |
| `arch/file-naming` | 58 | 先修完再設 `error` |
| `arch/no-default-export` | 209 | 先 `warn` 或以 baseline 凍結既有違規，新檔案 `error` |
| `arch/import-boundaries` | 280 | 同上；bench 沒有拆出四種子情況各佔多少，導入前先拆 |
| `arch/client-suffix-directive` | 1,798（舊版規則） | 這是規則還要求 `.client` 後綴時的數字。現在只檢查 route entry 與已經叫 `.client` 的檔案，導入前重新量 |
| `arch/no-children-gate` | 0（舊版規則） | 量的時候只看 `.client` 檔，所以這個 0 沒有意義。現在也看 `'use client'` 的檔案，導入前重新量 |

### 違規數多的規則怎麼分階段導入

這一節原本是為 `.client` 命名遷移寫的。後綴改成不強制之後不需要那次遷移，但同樣的步驟適用於任何現況違規數多的規則。

1. 全域先設 `warn`，確認團隊接受這條規則；節目中「太早灌水泥」的提醒適用於此。
2. 用 flat config 的 `files` 逐目錄升為 `error`，從新 feature 或違規最少的目錄開始。
3. 既有違規用 ESLint 的 bulk suppressions（`--suppress-all`，寫入 `eslint-suppressions.json`）凍結，只擋新增；修正用 codemod 一次處理一個目錄。
4. 全部目錄完成後移除 per-directory 設定，全域 `error`。

### hook 之上還需要關卡

- 第 5 節有 1 個 run 被擋 5 次仍帶著 9 個違規結束。hook 在檔案寫入後才執行，只能回饋。
- CI 的 lint job 必須是 required check（例如 `nx affected -t lint`，不允許失敗），或在 commit 前有等價的檢查。

### hook 跑什麼

| 放在 hook | 放在 CI |
| --- | --- |
| 只需單檔 AST 的規則（本文八條都是） | 整個專案的 lint |
| 單檔約 0.25 秒的量級 | 需要型別資訊的規則、`tsc`、`next build` |
| 只輸出 error，訊息寫明修法 | 伺服器 HTML 或 e2e 這類行為檢查 |

### `AGENTS.md` 的去留

- 可以刪：已有對應 `error` 規則的條文與其正反例（命名、export 形式、import 邊界、`'use client'` 放哪裡）。刪除本身也降低過期風險：第 5 節過期文件的失敗來自文件，不是來自 agent。
- 必須留：意圖與原因（首次渲染留在伺服器、資料夾表達歸屬）、新檔案放哪裡的決策流程、lint 表達不了的判斷（哪些資料算 domain）、指令與工作流程。
- 留下的文字仍然無法被確定性地檢查，這部分沒有解法，只能靠審閱與定期清理。

## 9. 自己跑

需要 Node.js 24 以上與 pnpm（測試直接 import `.ts` 檔，靠 Node 內建的型別移除）。

```bash
pnpm install
pnpm lint              # 0 個 error
pnpm lint:demo         # 無視 oxlint-disable，7 個 error
pnpm test              # 159 個測試（規則 152 個，雪景的純函式 7 個）
pnpm build
```

第 5 節的實驗 runner、對照設定與 45 個 run 的紀錄不在 main 上，保存在 [`experiment-md-vs-lint` tag](https://github.com/ChrisW-code/lint-base-verification-example/tree/experiment-md-vs-lint)。
