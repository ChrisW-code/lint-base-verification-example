# Example 1：Server 和 client 的作用域

> 從 [src/features/feature-flag/](../src/features/feature-flag/) 看起。

某個功能要不要顯示，通常用 feature toggle 來決定。為了讓 toggle 能在 runtime 動態調整，它的值有兩個來源：

- **server 的設定**：這個功能預設開還是關，由 server 打 API 取得。
- **runtime 的 override**：不用重新部署就能改，例如寫在 cookie 裡，讓某個人先打開新功能。

頁面是 SSR render 的，所以這兩個來源要在 server 就合併成一個結果。理想的做法是 server 先確認要不要顯示，把畫面組好，再交給 client 呈現。判斷只有這一份，server 畫出來的和瀏覽器最後看到的才會一致。

沒做好的時候會變成這樣：這段由 server 判斷的路上混進了只有 client(瀏覽器)才有的東西，例如 `document` 或 `window`。server render 走到那裡拿不到值，甚至直接出錯，只好提早 return，等瀏覽器接手再畫。原本該在 server 組裝好的畫面就沒了，首屏 HTML 是空的。

這個 repo 的範例做了簡化：沒有打 API，只讀 cookie 裡的 override。遇到的是同一個問題。

## 知道該這樣做，不等於它會被做對

邏輯要拆成 server 和 client，這件事我們都很清楚。問題不在懂不懂 SSR，而在這個意圖只存在我們腦中，沒特別去說的話 agent 不會讀懂我們的意圖，而且也沒有東西會檢查。

例如 agent 它拿到的需求通常是「加一個 flag 決定這個功能要不要顯示」，需求裡沒有說這個值該在 server 讀還是在瀏覽器讀。agent 不知道我們在意 FCP，它只要讓功能動起來、不要出錯。於是它寫出這樣的 code：

```ts
if (typeof document === 'undefined') return false
return document.cookie.includes('flag-new-table=1')
```

這段 code 不會報錯，型別檢查會過，畫面最後也是對的。只是 server 那一次 render 什麼都沒拿到，server render 等於沒用上。review 也很難發現，因為沒有任何東西壞掉。

所以光是「我們知道」不夠，意圖要能被檢查。做法是兩步：

1. **透過 extension 檢查。** 明確只在 server 執行的檔案，檔名加上 `.server`。打開檔案之前，就知道它該在哪裡跑。
2. **用 lint rule 檢查內容有沒有照檔名寫。** `*.server.*` 的檔案只能被 server import，client 不該用；瀏覽器才有的 `document`、`window`，只能出現在標了 `'use client'` 的檔案。

有了這兩步，上面那段 code 過不了 lint：它用了 `document`，檔案卻沒有標 `'use client'`。agent 得先決定這個值是 server 的還是瀏覽器的，錯誤訊息會告訴它兩種情況各自怎麼改。

這個 repo 在每次編輯檔案後都會自動跑 lint，所以 agent 寫錯的當下就會收到訊息，不必等人 review 才發現。

## 規則

第 1 步只管 server 這一邊：server 的邏輯一定要放在 `.server` 檔，包含 Server Action。client 這一邊不要求檔名，`'use client'` 本身就是標記，`.client` 後綴可加可不加。

第 2 步由下面五條 rule 負責：

| rule                           | 檢查什麼                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `arch/runtime-api-suffix`      | `next/headers` 與 Server Action（`'use server'`）只能出現在 `*.server.*` 檔；`document`、`window` 只能出現在以 `'use client'` 開頭的檔案 |
| `arch/server-only-marker`      | `*.server.*` 檔必須有 `import 'server-only'`                                                                                             |
| `arch/import-boundaries`       | client 檔不能 import `.server` 模組，唯一的例外是 Server Action 檔                                                                       |
| `arch/client-suffix-directive` | `page.tsx`、`layout.tsx` 不能有 `'use client'`；檔名有 `.client` 的檔案必須有                                                            |
| `arch/no-children-gate`        | 收 `children` 的 client 元件不能在某個分支 `return null`                                                                                 |

`next/headers` 另外允許出現在 Next 的 server 入口檔（`page.tsx`、`layout.tsx`、`route.ts` 等）。

## 看哪個檔

兩個頁面要顯示同一個放在 cookie 裡的 feature flag，一個寫對、一個寫錯。

|                   | 寫對：`/deployment`                                     | 寫錯：`/inference`                                          |
| ----------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| 誰讀 cookie       | `flag-provider.server.tsx`，在 server 用 `cookies()` 讀 | `cookie-sync.ts`，沒有標記，用 `document.cookie` 讀         |
| 誰寫 cookie       | `set-new-table.server.ts`，一個 Server Action           | 沒有                                                        |
| client 怎麼拿到值 | 透過 context，第一次 render 就有                        | `flag-gate.client.tsx` 等瀏覽器讀到才畫，之前 `return null` |
| 首屏 HTML         | 已經是正確結果                                          | 空的                                                        |

寫對的那一邊，`new-table-toggle.client.tsx` 按下去只是呼叫 Server Action，自己不碰 cookie。

寫錯的那一邊還有一個 `inference-flag-provider.tsx`。它的內容和寫對的 provider 一樣，都在 server 用 `cookies()` 讀 cookie，只是檔名沒有 `.server`，也沒有 `import 'server-only'`。code 本身跑得動，但沒有任何東西說明它只能在 server 跑，之後 client 檔 import 它也不會有人擋。`arch/runtime-api-suffix` 會要求把它改名成 `inference-flag-provider.server.tsx`；改名之後，`arch/server-only-marker` 接著要求補上 `import 'server-only'`，`arch/import-boundaries` 開始擋 client 檔 import 它。

`cookie-sync.ts` 則是前面那段 agent 會寫出來的 code。它沒有任何標記，代表沒有人決定過這個值該在 server 還是瀏覽器讀。`arch/runtime-api-suffix` 擋的就是這件事，改法有兩種：首屏需要這個值，就改在 server 讀；真的只在瀏覽器用，就在第一行加 `'use client'`。

## 自己驗證

### 在寫對的檔案上動手

下面兩個 `.server` 檔都沒有 `oxlint-disable`。做任何一件事再跑 `pnpm lint`，都會被擋下。

| 動作                                                       | 擋下它的 rule                                                |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| 把 `set-new-table.server.ts` 改名成 `set-new-table.ts`     | `arch/runtime-api-suffix`（Server Action 不在 `.server` 檔） |
| 刪掉 `flag-provider.server.tsx` 的 `import 'server-only'`  | `arch/server-only-marker`                                    |
| 在 `flag-provider.server.tsx` 裡讀 `document.cookie`       | `arch/runtime-api-suffix`                                    |
| 從 `flag-context.client.tsx` import `flag-provider.server` | `arch/import-boundaries`                                     |

### 打開被壓住的違規

刪掉對應的 `oxlint-disable` 註解，再跑 `pnpm lint`。

| demo | 檔案                                                    | rule                      | 寫錯了什麼                           |
| ---- | ------------------------------------------------------- | ------------------------- | ------------------------------------ |
| 1    | `src/features/feature-flag/inference-flag-provider.tsx` | `arch/runtime-api-suffix` | server 的 provider 沒有標 `.server`  |
| 3    | `src/features/feature-flag/flag-gate.client.tsx`        | `arch/no-children-gate`   | cookie 讀到之前 `return null`        |
| 7    | `src/features/feature-flag/cookie-sync.ts`              | `arch/runtime-api-suffix` | 沒有標記的檔案用了 `document.cookie` |

### 看實際後果

`pnpm build && pnpm start` 之後：

```bash
curl -s -H 'Cookie: flag-new-table=1' localhost:3000/deployment | grep -c 'New table'   # 1：首屏 HTML 就有結果
curl -s -H 'Cookie: flag-new-table=1' localhost:3000/inference | grep -c 'New table'    # 0：首屏是空的
```
