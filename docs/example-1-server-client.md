# Example 1：Server 和 client 的作用域

> 從 [src/features/feature-flag/](../src/features/feature-flag/) 看起。

某個功能要不要顯示，通常用 feature toggle 來決定。toggle 的值只有一個來源：打 API 問 feature flag 服務。這樣不用重新部署，就能在 runtime 動態調整。

頁面是 SSR render 的，所以我們希望這個判斷在 server 就做完：server 先打 API 確認要不要顯示，把畫面組好，再交給 client 呈現。

沒做好的時候，判斷會落到 client：瀏覽器拿到一個空的畫面，等 JavaScript 載入後才去打 API，拿到結果再畫。使用者會看到畫面閃一下，FCP 也跟著變慢。原本該在 server 組裝好的畫面就沒了，首屏 HTML 是空的。

## 知道該這樣做，不等於它會被做對

邏輯要拆成 server 和 client，這件事我們都很清楚。問題不在懂不懂 SSR，而在這個意圖只存在我們腦中，沒特別去說的話 agent 不會讀懂我們的意圖，而且也沒有東西會檢查。

例如 agent 它拿到的需求通常是「加一個 flag 決定這個功能要不要顯示」，需求裡沒有說這個值該在 server 拿還是在瀏覽器拿。agent 不知道我們在意 FCP，它只要讓功能動起來、不要出錯。於是它寫出這樣的 code：

```tsx
'use client'

export function FlagGate({ children }) {
  const [flags, setFlags] = useState()

  useEffect(() => {
    fetch('/api/feature-flags')
      .then((response) => response.json())
      .then(setFlags)
  }, [])

  if (!flags) return null

  return children
}
```

這段 code 不會報錯，型別檢查會過，畫面最後也是對的。只是 server 那一次 render 什麼都沒畫，server render 等於沒用上。review 也很難發現，因為沒有任何東西壞掉。

所以光是「我們知道」不夠，意圖要能被檢查。做法是兩步：

1. **透過 extension 檢查。** 明確只在 server 執行的檔案，檔名加上 `.server`。打開檔案之前，就知道它該在哪裡跑。
2. **用 lint rule 檢查內容有沒有照檔名寫。** `*.server.*` 的檔案只能被 server import，client 不該用；包著 `children` 的 client 元件，不能等資料回來才畫。

有了這兩步，上面那段 code 過不了 lint：它在資料回來之前 `return null`，把整個畫面擋在 client。錯誤訊息會告訴 agent 改成在 server 拿資料，再往下傳。

這個 repo 在每次編輯檔案後都會自動跑 lint，所以 agent 寫錯的當下就會收到訊息，不必等人 review 才發現。

## 規則

第 1 步只管 server 這一邊：server 的邏輯一定要放在 `.server` 檔，包含 Server Action。client 這一邊不要求檔名，`'use client'` 本身就是標記，`.client` 後綴可加可不加。

第 2 步由下面五條 rule 負責：

| rule                           | 檢查什麼                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `arch/import-boundaries`       | 只有 `*.server.*` 檔和 Next 的 server 入口檔能 import `.server` 模組；client 檔唯一能 import 的是 Server Action 檔                       |
| `arch/server-only-marker`      | `*.server.*` 檔必須有 `import 'server-only'`                                                                                             |
| `arch/no-children-gate`        | 收 `children` 的 client 元件不能在某個分支 `return null`                                                                                 |
| `arch/runtime-api-suffix`      | `next/headers` 與 Server Action（`'use server'`）只能出現在 `*.server.*` 檔；`document`、`window` 只能出現在以 `'use client'` 開頭的檔案 |
| `arch/client-suffix-directive` | `page.tsx`、`layout.tsx` 不能有 `'use client'`；檔名有 `.client` 的檔案必須有                                                            |

Next 的 server 入口檔是 `page.tsx`、`layout.tsx`、`route.ts` 這些，它們不用改名就能 import `.server` 模組。

## 看哪個檔

feature flag 服務由 [src/endpoints/feature-flag.server.ts](../src/endpoints/feature-flag.server.ts) 代表。這個 repo 沒有真的後端，它把值放在記憶體裡；真實專案會在這裡打 API。

兩個頁面要顯示同一個 feature flag，一個寫對、一個寫錯。

|                   | 寫對：`/deployment`                               | 寫錯：`/inference`                                                   |
| ----------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| 誰拿 flag         | `flag-provider.server.tsx`，在 server render 時拿 | `flag-gate.client.tsx`，瀏覽器載入後才 `fetch('/api/feature-flags')` |
| client 怎麼拿到值 | 透過 context，第一次 render 就有                  | 等 fetch 回來才畫，之前 `return null`                                |
| 誰改 flag         | `set-new-table.server.ts`，一個 Server Action     | 沒有                                                                 |
| 首屏 HTML         | 已經是正確結果                                    | 空的                                                                 |

寫對的那一邊，`new-table-toggle.client.tsx` 按下去只是呼叫 Server Action。Server Action 改完值之後呼叫 `refresh()`，server 重新 render 這一頁，client 不用自己再去拿一次。

寫錯的那一邊有兩個問題：

- **`flag-gate.client.tsx`** 就是前面那段 agent 會寫出來的 code。`arch/no-children-gate` 擋的就是這件事。
- **`inference-flag-provider.tsx`** 的內容和寫對的 provider 一樣，都在 server 拿 flag，只是檔名沒有 `.server`，也沒有 `import 'server-only'`。code 本身跑得動，但沒有任何東西說明它只能在 server 跑，之後 client 檔 import 它也不會有人擋。`arch/import-boundaries` 會要求把它改名成 `inference-flag-provider.server.tsx`；改名之後，`arch/server-only-marker` 接著要求補上 `import 'server-only'`，client 檔也就不能 import 它了。

## 自己驗證

### 在寫對的檔案上動手

下面的 `.server` 檔都沒有 `oxlint-disable`。做任何一件事再跑 `pnpm lint`，都會被擋下。

| 動作                                                       | 擋下它的 rule                                                    |
| ---------------------------------------------------------- | ---------------------------------------------------------------- |
| 把 `flag-provider.server.tsx` 改名成 `flag-provider.tsx`   | `arch/import-boundaries`（沒標 `.server` 卻 import server 模組） |
| 刪掉 `flag-provider.server.tsx` 的 `import 'server-only'`  | `arch/server-only-marker`                                        |
| 從 `flag-context.client.tsx` import `flag-provider.server` | `arch/import-boundaries`                                         |
| 把 `set-new-table.server.ts` 改名成 `set-new-table.ts`     | `arch/runtime-api-suffix`（Server Action 不在 `.server` 檔）     |
| 在 `flag-provider.server.tsx` 裡用 `window.location`       | `arch/runtime-api-suffix`                                        |

### 打開被壓住的違規

刪掉對應的 `oxlint-disable` 註解，再跑 `pnpm lint`。

| demo | 檔案                                                    | rule                     | 寫錯了什麼                          |
| ---- | ------------------------------------------------------- | ------------------------ | ----------------------------------- |
| 1    | `src/features/feature-flag/inference-flag-provider.tsx` | `arch/import-boundaries` | server 的 provider 沒有標 `.server` |
| 3    | `src/features/feature-flag/flag-gate.client.tsx`        | `arch/no-children-gate`  | flag 拿到之前 `return null`         |

### 看實際後果

`pnpm build && pnpm start` 之後：

```bash
curl -s localhost:3000/deployment | grep -c 'New table'   # 1：首屏 HTML 就有結果
curl -s localhost:3000/inference | grep -c 'New table'    # 0：首屏是空的
```
