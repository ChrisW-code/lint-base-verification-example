# 從 ESLint 換到 oxlint：before 和 after

規則越加越多，lint 就越慢。這個 repo 把 `pnpm lint` 和每次編輯後的 hook 從 ESLint 換成 [oxlint](https://oxc.rs/docs/guide/usage/linter)，八條 `arch/*` 規則的程式碼原封不動沿用。ESLint 已經從這個 repo 完全移除。

## 結果

在這個 repo（`src/` 下 19 個檔）上，每個指令先暖機 1 次，再跑 5 輪，每輪 15 次取中位數，下表是 5 輪中位數的平均。機器是 Apple M3 Pro，ESLint 9.39.5，oxlint 1.100.0。

| 量測                                | before：ESLint | after：oxlint | 倍數   |
| ----------------------------------- | -------------- | ------------- | ------ |
| 整個專案（`pnpm lint`）             | 566 ms         | 129 ms        | 4.4 倍 |
| 單一檔案（agent 每次編輯後的 hook） | 382 ms         | 100 ms        | 3.8 倍 |

兩邊抓到的問題相同：

|                            | ESLint     | oxlint            |
| -------------------------- | ---------- | ----------------- |
| `pnpm lint`                | 0 個 error | 0 個 error        |
| 拿掉 7 處 disable 註解之後 | 7 個 error | 同樣的 7 個 error |

每一次的原始數據在 [bench-linters.json](./bench-linters.json)。這是一次性的量測，量的 script 沒有留在 repo 裡。

## 時間花在哪裡

oxlint 只跑內建規則時是 63 ms，加上八條 `arch/*` 之後是 129 ms。多出來的 66 ms 是載入 JS plugin 的成本：內建規則是 Rust 寫的，自訂規則仍然是 JavaScript，oxlint 要另外啟動一個 JS runtime 來跑。

這個 repo 很小，所以上面的數字大部分是啟動時間，不是 lint 本身。它適合拿來估 hook 的等待時間，不適合拿來推估大型專案。大型專案上的差距沒有量過。

## 改了什麼

| 項目             | before                                                                                     | after                                                       |
| ---------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| 設定檔           | `eslint.config.mjs`                                                                        | [.oxlintrc.json](../.oxlintrc.json)                         |
| `pnpm lint`      | `eslint src`                                                                               | `oxlint src`                                                |
| `pnpm lint:demo` | `eslint src --no-inline-config`                                                            | 移除                                                        |
| 壓住違規的註解   | `eslint-disable`                                                                           | `oxlint-disable`                                            |
| 編輯後的 hook    | 呼叫 `eslint`                                                                              | 呼叫 `oxlint`                                               |
| 自訂規則         | `eslint-rules/*.mjs`                                                                       | 同一批檔案，資料夾改名為 `lint-rules/`，用 `jsPlugins` 載入 |
| 規則的測試       | ESLint 的 `RuleTester`                                                                     | oxlint 的 `RuleTester`                                      |
| 第三方規則       | `@eslint/js`、`typescript-eslint`、`@next/eslint-plugin-next`、`eslint-plugin-react-hooks` | oxlint 內建的 `typescript`、`nextjs`、`react` plugin        |

設定檔是先用 `npx @oxlint/migrate` 從 `eslint.config.mjs` 轉出來，再手動整理成一層。自訂規則不會被自動搬過去，要自己加一行：

```json
{
  "jsPlugins": ["./lint-rules/index.mjs"]
}
```

`lint-rules/index.mjs` 只多了一行 `export default plugin`，因為 oxlint 讀的是 default export。

## 搬的時候遇到的兩件事

### 1. 報在第 1 行第 0 欄的錯誤，壓不住

三條檢查「整個檔案」的規則（`file-naming`、`client-suffix-directive`、`server-only-marker`）原本把錯誤報在第 1 行第 0 欄。檔案第一行的 `/* eslint-disable ... */` 在 ESLint 壓得住這個位置，在 oxlint 壓不住，因為註解本身也是從第 0 欄開始。

現在改成報在檔案的第一個 statement 上，兩個 linter 的行為就一致了。

### 2. oxlint 沒有 `--no-inline-config`

`pnpm lint:demo` 原本靠這個旗標無視所有 `eslint-disable`，一次印出 7 處故意寫錯的地方。oxlint 沒有對應的旗標，要做到同樣的事得另外寫一支 script。

這個指令因此移除了。要看某條規則怎麼作用，就手動刪掉那一行註解再跑 `pnpm lint`。

oxlint 認得 `eslint-disable`，不改也能用。這個 repo 還是全部換成了 `oxlint-disable`，讓註解寫的就是實際在跑的 linter。

## 測試也改用 oxlint

規則的 152 個測試原本用 ESLint 的 `RuleTester`。實際擋錯的換成 oxlint 之後，這些測試驗證的就不是真正在跑的那個 linter：上面第 1 件事就是 152 個測試全過、oxlint 的行為卻不同。

現在測試改用 oxlint 的 `RuleTester`（`oxlint/plugins-dev`），設定集中在 [lint-rules/rule-tester.mjs](../lint-rules/rule-tester.mjs)。152 個案例的內容沒有改，全部通過。

## 沒有自動檢查的部分

`RuleTester` 只測規則本身，不測 disable 註解，也不經過 `.oxlintrc.json`。`pnpm lint` 檢查的是「註解都壓得住」，結果必須是 0 個 error。

反過來的方向沒有自動檢查：如果哪天某條規則在真正的設定下不再報錯，`pnpm lint` 仍然是 0 個 error。要確認，得手動刪掉註解跑一次。

## ESLint 已經移除

`eslint`、`@eslint/js`、`typescript-eslint`、`@next/eslint-plugin-next`、`eslint-plugin-react-hooks` 都從 `devDependencies` 拿掉了，`eslint.config.mjs` 也刪了。

代價是 before 的數字在目前的版本上無法重跑。要重跑，得回到 commit `fb3f4b7`，那是最後一個同時裝著兩個 linter 的版本。

## 要知道的限制

- **JS plugin 還是 alpha**。oxlint 的文件寫明它不受 semver 保障，升級時 API 可能會變。
- **不是每條規則都有對應**。migrate 工具回報 6 條沒有搬過去，包含 `@next/next/no-location-assign-relative-destination`（oxlint 還沒實作）、`react-hooks/config`、`no-dupe-args`、`no-octal`（不會實作），以及還在實驗階段的 `no-undef`。
- **需要型別資訊的規則不能用 JS plugin 寫**。這個 repo 的八條規則只看 AST 和檔名，所以沒有影響。
