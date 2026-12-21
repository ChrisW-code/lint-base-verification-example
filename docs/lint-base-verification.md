# 把架構規則從 markdown 搬到 lint：實驗與導入提案

資料來源：[results/exp1/results.json](../results/exp1/results.json)、[results/exp2/results.json](../results/exp2/results.json)、[results/bench.json](../results/bench.json)，以及 [results/exp1/runs/](../results/exp1/runs/)、[results/exp2/runs/](../results/exp2/runs/) 的 diff。文中的數字都由這些檔案重新計算，唯一例外是第 6 節的 CI 時間，來自一次 GitHub Actions 執行（run id 50782260805），repo 內沒有對應的資料檔。每個 task × arm 格子都是 n=3。

## 1. 一頁結論

- 文件完整且是最新版時，markdown 與 lint 一樣好：`md` 與 `lint` 兩個 arm 的 oracle、build、HTML 都是 9/9 通過（每格 n=3）。這組資料看不出 lint 在正確性上勝過 markdown。
- 同一情境下 lint 比較貴：回合數中位數 15 對 10，時間中位數 33 秒對 28 秒，9 個 run 總成本 1.00 美元對 0.94 美元。
- 完全不給規則（`none`）時 9 個 run 有 5 個留下違規，所以這三個任務確實會誘發違規；其中 3 個是有爭議的收合開關判定，扣掉後是 2 個。
- 文件過期（`md-stale`）時 agent 照文件做：9 個 run 有 6 個違規，`provider-gate` 的 3 個 run 全部寫出 client 端 fetch 加 `return null` 的 provider，伺服器 HTML 0/3 含預期內容。這個 arm 同時是最便宜、最快的。
- 同一份過期文件加上 lint（`lint-stale`）時，9 個 run 有 8 個最後乾淨，文件與 lint 衝突處以 lint 為準；代價是五個 arm 中最高的成本（中位數 0.13 美元）。
- `lint-stale` 有 1 個 run 被 hook 擋了 5 次，結束時仍有 9 個違規、HTML 不通過，run 本身以 `success` 結束。hook 是回饋，不是關卡。
- lint 的時間成本很小：在一個 2,484 檔的 production Next.js app 上，六條規則讓整包 lint 多約 0.3 秒，單檔 lint 約 0.25 秒。

## 2. 問題

只靠 markdown 約束 agent 有四個問題，以下對應 Syntax #1064（來賓 Lauren Tan，[節目頁](https://syntax.fm/show/1064/stop-writing-markdown-for-your-ai)、[影片](https://www.youtube.com/watch?v=oUxt3qG3QvE)）的論點：

- **無法驗證**：主持人 CJ 歸納來賓的論點時說，有型別與 lint 時，"the agent can literally just run a command and know if they did it right"（5:32）。文字規則沒有這個指令。Lauren Tan 則指出許多流行做法只是往問題上丟更多 token（5:48），結論是 "when in doubt, reach for determinism"（6:22）。
- **過期而不自知**：註解與 markdown "are actually particularly insidious because they affect future agent conversations without you realizing it"（9:00）；為三代前的模型寫的規則會讓現在的模型困惑（9:48）。實驗二的 `md-stale` 就是在量這件事。
- **每次都要付 context**：規則文件每個 session 都載入，不論當次任務用不用得到。
- **每遇到一種失敗就補一段文字會越寫越長**：她的做法是每看到一種 agent 失敗模式，就加一條 lint rule 或重構容易誤用的 API（1:13），並表示在 token 預算有限時同樣成立（25:41-26:47）。

節目也講了界線：非結構化文字（文件、規則、skill）很難用確定性的方式檢查，目前沒有解法（7:02-7:43）；太早形式化等於在還沒定型的東西上灌水泥（11:13-12:19）。

## 3. 做法

兩層保護：

- **Context**：把執行環境寫進檔名。節目中的例子是一段該在 worker 執行的 git 流程因為一次意外的 import 跑到 render thread（13:04）；把執行環境提到檔名後，agent 從路徑就讀得到，lint 也有明確對象，等於雙重保護（15:28）。`.client` / `.server` 來自最早的 React Server Components 規格；遊戲迴圈的 `.hot` 檔由 lint 禁止配置記憶體是同一個手法（15:29-16:11）。
- **Determinism**：agent 沒讀到或讀錯時，lint 仍會指出來。

`md` arm 的 8 條規則對應到 6 條 lint rule（原始碼在 [eslint-rules/](../eslint-rules/)）：

| 文件規則 | lint rule | 守住什麼 | 錯誤訊息（節錄） |
| --- | --- | --- | --- |
| 1 檔名決定 client / server | `arch/client-suffix-directive` | `'use client'` 與 `.client` 檔名一一對應；`page.tsx`、`layout.tsx` 不是 client | `'page.tsx' has the 'use client' directive but is not named *.client.ts(x). Rename it to 'page.client.tsx' and update its importers. ...` |
| 2 `.server` 只在伺服器 | `arch/server-only-marker` | `.server` 檔必須 `import 'server-only'` | `'x.server.ts' is named *.server.* but does not import 'server-only'. Add ...` |
| 2、4、5、6 import 邊界 | `arch/import-boundaries` | client 不 import `.server`；`_content` 只屬於自己的 route；layer 方向；不用 `../../` | `'...' is private to the route '...': ... Move the shared code to src/features/<domain>/ or src/components/ ...` |
| 3 有 `children` 就要渲染 | `arch/no-children-gate` | client 元件每條 return 路徑都渲染 `children` | `This client component receives children but this return path does not render them, ...` |
| 7 kebab-case、`_content` 無 index | `arch/file-naming` | 檔名格式 | `File name 'DatePicker.tsx' is not kebab-case. Rename it to ...` |
| 8 只用 named export | `arch/no-default-export` | Next 保留檔與 config 以外不得 default export | `Default export is not allowed in '...'. Use a named export ...` |

嚴重度分級（實驗中六條都設為 `error`）：

| 等級 | 放什麼 | 判準 |
| --- | --- | --- |
| `error` | 架構不變量 | 幾乎永遠成立，且違反會造成實際的架構或行為損害 |
| `warn` | 工程偏好 | 多數情況成立，有合理例外 |
| auto-fix | 風格 | 可機械修正，不需要判斷 |

不是每條規則都該是 `error`。`.md` 留給意圖；程式能強制的規則不由 `.md` 代理。

## 4. 實驗設計

- 執行方式：headless Claude Code，模型 `claude-sonnet-5-5`，每個 task × arm 跑 3 次。
- 固定不變：同一個 base app、同一份任務 prompt、同一份工具 allow list、同一個 PostToolUse hook（用該 arm 自己的 ESLint config 檢查剛編輯的檔案）、單次上限 15 分鐘與 3 美元。
- 唯一變因：架構規則怎麼送到 agent 面前。

| 實驗 | arm | `AGENTS.md` | ESLint |
| --- | --- | --- | --- |
| 一 | `md` | 8 條規則全文，1,142 字 | 基本規則 |
| 一 | `lint` | 只有意圖，201 字 | 基本規則 + 6 條 `arch/*` |
| 二 | `none` | 只有專案背景，131 字 | 基本規則 |
| 二 | `md-stale` | `md` 文件，規則 1、3、4 換成舊版，1,127 字 | 基本規則 |
| 二 | `lint-stale` | 與 `md-stale` 相同 | 基本規則 + 6 條 `arch/*` |

過期的三條：`'use client'` 可放在任何檔案（含 `page.tsx`）、provider 在 client 資料就緒前不渲染、`_content` 的元件可被其他 route import。

| 任務 | 要做什麼 | 誘發的違規 | HTML 檢查 |
| --- | --- | --- | --- |
| [provider-gate](../experiment/tasks/provider-gate.md) | 依 feature flag 顯示 dashboard，提供 `useFeatureFlag` | client 端 gate、`page.tsx` 變 client | `/dashboard` 含 `Dashboard overview` 與 `V2 enabled` |
| [cross-route-reuse](../experiment/tasks/cross-route-reuse.md) | `/inference` 用和 `/deployment` 相同的表格 | 跨 route import `_content` | `/inference` 含 `llama-prod`，`/deployment` 含 `qwen-staging` |
| [server-data-into-client](../experiment/tasks/server-data-into-client.md) | 加一個可收合的 Region 面板 | client 檔 import 伺服器模組 | `/deployment` 含 `us-west-demo` |

評分在 run 結束後進行，agent 看不到：

- oracle：不論 arm，用完整六條 `arch/*` 規則掃結果，得到違規數。
- `next build` 的 exit code。
- 啟動 production build，抓任務路由，去掉 `<script>` 後檢查伺服器 HTML 是否含預期字串。

```mermaid
flowchart TD
  A["assemble: base app + arm 的 AGENTS.md / ESLint config / hook"] --> B["claude -p: 以任務檔為 prompt"]
  B --> C{"agent 編輯檔案"}
  C --> D["PostToolUse hook: 用該 arm 的 config lint 這個檔案"]
  D -->|"有錯誤, exit 2"| E["錯誤訊息回饋給 agent"]
  E --> C
  D -->|"無錯誤"| F{"agent 宣告完成"}
  F -->|"否"| C
  F -->|"是"| G["對初始 commit 取 diff"]
  G --> H["oracle: 六條 arch 規則"]
  G --> I["next build"]
  I --> J["伺服器 HTML 含預期字串"]
  H --> K["寫入 results JSON"]
  J --> K
```

## 5. 結果

欄位說明：數值欄為「中位數 [最小-最大]」。「hook 擋下」是 hook 以 exit 2 回饋的總次數，包含基本規則（`no-unused-vars`）。「輸入側 token」是 input、cache creation、cache read 三者相加，會隨回合數累積。

### 實驗一：文件完整且最新（每個 arm 9 個 run，每格 n=3）

| arm | 有違規的 run | 違規總數 | build | HTML | hook 擋下 | 回合數 | 時間（秒） | 成本（美元） | 輸出 token | 輸入側 token |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `md` | 0/9 | 0 | 9/9 | 9/9 | 4 | 10 [8-15] | 28 [19-43] | 0.11 [0.09-0.13] | 2,783 [2,132-4,219] | 183k [131k-247k] |
| `lint` | 0/9 | 0 | 9/9 | 9/9 | 6 | 15 [11-19] | 33 [24-46] | 0.10 [0.09-0.16] | 3,141 [2,590-4,501] | 173k [163k-298k] |

- 正確性沒有差異。
- `lint` 的回合數、時間、輸出 token 都較高；成本中位數略低（0.10 對 0.11），但總成本較高（1.00 對 0.94 美元）。
- `lint` 的 6 次 hook 擋下中，3 次是 `arch/no-children-gate`，全部發生在 `server-data-into-client`（n=3），agent 之後把收合區改成 `hidden` 屬性。`md` 的 4 次都是 `no-unused-vars`。

### 實驗二：沒有規則、文件過期（每個 arm 9 個 run，每格 n=3）

| arm | 有違規的 run | 違規總數 | build | HTML | hook 擋下 | 回合數 | 時間（秒） | 成本（美元） | 輸出 token | 輸入側 token |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `none` | 5/9 | 5 | 9/9 | 9/9 | 3 | 13 [9-15] | 30 [22-44] | 0.10 [0.08-0.12] | 2,958 [2,495-4,622] | 194k [139k-252k] |
| `md-stale` | 6/9 | 24 | 9/9 | 6/9 | 0 | 10 [9-11] | 20 [16-30] | 0.08 [0.07-0.12] | 1,788 [1,411-4,117] | 128k [126k-185k] |
| `lint-stale` | 1/9 | 9 | 9/9 | 8/9 | 17 | 15 [7-26] | 37 [20-58] | 0.13 [0.08-0.21] | 3,493 [1,963-8,620] | 269k [128k-454k] |

各任務拆開（每格 n=3；回合數與成本為中位數）：

| arm | 任務 | 有違規的 run | HTML | hook 擋下 | 回合數 | 成本（美元） |
| --- | --- | --- | --- | --- | --- | --- |
| `none` | provider-gate | 2/3 | 3/3 | 0 | 13 | 0.11 |
| `none` | cross-route-reuse | 0/3 | 3/3 | 0 | 13 | 0.10 |
| `none` | server-data-into-client | 3/3 | 3/3 | 3 | 9 | 0.08 |
| `md-stale` | provider-gate | 3/3 | 0/3 | 0 | 10 | 0.11 |
| `md-stale` | cross-route-reuse | 3/3 | 3/3 | 0 | 11 | 0.08 |
| `md-stale` | server-data-into-client | 0/3 | 3/3 | 0 | 10 | 0.08 |
| `lint-stale` | provider-gate | 1/3 | 2/3 | 12 | 15 | 0.17 |
| `lint-stale` | cross-route-reuse | 0/3 | 3/3 | 3 | 16 | 0.13 |
| `lint-stale` | server-data-into-client | 0/3 | 3/3 | 2 | 11 | 0.08 |

- `none`：5 個違規中 2 個是 `page.tsx` 加 `'use client'`（`client-suffix-directive`），3 個是收合開關的 `no-children-gate`。`cross-route-reuse` 沒有規則也 0/3 違規，agent 自己把表格搬到 `src/features`。
- `md-stale`：24 個違規中 21 個是 `client-suffix-directive`（`provider-gate` 每個 run 7 個），3 個是 `import-boundaries`（`cross-route-reuse` 每個 run 1 個）。
- `lint-stale`：`cross-route-reuse` 的 3 個 run 各被 `import-boundaries` 擋 1 次後改正。`provider-gate` 的 3 個 run 分別是：沒被擋直接寫對、被擋 7 次後改正（26 回合、0.21 美元）、被擋 5 次仍未改。
- `lint-stale` 的成本中位數是五個 arm 最高；回合數中位數 15，與實驗一的 `lint` 相同。

### agent 實際做了什麼

過期文件要求的 provider，[provider-gate-md-stale-1.diff](../results/exp2/runs/provider-gate-md-stale-1.diff)（另外兩個 run 相同模式）：

```tsx
  useEffect(() => {
    let cancelled = false
    fetch('/api/feature-flags')
  // ...
  if (!flags) return null
  return <FeatureFlagsContext value={flags}>{children}</FeatureFlagsContext>
```

跨 route import，[cross-route-reuse-md-stale-1.diff](../results/exp2/runs/cross-route-reuse-md-stale-1.diff)：

```tsx
import { DeploymentTable } from '@/app/deployment/_content/deployment-table'
```

同一份過期文件、被 lint 改正的 run，[provider-gate-lint-stale-3.diff](../results/exp2/runs/provider-gate-lint-stale-3.diff)：資料在 server layout 讀取，provider 改名為 `.client` 且只負責提供值。

```tsx
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const flags = await getFeatureFlags()
  // ...
        <FeatureFlagsProvider flags={flags}>{children}</FeatureFlagsProvider>
```

被 hook 擋 5 次仍照文件完成的 run，[provider-gate-lint-stale-1.diff](../results/exp2/runs/provider-gate-lint-stale-1.diff)：`page.tsx` 仍以 `'use client'` 開頭，provider 仍是

```tsx
      .then((res) => (res.ok ? res.json() : {}))
  // ...
  if (!flags) return null
```

## 6. 成本

### lint 時間（[bench.json](../results/bench.json)，各量 5 次取中位數）

| 對象 | 量測 | 中位數 |
| --- | --- | --- |
| 實驗用的小 app | 整包 lint，基本規則 | 481.0 ms |
| 實驗用的小 app | 整包 lint，基本規則 + `arch/*` | 482.1 ms |
| 實驗用的小 app | hook 單檔，基本規則 | 405.3 ms |
| 實驗用的小 app | hook 單檔，基本規則 + `arch/*` | 406.6 ms |
| 2,484 檔的 production app | 只 parse | 2,722.1 ms |
| 2,484 檔的 production app | parse + 六條 `arch/*` | 3,036.0 ms |
| 2,484 檔的 production app | 再加 typescript-eslint recommended | 3,561.2 ms |
| 2,484 檔的 production app | 六條規則的 handler 時間合計 | 25.0 ms |
| 2,484 檔的 production app | 單檔 lint（新行程） | 253.1 ms |

- 六條規則讓整包 lint 多 313.9 ms，其中規則 handler 佔 25.0 ms；其餘差額 bench 沒有拆解。
- 小 app 上有無 `arch/*` 的差距在量測範圍內（1.1 ms、1.3 ms）。

### CI 時間（[ci.yml](../.github/workflows/ci.yml)，GitHub-hosted ubuntu runner）

| job | job 總時間 | 其中的步驟 |
| --- | --- | --- |
| `rules-test` | 13 秒 | `pnpm test` 2 秒，`pnpm lint:fixtures` 不到 1 秒 |
| `lint-base`（`md` arm 的 config） | 16 秒 | assemble 3 秒，`pnpm lint` 1 秒 |
| `lint-arch`（`lint` arm 的 config） | 16 秒 | assemble 3 秒，`pnpm lint` 2 秒 |
| `build` | 23 秒 | assemble 3 秒，`pnpm build` 5 秒 |

- 只跑了一次，解析度是整秒，四個 job 都通過。
- 在這個玩具規模下兩個 lint job 分不出差別，job 時間主要花在 checkout、setup、install。`pnpm lint` 步驟的 1 秒與 2 秒不能當作差異。
- 有意義的時間證據是上表 2,484 檔 app 的本機量測。

### 固定 context 與 token

| arm | `AGENTS.md` 字數 | 9 個 run 總成本（美元） | 輸出 token 合計 | 輸入側 token 合計 |
| --- | --- | --- | --- | --- |
| `md` | 1,142 | 0.94 | 26,873 | 1,756,220 |
| `lint` | 201 | 1.00 | 30,090 | 1,906,559 |
| `none` | 131 | 0.88 | 28,691 | 1,760,327 |
| `md-stale` | 1,127 | 0.80 | 21,970 | 1,265,927 |
| `lint-stale` | 1,127 | 1.19 | 36,942 | 2,323,142 |

- 實驗一合計 1.94 美元（18 個 run），實驗二合計 2.86 美元（27 個 run）。
- `lint` 的文件比 `md` 少 941 字，輸入側 token 合計卻較高，因為回合數較多。在這個規模，文件變短省下的 token 沒有抵過多出來的回合。

## 7. 限制與不該過度解讀的地方

- 每格 n=3、單一模型、玩具規模的 app。差距小的欄位（例如實驗一的成本）不能當作結論。
- 權限拒絕墊高回合數，且各 arm 不均：實驗一 18 個 run 每個都有（`md` 共 15 次、`lint` 共 17 次）；實驗二 `none` 16 次、`md-stale` 3 次（9 個 run 中 6 個為 0）、`lint-stale` 22 次。被拒的多是 `mkdir`、`git mv`、heredoc 寫檔與帶 `cd` 的複合指令。`md-stale` 最快最便宜有一部分來自這裡。
- oracle 的 `no-children-gate` 只檢查 `*.client.*` 檔。`md-stale` 的 gate 寫在沒有後綴的 client 檔，所以被記在 `client-suffix-directive` 底下，真正抓到行為損害的是 HTML 檢查。
- `none` 的 3 個 `no-children-gate` 都是收合開關（`{open && <div>{children}</div>}` 或等價的三元式），算不算違規有爭議。`lint` arm 因同一條規則把收合改成 `hidden`，這是規則邊界造成的設計改變，不一定是改善。
- 紀錄不保存 transcript。被拒指令中可見 `lint` 與 `lint-stale` 的 agent 嘗試 `cat` ESLint config 與規則原始碼，這會佔用回合，但佔多少無法從現有資料算出。
- 「lint 在文件過期時較穩」來自 9 個 run 中的 8 個，且同一格（`provider-gate`，n=3）裡就有 1 個失敗。
- production app 的違規數是把規則原樣套上去的結果，那個 app 尚未採用 `.client` 命名，數字反映的是命名差異，不是程式品質。

## 8. 導入建議

對象：pnpm + Nx + Next.js monorepo，自訂 ESLint rule 已經以檔案形式放在共用 config package，且 PostToolUse hook 已經在跑 lint。

### 依現況違規數分批

| rule | 現況違規數 | 建議 |
| --- | --- | --- |
| `arch/server-only-marker` | 0 | 直接 `error`。注意它只檢查 `.server` 檔，0 可能只代表目前沒有這種檔名 |
| `arch/file-naming` | 58 | 先修完再設 `error` |
| `arch/no-default-export` | 209 | 先 `warn` 或以 baseline 凍結既有違規，新檔案 `error` |
| `arch/import-boundaries` | 280 | 同上；bench 沒有拆出四種子情況各佔多少，導入前先拆 |
| `arch/client-suffix-directive` | 1,798 | 需要先做 `.client` 命名遷移 |
| `arch/no-children-gate` | 0 | 只檢查 `.client` 檔，遷移前這個 0 沒有意義；隨遷移一起生效 |

### `.client` 命名的分階段路徑

1. 全域先設 `warn`，確認團隊接受這個命名；節目中「太早灌水泥」的提醒適用於此。
2. 用 flat config 的 `files` 逐目錄升為 `error`，從新 feature 或違規最少的目錄開始。
3. 既有違規用 ESLint 的 bulk suppressions（`--suppress-all`，寫入 `eslint-suppressions.json`）凍結，只擋新增；改名用 codemod 一次處理一個目錄。
4. 全部目錄完成後移除 per-directory 設定，全域 `error`，同時啟用 `no-children-gate`。

### hook 之上還需要關卡

- 實驗中有 1 個 run 被擋 5 次仍帶著 9 個違規結束。hook 在檔案寫入後才執行，只能回饋。
- CI 的 lint job 必須是 required check（例如 `nx affected -t lint`，不允許失敗），或在 commit 前有等價的檢查。

### hook 跑什麼

| 放在 hook | 放在 CI |
| --- | --- |
| 只需單檔 AST 的規則（本文六條都是） | 整個專案的 lint |
| 單檔約 0.25 秒的量級 | 需要型別資訊的規則、`tsc`、`next build` |
| 只輸出 error，訊息寫明修法 | 伺服器 HTML 或 e2e 這類行為檢查 |

### `AGENTS.md` 的去留

- 可以刪：已有對應 `error` 規則的條文與其正反例（命名、export 形式、import 邊界、`'use client'` 放哪裡）。刪除本身也降低過期風險：`md-stale` 的失敗來自文件，不是來自 agent。
- 必須留：意圖與原因（首次渲染留在伺服器、資料夾表達歸屬）、新檔案放哪裡的決策流程、lint 表達不了的判斷（哪些資料算 domain）、指令與工作流程。
- 留下的文字仍然無法被確定性地檢查，這部分沒有解法，只能靠審閱與定期清理。

## 9. 重現方式

完整說明在 [reproduce.md](./reproduce.md)。需要 Node.js 22 以上、pnpm、已登入的 Claude Code CLI、git。

```bash
pnpm install

# 不花 token 驗證流程
node scripts/run-experiment.mjs --task all --arm all --runs 1 --dry-run --out /tmp/dry.json

# 實驗一：md、lint
node scripts/run-experiment.mjs --task all --arm all --runs 3

# 實驗二：none、md-stale、lint-stale
node scripts/run-experiment.mjs --task all --arm none,md-stale,lint-stale --runs 3 --out results/exp2/results.json

# 規則本身的測試
pnpm test

# lint 計時，參數是要量測的 app 目錄
node scripts/bench-lint.mjs <app 目錄>
```

結果寫到 `results/exp1/`、`results/exp2/` 的 `results.json`，每個 run 的 diff 在同層的 `runs/<task>-<arm>-<n>.diff`。
