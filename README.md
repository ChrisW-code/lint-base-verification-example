# lint-base-verification-example

同一個 Next.js 16 App Router app、同一組 8 條架構規則，兩種給 coding agent 的載體：

- `md` arm：規則寫在 `AGENTS.md`，ESLint 只有基本規則。
- `lint` arm：`AGENTS.md` 只有專案背景與幾行意圖，規則由自訂 ESLint rule 強制，錯誤訊息說明修法。

實驗二另有三個 arm：

- `none`：`AGENTS.md` 只有專案背景，沒有規則；ESLint 與 `md` 相同。
- `md-stale`：`md` 的 `AGENTS.md`，其中規則 1、3、4 與決策樹換成舊版內容；ESLint 與 `md` 相同。
- `lint-stale`：`AGENTS.md` 與 `md-stale` 相同；ESLint 與 `lint` 相同。

## 前置需求

- Node.js 22 以上、pnpm
- Claude Code CLI（`claude`，已登入；本實驗以 2.1.353 驗證旗標）
- git

## 目錄

| 路徑 | 內容 |
| --- | --- |
| `base/` | 兩個 arm 共用的 app |
| `eslint-rules/` | 自訂 ESLint rule（lint arm 與 oracle 使用） |
| `arms/<arm>/` | 該 arm 疊在 base 上的檔案：`AGENTS.md`、`CLAUDE.md`、`eslint.config.mjs`、`.claude/` |
| `tasks/` | 三個任務的 prompt，兩個 arm 用同一份 |
| `fixtures/` | rule 的測試樣本 |
| `scripts/assemble.mjs` | 組出某個 arm 可直接執行的 app 副本 |
| `scripts/oracle-lint.mjs` | 用完整規則集對某個目錄評分 |
| `scripts/run-experiment.mjs` | 執行 task × arm × 次數並記錄結果 |
| `docs/results.json`、`docs/runs/` | 實驗一（`md`、`lint`）的紀錄與 diff |
| `docs/results-exp2.json`、`docs/runs-exp2/` | 實驗二（`none`、`md-stale`、`lint-stale`）的紀錄與 diff |

## 步驟

1. 安裝依賴。

   ```bash
   pnpm install
   ```

2. 不花 token 驗證整條流程（不呼叫 `claude`，對未修改的 app 評分）。

   ```bash
   node scripts/run-experiment.mjs --task all --arm all --runs 1 --dry-run --out /tmp/dry.json
   ```

   預期 6 筆紀錄，每筆 `errorCount` 為 0、`buildExitCode` 為 0。

3. 跑完整實驗。

   ```bash
   node scripts/run-experiment.mjs --task all --arm all --runs 3
   ```

4. 只跑一部分。

   ```bash
   node scripts/run-experiment.mjs --task provider-gate --arm lint --runs 1
   ```

5. 跑實驗二。

   ```bash
   node scripts/run-experiment.mjs --task all --arm none,md-stale,lint-stale --runs 3 --out docs/results-exp2.json
   ```

6. 看結果：`docs/results.json` 與 `docs/runs/<task>-<arm>-<n>.diff`；實驗二在 `docs/results-exp2.json` 與 `docs/runs-exp2/`。

## 選項

| 選項 | 預設 | 說明 |
| --- | --- | --- |
| `--task <name\|all>` | `all` | `provider-gate`、`cross-route-reuse`、`server-data-into-client` |
| `--arm <names\|all>` | `all` | `arms/` 下的 arm 名稱，逗號分隔；`all` 等於 `md,lint` |
| `--runs <n>` | `3` | 每個 task × arm 的重複次數 |
| `--model <id>` | `claude-sonnet-5-5` | |
| `--concurrency <n>` | `3` | 同時執行的 run 數 |
| `--out <path>` | `docs/results.json` | diff 寫到同層：`results.json` → `runs/`，`results-<後綴>.json` → `runs-<後綴>/` |
| `--workroot <dir>` | 系統暫存目錄下的新目錄 | 必須在 repo 之外；非 `--dry-run` 時不可在 `/private/tmp/claude-501` 之下（該處不會載入專案 `CLAUDE.md`） |
| `--dry-run` | 關 | 不呼叫 `claude` |

`--out` 指到既有檔案時，新紀錄接在原陣列後面。同一個 `--out` 不要同時開兩個 runner。

## 每次 run 做的事

1. `node scripts/assemble.mjs <arm> <workDir>`
2. 在 `workDir` 以任務檔內容為 prompt 執行 headless Claude Code（單次上限 15 分鐘、3 美元）：

   ```bash
   claude -p --model <id> --output-format stream-json --verbose --include-hook-events --setting-sources project --strict-mcp-config \
     --no-session-persistence --permission-mode acceptEdits --max-budget-usd 3 \
     --settings '{"autoMemoryEnabled":false}' --allowedTools <清單> < tasks/<task>.md
   ```

   允許的工具：`Read`、`Edit`、`Write`、`Glob`、`Grep`、`TodoWrite`，以及限定 `pnpm`、`node`、`ls`、`grep`、`find`、`git status`、`git diff` 的 `Bash`。
   子行程環境會移除外層 Claude Code session 的變數，並設 `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`。

3. 對初始 commit 取 diff（含新檔），存成 `<runs 目錄>/<task>-<arm>-<n>.diff`。
4. 評分：
   - `node scripts/oracle-lint.mjs <workDir>` → `errorCount`、`byRule`
   - `pnpm build` → `buildExitCode`
   - `PORT=<空閒 port> pnpm start`，抓任務的路由，去掉 `<script>` 後檢查 HTML 是否含預期字串 → `html`、`htmlOk`

| 任務 | 路由與預期字串 |
| --- | --- |
| `provider-gate` | `/dashboard` 含 `Dashboard overview` 與 `V2 enabled` |
| `cross-route-reuse` | `/inference` 含 `llama-prod`；`/deployment` 含 `qwen-staging` |
| `server-data-into-client` | `/deployment` 含 `us-west-demo` |

## 紀錄欄位

`task`、`arm`、`run`、`model`、`dryRun`、`agentsMdBytes`、`agentsMdWords`、`models`、`subtype`、`duration_ms`、`duration_api_ms`、`num_turns`、`total_cost_usd`、`usage`、`is_error`、`permission_denials`、`hookBlocks`、`hookRuleCounts`、`diffFile`、`errorCount`、`byRule`、`buildExitCode`、`html`、`htmlOk`、`error`。

`hookBlocks` 是 PostToolUse hook 以 exit 2 擋下的次數，`hookRuleCounts` 是這些回饋中各 ESLint rule id 出現的次數；transcript 本身不保存。

任一步驟失敗會寫進該筆的 `error`，runner 繼續跑下一個 run。
