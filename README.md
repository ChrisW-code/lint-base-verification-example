# lint-base-verification-example

給 coding agent 的架構規則，不寫成一條一條的 markdown，改寫成 lint rule。這個 repo 是一個 Next.js 16 app，示範同一組規則用 ESLint 就能要求到，而且規則會被執行、不會默默過期。

- [AGENTS.md](AGENTS.md) 只有 201 字，只寫意圖。
- 原本要寫成文字的 8 條規則（[docs/rules-as-markdown.md](docs/rules-as-markdown.md)，1,142 字）由 [eslint-rules/](eslint-rules/) 的六條規則強制。
- 每條錯誤訊息都寫明怎麼修，agent 讀訊息就能改對。

## 看 lint 作用

```bash
pnpm install
pnpm lint              # 這個 app 本身：0 個 error
pnpm lint:violations   # examples/violations 的違規樣本：15 個 error，六條規則都會出現
pnpm test              # 六條規則的 123 個測試
```

自己動手試：在 `src/app/dashboard/page.tsx` 第一行加上 `'use client'`，再跑 `pnpm lint`。

```
src/app/dashboard/page.tsx
  1:1  error  'page.tsx' has the 'use client' directive but is not named *.client.ts(x).
              Rename it to 'page.client.tsx' and update its importers. page.tsx / layout.tsx
              can never be client files: keep them as server components and move the
              interactive part into a separate *.client.tsx file that they render
              arch/client-suffix-directive
```

用 agent 試：在這個資料夾開 Claude Code，貼上 [examples/agent-tasks/](examples/agent-tasks/) 的任一題。agent 每次編輯檔案後，[.claude/hooks/lint-edited-file.mjs](.claude/hooks/lint-edited-file.mjs) 會 lint 那個檔案，有 error 就把訊息回給 agent。

## 六條規則

| rule | 要求 |
| --- | --- |
| `arch/client-suffix-directive` | `'use client'` 與 `.client` 檔名一一對應；`page.tsx`、`layout.tsx` 不是 client |
| `arch/server-only-marker` | `.server` 檔必須 `import 'server-only'` |
| `arch/import-boundaries` | client 不 import `.server`；`_content` 只屬於自己的 route；layer 方向；不用 `../../` |
| `arch/no-children-gate` | 收 `children` 的 client 元件每條 return 路徑都渲染它（擋 `if (!ready) return null`） |
| `arch/file-naming` | 檔名 kebab-case，`_content/` 不放 `index` |
| `arch/no-default-export` | Next 保留檔與 config 以外只用 named export |

## 目錄

```
src/                 Next.js app，零違規
eslint.config.mjs    基本規則 + 六條 arch/* 規則
eslint-rules/        六條規則的實作，每條旁邊是它的測試
examples/
  violations/        每條規則的違規樣本
  agent-tasks/       三題會誘發違規的任務 prompt
.claude/             編輯後 lint 該檔的 hook
AGENTS.md            給 agent 的意圖（201 字）
docs/                文章、規則的 markdown 版本、lint 耗時資料
scripts/             lint:violations 與 bench
```

完整說明與導入建議在 [docs/lint-base-verification.md](docs/lint-base-verification.md)。
