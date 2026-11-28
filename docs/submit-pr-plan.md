# 投稿開 PR：分步計劃

這份文件只描述要做的事。一次只實作一個步驟，做完停下，等審查通過再進下一步。

網站維持 Astro 靜態輸出，部署仍是 Vercel。正式站只在 PR 合併進 `main` 之後，沿用現在的建置更新。

## 不變的事

- 不直接寫入 `main`。
- 不加資料庫，不做站內審核後台。
- 不改 `src/components/ImageWall.astro`、作品頁、內容集合的讀取方式。
- GitHub token 與 Turnstile secret 不進倉庫、不進瀏覽器。

## 事先由人完成的設定

這些不寫進程式，實作前要在 Vercel 設好。沒設好時，後續步驟只能在本機驗證拒絕條件，不能真的開 PR。

| 名稱 | 用途 |
| --- | --- |
| `GITHUB_TOKEN` | fine-grained PAT，僅 `DataEntity/gallery-higurashi` 的 Contents 讀寫與 Pull requests 讀寫 |
| `TURNSTILE_SECRET_KEY` | 伺服器向 Cloudflare 核對 widget token |
| `PUBLIC_TURNSTILE_SITE_KEY` | 建置時寫進靜態表單的 site key |

倉庫與分支寫在伺服器程式裡：`DataEntity/gallery-higurashi`、`main`。

## 步驟

每步都有審查點。審查不通過就不進入下一步。

### 1. 接上 Vercel adapter

做什麼：用 pnpm 加入 `@astrojs/vercel`，在 `astro.config.mjs` 接上 adapter。`output` 維持 `static`。不新增頁面或 API。

目的：讓之後能把單一路由標成請求時執行。其餘頁面仍在 `pnpm build` 時產生靜態檔，現有的 Vercel 正式部署方式不變。

審查：`pnpm build` 成功。首頁與任一 `/works/<id>` 仍是建置產物，沒有變成每次請求才渲染。

### 2. 投稿內容檢查

做什麼：新增 `src/lib/submission.ts`，只做純檢查，不呼叫 GitHub 或 Turnstile。

接受的輸入是目錄名、完成日、描述、圖片位元組與檔案類型。規則：

- 目錄名符合 `^[a-z0-9]+(?:-[a-z0-9]+)*$`，且只有一段路徑。
- 完成日交給 `src/lib/dates.ts` 的 `parseCalendarDay`。
- 描述 trim 之後不可空。
- 以檔頭判斷 JPEG、PNG、WebP，副檔名分別為 `jpg`、`png`、`webp`。單檔上限 4 MB。

通過時回傳正規化結果：目錄名、`YYYY-MM-DD`、描述、副檔名、圖片位元組。失敗時回傳可顯示給投稿人的錯誤，不丟出未處理例外。

目的：壞資料在接觸 token 之前就被擋下。這一步可以脫離網路審查。

審查：合法的 JPEG 與日期能通過。空描述、`../` 或大寫目錄名、非圖片檔頭、超過 4 MB、不存在的日期（例如 `2026-02-31`）都被拒絕。

### 3. GitHub commit 與 PR

做什麼：新增 `src/lib/github-pr.ts`。對 `DataEntity/gallery-higurashi` 使用 Git Data API，把兩個檔案放進同一個 commit，分支為 `submit/<id>`，再對 `main` 開 PR。

寫入路徑：

- `src/content/paintings/<id>/<id>.yaml`
- `src/content/paintings/<id>/<id>.<ext>`

yaml 只有三個欄位：`completedAt`、`image: ./<id>.<ext>`、`description`。描述用雙引號字串寫出，避免冒號或換行把檔案寫壞。

呼叫順序：確認 `main` 上沒有這個目錄，確認 `submit/<id>` 不存在，建立 blob、tree、commit、分支，然後開 PR。開 PR 失敗時刪掉剛建立的分支。任一步失敗都不改 `main`。

目的：GitHub 寫入集中在一處，端點只負責把檢查結果交過去。一次 commit 避免建置看到只有 yaml、還沒有圖片的中間狀態。

審查：用一張小於 4 MB 的測試圖開出 PR。PR 的 base 是 `main`，diff 只有該畫的 yaml 和圖片。關閉該 PR 並刪掉測試分支後，正式站沒有這張畫。

### 4. 投稿 API

做什麼：新增 `src/pages/api/submit.ts`，頂端 `export const prerender = false`。只接受 `POST`，內容為 `multipart/form-data`。

順序固定為：

1. 用 `TURNSTILE_SECRET_KEY` 向 `https://challenges.cloudflare.com/turnstile/v0/siteverify` 核對 token。
2. 呼叫步驟 2 的檢查。
3. 呼叫步驟 3 開 PR。
4. 成功時回傳 PR 網址。

缺 token、驗證失敗、檢查失敗回 400。目錄或分支已存在回 409。GitHub 或 Turnstile 本身失敗回 502，且 `main` 不變。

目的：這是唯一會在請求時執行的入口。Turnstile 放在寫入之前，避免沒有門檻的公開端點對倉庫開 PR。

審查：沒有 Turnstile token 的請求被拒絕，且沒有對 GitHub 建立分支。檢查失敗同樣不建立分支。

### 5. 投稿頁

做什麼：新增 `src/pages/submit.astro`。沿用 `src/layouts/Layout.astro` 與現有的 `.page`。欄位是目錄名、完成日、描述、圖片，以及 Turnstile widget（site key 來自 `PUBLIC_TURNSTILE_SITE_KEY`）。頁內 script 用 `fetch` 送到 `/api/submit`，成功後顯示 PR 連結，失敗後顯示 API 回傳的錯誤。

不在首頁加入口，除非審查時另外要求。不改圖牆、作品頁和內容集合。

目的：給投稿人一個靜態表單。頁面本身在建置時產生，只有送出時才打到步驟 4。

審查：頁面在桌面寬度可以填完並送出。成功時看得到 PR 連結。缺欄位或驗證失敗時留在原頁並看到錯誤。圖牆與作品頁外觀不變。

### 6. 更正 README 的投稿說明

做什麼：把 `README.md`「投稿」一節改成：`/submit` 會開 PR，合併進 `main` 後才進入正式站。刪掉「網站上沒有上傳或投稿表單」這句。

目的：README 現在寫的是信箱手動放檔。步驟 5 完成後那句說明會是錯的。

審查：說明與實際路徑、合併後才上線的行為一致，沒有寫入 token 或 secret。

## 整段做完後的驗收

Vercel 上三個環境變數已設定。用一張小於 4 MB 的 JPEG 從 `/submit` 投稿，GitHub 出現指向 `main` 的 PR，diff 只有該畫的 yaml 與圖片。合併前正式站沒有這張畫。合併後下一次正式部署才看得到。無效目錄名、壞日期、非圖片、超過 4 MB、未通過 Turnstile，都不會產生分支。
