# lint-base-verification-example

給 coding agent 的架構規則，寫在 markdown 好，還是寫成 lint rule 好？這個 repo 用同一個 Next.js 16 app、同一組規則、同一批任務做對照實驗。

結論：文件完整又是最新版時，兩者正確性一樣，lint 略貴。文件過期時，只靠 markdown 的 agent 會照舊文件寫出違規的程式，加上 lint 的大多會被拉回來。

| 組別 | 規則放哪裡 | 有違規的 run | 首屏 HTML 正確 |
| --- | --- | --- | --- |
| `md` | 完整的 `AGENTS.md` | 0/9 | 9/9 |
| `lint` | 六條 ESLint rule | 0/9 | 9/9 |
| `none` | 沒有規則 | 5/9 | 9/9 |
| `md-stale` | 過期的 `AGENTS.md` | 6/9 | 6/9 |
| `lint-stale` | 過期的 `AGENTS.md` + ESLint rule | 1/9 | 8/9 |

## 從哪裡開始看

1. [docs/lint-base-verification.md](docs/lint-base-verification.md)：完整文章。只有五分鐘就讀第 1 節「一頁結論」。
2. [experiment/md/AGENTS.md](experiment/md/AGENTS.md) 對照 [experiment/lint/AGENTS.md](experiment/lint/AGENTS.md)：同一組規則的兩種寫法，差異一眼可見。
3. [eslint-rules/](eslint-rules/)：六條規則的實作，每條旁邊是它的測試。
4. [results/](results/)：想查某個數字或看 agent 實際寫了什麼，每個 run 都有一份 diff。
5. [docs/reproduce.md](docs/reproduce.md)：要自己重跑時才需要。

## 目錄

```
docs/           文章與重跑步驟
eslint-rules/   六條自訂 ESLint rule、測試、違規樣本（fixtures/）
experiment/     實驗的輸入
  base/           所有組共用的 Next.js app，起點零違規
  md/             對照組：規則寫在 AGENTS.md
  lint/           實驗組：規則寫成 ESLint rule
  exp2/           實驗二追加的三組：none、md-stale、lint-stale
  tasks/          三題任務 prompt，所有組用同一份
scripts/        組裝各組、跑 agent、評分、量 lint 時間
results/        實驗的輸出
  exp1/           md、lint 的 18 個 run（results.json + runs/*.diff）
  exp2/           none、md-stale、lint-stale 的 27 個 run
  bench.json      lint 耗時
```

## 快速驗證

不花 token，約一分鐘：

```bash
pnpm install
pnpm test            # 六條規則的 123 個測試
pnpm lint:fixtures   # 違規樣本，預期 15 個 error
```
