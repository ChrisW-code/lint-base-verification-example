# Example 3：每幀執行的 code 不配置記憶體

從 [src/features/snow/](../src/features/snow/) 看起。它是首頁的鏟雪遊戲。

## 意圖

這段 code 每一幀都會跑，所以裡面不能每次都建新的物件。每幀建物件會讓垃圾回收頻繁發生，畫面就會卡。

## 規則

`arch/no-alloc-in-hot` 檢查所有 `*.hot.ts` 檔。函式裡出現下面任何一種就報錯；檔案最上層的常數不受限，因為只執行一次。

- 物件或陣列字面值、`new`
- closure、spread、`for...of`
- `.map()`、`.filter()`、`.slice()` 這類會回傳新陣列的呼叫

## 看哪個檔

| 檔案                                                            | 什麼時候跑                 | 做什麼                                         |
| --------------------------------------------------------------- | -------------------------- | ---------------------------------------------- |
| [snow-sim.hot.ts](../src/features/snow/snow-sim.hot.ts)         | 每一幀                     | 模擬與繪圖。資料全放在事先配置好的 typed array |
| [snowfield.client.ts](../src/features/snow/snowfield.client.ts) | 啟動、resize、使用者操作時 | 配置記憶體、建 DOM、掛事件                     |

## 自己驗證

### 用 lint

在 `snow-sim.hot.ts` 搜尋 `demo 8`，刪掉那行註解，跑 `pnpm lint`：

```
An array literal allocates on every call, and 'snow-sim.hot.ts' is a .hot file whose functions run every frame.
Allocate once in the setup code (a file without .hot) and pass it in, keep it as a module-level constant,
or store the data in a preallocated typed array.
```

### 用眼睛看

`pnpm dev` 打開首頁。右上角的浮動面板有降雪速度、Reset 與 Monitor 開關；Monitor 打開時每半秒更新一次。

| 欄位                     | 意思                                                        |
| ------------------------ | ----------------------------------------------------------- |
| FPS                      | 畫面實際的更新頻率                                          |
| Frame work / Budget used | 雪景每一幀花的 JS 時間，以及佔 60 fps 預算（16.7 ms）的比例 |
| Worst frame              | 最近半秒內最慢的一幀                                        |
| Slow frames              | 間隔超過 25 ms 才出現的幀數，累計                           |
| Long tasks               | 主執行緒被佔住超過 50 ms 的次數，累計                       |
| GC runs seen             | 觀察到的垃圾回收次數，累計                                  |
| JS heap                  | JS 使用的記憶體，只有 Chromium 系瀏覽器會顯示               |

頁面沒有 API 可以直接問「剛剛有沒有 GC」。這裡的做法是每半秒丟一個用完即棄的物件給 `FinalizationRegistry`，它被回收時就代表剛發生過一次 GC。所以數字是下限，而且包含面板自己造成的回收。

## 這只是一個例子

想做的事和 Rust 的記憶體安全是同一個方向：熱路徑上的記憶體怎麼用，由寫的人事先決定，再由工具檢查，不靠記得。

`.hot` 加上「函式裡不能建立新物件」是其中最容易檢查的一種。同一個檔名後綴還可以掛更多規則，這個 repo 沒有做：

- 被 `.hot` 檔呼叫的函式也不能配置記憶體。目前規則只看 `.hot` 檔本身的語法，看不到被呼叫的函式內部。
- 物件池、重複使用同一塊 buffer 這類寫法的檢查。
- 用 profiler 或首頁的 Monitor 量實際的 GC 與每幀時間。規則擋的是寫法，有沒有變快要另外量。
