# lint-base-verification-example

用更正確的方式維護意圖

| example                                                      | 說明                                         | 範例 code                                                |
| ------------------------------------------------------------ | -------------------------------------------- | -------------------------------------------------------- |
| [Server 和 client 的作用域](docs/example-1-server-client.md) | server 的邏輯是不是都留在 `.server` 檔 | [src/features/feature-flag/](src/features/feature-flag/) |
| [File structure](docs/example-2-file-structure.md)           | route 的內部檔案有沒有被外部拿去用           | [src/app/](src/app/)                                     |
| [每幀執行的 code 不配置記憶體](docs/example-3-hot-path.md)   | `.hot` 檔的函式裡有沒有建立新物件            | [src/features/snow/](src/features/snow/)                 |

## how to use

需要 Node.js 24 以上與 pnpm。

```bash
pnpm install
pnpm lint        # 0 個 error
pnpm lint:demo   # 7 個 error
pnpm dev         # 首頁是 example 3 的鏟雪遊戲
```

app 裡故意留了幾處違規，每一處都用一行 `eslint-disable` 註解壓住，註解裡寫著 `demo N: delete this line`。`pnpm lint:demo` 是無視這些註解的結果。要看某一條規則怎麼作用，就刪掉那一行註解再跑 `pnpm lint`。

## 其他

- 規則的實作與測試在 [eslint-rules/](eslint-rules/)，`pnpm test` 跑全部。
- 用 agent 改檔案時，[.claude/hooks/lint-edited-file.mjs](.claude/hooks/lint-edited-file.mjs) 會在每次編輯後 lint 那個檔，把錯誤訊息回給 agent。
- 從 ESLint 換到 oxlint 的 before 和 after 在 [docs/oxlint-before-after.md](docs/oxlint-before-after.md)。
- 背景、agent 實測結果、lint 耗時與導入建議在 [docs/lint-base-verification.md](docs/lint-base-verification.md)。
