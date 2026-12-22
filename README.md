# lint-base-verification-example

給 coding agent 的架構規則，不寫成一條一條的 markdown，改寫成 lint rule。這個 repo 是一個九個檔案的 Next.js 16 app，用來示範這件事。

- [AGENTS.md](AGENTS.md) 只有 201 字，只寫意圖。
- 原本要寫成文字的 8 條規則（[docs/rules-as-markdown.md](docs/rules-as-markdown.md)，1,142 字）由 [eslint-rules/](eslint-rules/) 的六條規則強制。
- 每條錯誤訊息都寫明怎麼修，agent 讀訊息就能改對。

## Demo

app 有兩個頁面。`/deployment` 照規則寫；`/inference` 故意寫錯七個地方，每一處都用 `eslint-disable` 壓住，所以 `pnpm lint` 是綠的。

```bash
pnpm install
pnpm lint        # 0 個 error
pnpm lint:demo   # 無視所有 eslint-disable：8 個 error，六條規則都出現
```

要一條一條看，就刪掉對應的那行 `eslint-disable` 註解（搜尋 `demo`），再跑 `pnpm lint`：

| # | 檔案 | rule | 寫錯了什麼 |
| --- | --- | --- | --- |
| 1 | `src/app/inference/page.tsx` | `arch/client-suffix-directive` | `page.tsx` 加了 `'use client'` |
| 2 | `src/app/inference/page.tsx` | `arch/import-boundaries` | import 另一個 route 的 `_content` |
| 3 | `src/components/ready-gate.client.tsx` | `arch/no-children-gate` | client 資料就緒前 `return null` |
| 4 | `src/components/RegionBadge.tsx` | `arch/file-naming` | 檔名不是 kebab-case |
| 5 | `src/components/RegionBadge.tsx` | `arch/no-default-export` | 用了 default export |
| 6 | `src/endpoints/region.server.ts` | `arch/server-only-marker` | `.server` 檔沒有 `import 'server-only'` |
| 7 | `src/components/ready-gate.client.tsx` | `arch/import-boundaries` | `.client` 檔 import `.server` 模組 |

demo 6 和 7 是一組：`.server` 檔少了 `server-only`，所以 client 檔 import 它時 build 不會擋，伺服器端的程式碼就這樣進了瀏覽器的 bundle。把 demo 6 修好（加上 `import 'server-only'`）之後 build 會失敗；lint 則在編輯當下就指出 demo 7，並說明該怎麼改。

這些錯誤在執行時看得到後果。`pnpm build && pnpm start` 之後：

```bash
curl -s localhost:3000/deployment | grep -c qwen-staging   # 1：資料在伺服器回傳的 HTML 裡
curl -s localhost:3000/inference | grep -c llama-prod      # 0：整頁被 ReadyGate 擋住，首屏是空的
```

用 agent 示範：在這個資料夾開 Claude Code，請它改任何一個檔案。每次編輯後 [.claude/hooks/lint-edited-file.mjs](.claude/hooks/lint-edited-file.mjs) 會 lint 那個檔案，有 error 就把訊息回給 agent。

## 目錄

```
src/
  app/deployment/      照規則寫的頁面
  app/inference/       故意寫錯的頁面（demo 1、2）
  components/          page-header、ready-gate（demo 3、7）、RegionBadge（demo 4、5）
  endpoints/           deployment.server、region.server（demo 6）
eslint.config.mjs      基本規則 + 六條 arch/* 規則
eslint-rules/          六條規則的實作，每條旁邊是它的測試（pnpm test）
.claude/               編輯後 lint 該檔的 hook
AGENTS.md              給 agent 的意圖
docs/                  文章、規則的 markdown 版本、lint 耗時資料
```

完整說明與導入建議在 [docs/lint-base-verification.md](docs/lint-base-verification.md)。
