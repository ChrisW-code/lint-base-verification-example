# Example 1：Server 和 client 的作用域

從 [src/features/feature-flag/](../src/features/feature-flag/) 看起。

## 意圖

這段邏輯該在 server 跑，就讓它留在 server。常見的失誤是邏輯明明該在 server 做，卻寫進 client 元件，首屏 HTML 變成空的，server render 的好處就沒了。

## 規則

server 的邏輯一定要放在 `.server` 檔，包含 Server Action。client 這一邊不要求檔名：`'use client'` 本身就是標記，`.client` 後綴可加可不加。

| rule | 檢查什麼 |
| --- | --- |
| `arch/runtime-api-suffix` | `next/headers` 與 Server Action（`'use server'`）只能出現在 `*.server.*` 檔；`document`、`window` 只能出現在以 `'use client'` 開頭的檔案 |
| `arch/server-only-marker` | `*.server.*` 檔必須有 `import 'server-only'` |
| `arch/import-boundaries` | client 檔不能 import `.server` 模組，唯一的例外是 Server Action 檔 |
| `arch/client-suffix-directive` | `page.tsx`、`layout.tsx` 不能有 `'use client'`；檔名有 `.client` 的檔案必須有 |
| `arch/no-children-gate` | 收 `children` 的 client 元件不能在某個分支 `return null` |

`next/headers` 另外允許出現在 Next 的 server 入口檔（`page.tsx`、`layout.tsx`、`route.ts` 等）。

## 看哪個檔

兩個頁面要顯示同一個放在 cookie 裡的 feature flag，一個寫對、一個寫錯。

| | 寫對：`/deployment` | 寫錯：`/inference` |
| --- | --- | --- |
| 誰讀 cookie | `flag-provider.server.tsx`，在 server 用 `cookies()` 讀 | `cookie-sync.ts`，沒有標記，用 `document.cookie` 讀 |
| 誰寫 cookie | `set-new-table.server.ts`，一個 Server Action | 沒有 |
| client 怎麼拿到值 | 透過 context，第一次 render 就有 | `flag-gate.client.tsx` 等瀏覽器讀到才畫，之前 `return null` |
| 首屏 HTML | 已經是正確結果 | 空的 |

寫對的那一邊，`new-table-toggle.client.tsx` 按下去只是呼叫 Server Action，自己不碰 cookie。

寫錯的那一邊，問題出在 `cookie-sync.ts` 沒有任何標記：寫的人沒有決定這個值該在 server 還是瀏覽器讀。`arch/runtime-api-suffix` 在檔案用到 `document` 的那一刻就要求決定。首屏需要這個值，就改在 server 讀；真的只在瀏覽器用，就在第一行加 `'use client'`。

## 自己驗證

### 在寫對的檔案上動手

下面兩個 `.server` 檔都沒有 `eslint-disable`。做任何一件事再跑 `pnpm lint`，都會被擋下。

| 動作 | 擋下它的 rule |
| --- | --- |
| 把 `set-new-table.server.ts` 改名成 `set-new-table.ts` | `arch/runtime-api-suffix`（Server Action 不在 `.server` 檔） |
| 刪掉 `flag-provider.server.tsx` 的 `import 'server-only'` | `arch/server-only-marker` |
| 在 `flag-provider.server.tsx` 裡讀 `document.cookie` | `arch/runtime-api-suffix` |
| 從 `flag-context.client.tsx` import `flag-provider.server` | `arch/import-boundaries` |

### 打開被壓住的違規

刪掉對應的 `eslint-disable` 註解，再跑 `pnpm lint`。

| demo | 檔案 | rule | 寫錯了什麼 |
| --- | --- | --- | --- |
| 1 | `src/app/inference/page.tsx` | `arch/client-suffix-directive` | `page.tsx` 加了 `'use client'` |
| 3 | `src/features/feature-flag/flag-gate.client.tsx` | `arch/no-children-gate` | cookie 讀到之前 `return null` |
| 7 | `src/features/feature-flag/cookie-sync.ts` | `arch/runtime-api-suffix` | 沒有標記的檔案用了 `document.cookie` |

### 看實際後果

`pnpm build && pnpm start` 之後：

```bash
curl -s -H 'Cookie: flag-new-table=1' localhost:3000/deployment | grep -c 'New table'   # 1：首屏 HTML 就有結果
curl -s -H 'Cookie: flag-new-table=1' localhost:3000/inference | grep -c 'New table'    # 0：首屏是空的
```
