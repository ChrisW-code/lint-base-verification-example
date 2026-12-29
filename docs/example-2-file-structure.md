# Example 2：File structure

從 [src/app/](../src/app/) 看起。

## 意圖

檔案放在哪裡，就決定誰可以用它。某個 route 自己的內部元件不該被別的 route 拿去用。

## 規則

| rule                     | 檢查什麼                                                                      |
| ------------------------ | ----------------------------------------------------------------------------- |
| `arch/import-boundaries` | `app/<route>/_content/` 裡的檔案只能被同一個 route import                     |
| `arch/import-boundaries` | 依賴方向固定：`app` → `features` → `components`；`endpoints` 不 import 前三者 |
| `arch/import-boundaries` | 不能用爬兩層以上的相對路徑（`../../`），改用 `@/`                             |
| `arch/file-naming`       | 檔名一律 kebab-case                                                           |
| `arch/no-default-export` | 元件用 named export，Next 的保留檔（`page.tsx` 等）除外                       |

## 看哪個檔

- [src/app/deployment/_content/status-filter.client.tsx](../src/app/deployment/_content/status-filter.client.tsx) 是 `/deployment` 的內部元件。
- [src/app/inference/\_content/inference-panel.client.tsx](../src/app/inference/_content/inference-panel.client.tsx) 第 6 行跨 route import 了它。
- [src/components/BetaBadge.tsx](../src/components/BetaBadge.tsx) 檔名與 export 方式都不對。

## 自己驗證

刪掉對應的 `oxlint-disable` 註解，再跑 `pnpm lint`。

| demo | 檔案                                                    | rule                     | 寫錯了什麼                        |
| ---- | ------------------------------------------------------- | ------------------------ | --------------------------------- |
| 2    | `src/app/inference/_content/inference-panel.client.tsx` | `arch/import-boundaries` | import 另一個 route 的 `_content` |
| 4    | `src/components/BetaBadge.tsx`                          | `arch/file-naming`       | 檔名不是 kebab-case               |
| 5    | `src/components/BetaBadge.tsx`                          | `arch/no-default-export` | 用了 default export               |

demo 2 的訊息：

```
'@/app/deployment/_content/status-filter.client' is private to the route 'src/app/deployment':
files in a _content folder may only be imported from inside that route's directory.
Move the shared code to src/features/<domain>/ or src/components/ and import it from there in both places
```

訊息直接寫明怎麼修，所以 agent 讀到就能改對。

## 還沒涵蓋

目前只有 `_content` 有「內部」的概念。`features/<domain>/` 裡的檔案誰都可以直接 import，沒有規則區分 feature 的公開入口與內部檔案。
