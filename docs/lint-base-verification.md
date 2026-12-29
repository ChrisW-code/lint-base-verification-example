# 把架構規則從 markdown 搬到 lint

這個 repo 是一個小型 Next.js 16 app，示範一件事：給 coding agent 的架構規則，可以用 lint rule 來要求，不必一條一條寫進 `AGENTS.md`。

寫在文件裡的規則有兩個問題。agent 可能沒讀到或讀錯，而且沒有東西會檢查它有沒有照做。lint 不一樣：寫錯的當下就會報錯，錯誤訊息直接說明怎麼改。

做法都是同一套：

1. 把意圖寫在看得到的地方，也就是檔名和資料夾位置。
2. 用 lint rule 檢查內容有沒有照著寫。

下面是這個 repo 用這套做法保護的三件事。

## 1. `.server` 的 code 只留在 server

想保護的是 server render。該在 server 拿的資料如果落到 client 才拿，server 那一次 render 就白費了：首屏 HTML 是空的，畫面會閃一下，FCP 也變慢。

做法是把只在 server 執行的檔案命名為 `*.server.*`，再由規則限制它能出現在哪裡：

| rule                           | 檢查什麼                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `arch/import-boundaries`       | 只有 `*.server.*` 檔和 Next 的 server 入口檔能 import `.server` 模組；client 檔只能 import Server Action |
| `arch/server-only-marker`      | `*.server.*` 檔必須有 `import 'server-only'`                                                             |
| `arch/runtime-api-suffix`      | `next/headers` 與 Server Action 只能出現在 `*.server.*` 檔；`document`、`window` 只能出現在 client 檔    |
| `arch/no-children-gate`        | 收 `children` 的 client 元件不能等資料回來才畫                                                           |
| `arch/client-suffix-directive` | `page.tsx`、`layout.tsx` 不能有 `'use client'`                                                           |

範例是一個 feature toggle：值只從 API 來，寫對的頁面在 server 判斷完，寫錯的頁面等瀏覽器載入後才去拿。

詳細說明：[Example 1：Server 和 client 的作用域](./example-1-server-client.md)

## 2. 檔案架構由 lint 保護，不用寫範例文檔

想保護的是「檔案放在哪裡，就決定誰可以用它」。這類規範通常寫成一份文件，附上一堆正確和錯誤的範例，再期待每個人和每個 agent 都讀過。

這個 repo 把同一組規範寫成 lint rule：

| rule                     | 檢查什麼                                                                      |
| ------------------------ | ----------------------------------------------------------------------------- |
| `arch/import-boundaries` | `app/<route>/_content/` 裡的檔案只能被同一個 route import                     |
| `arch/import-boundaries` | 依賴方向固定：`app` → `features` → `components`；`endpoints` 不 import 前三者 |
| `arch/import-boundaries` | 不能用爬兩層以上的相對路徑（`../../`），改用 `@/`                             |
| `arch/file-naming`       | 檔名一律 kebab-case                                                           |
| `arch/no-default-export` | 元件用 named export，Next 的保留檔（`page.tsx` 等）除外                       |

文件因此可以變短。[rules-as-markdown.md](./rules-as-markdown.md) 是不用 lint 時 `AGENTS.md` 要寫成的樣子，共 1,213 字；這個 repo 實際的 [AGENTS.md](../AGENTS.md) 只留意圖和資料夾對照，201 字。

留在 `AGENTS.md` 的是 lint 表達不了的東西：為什麼要這樣分、新檔案該放哪裡。

詳細說明：[Example 2：File structure](./example-2-file-structure.md)

## 3. 特別標注的檔案，禁止特定寫法

想保護的是每一幀都會執行的 code。這種 code 裡每次都建新物件，垃圾回收就會頻繁發生，畫面跟著卡。

做法是用檔名後綴把這類檔案標出來，再由規則禁止特定寫法。這個 repo 的後綴是 `.hot`：

| rule                   | 檢查什麼                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| `arch/no-alloc-in-hot` | `*.hot.ts` 檔的函式裡不能建立新物件：物件與陣列字面值、`new`、closure、spread、`.map()` 這類 |

`.hot` 只是一個例子。同樣的手法可以用在任何「這類檔案不准這樣寫」的約定上：先用後綴標出檔案，再寫一條只管這個後綴的規則。

詳細說明：[Example 3：每幀執行的 code 不配置記憶體](./example-3-hot-path.md)

## 規則什麼時候跑

| 時機                 | 機制                                                                               | 作用                        |
| -------------------- | ---------------------------------------------------------------------------------- | --------------------------- |
| agent 每次編輯檔案後 | hook（[lint-edited-file.mjs](../.claude/hooks/lint-edited-file.mjs)）lint 那個檔案 | 有 error 就把訊息回給 agent |
| 開發時               | `pnpm lint`                                                                        | 檢查整個專案                |
| CI                   | [ci.yml](../.github/workflows/ci.yml) 的 `lint` job                                | 擋下沒修掉的違規            |

每條錯誤訊息都寫明該怎麼改，所以 agent 讀到就能改對。訊息只在違規發生時出現，不佔每個 session 固定的 context。

## 看它作用

app 裡故意留了 6 處寫錯的地方，每一處用一行 `oxlint-disable` 註解壓住，註解裡寫著 `demo N: delete this line`。刪掉那一行再跑 `pnpm lint`，就會看到對應的錯誤。每個 demo 的位置寫在三份 example 說明裡。

## 限制

- lint 檢查的是寫法，不是結果。規則通過不代表首屏真的有內容或畫面真的不卡，這些要另外量。
- `features/<domain>/` 裡的檔案誰都能 import，目前沒有規則區分 feature 的公開入口與內部檔案。
- `arch/no-alloc-in-hot` 只看 `.hot` 檔本身，看不到它呼叫的函式裡有沒有建立物件。
- `arch/no-children-gate` 是語法層級的檢查，合理的收合開關（`{open && children}`）也會被擋。

## 自己跑

需要 Node.js 24 以上與 pnpm。

```bash
pnpm install
pnpm lint        # 0 個 error
pnpm test        # 規則的測試
pnpm build
```

規則的原始碼和測試在 [lint-rules/](../lint-rules/)，一條規則一個檔。
