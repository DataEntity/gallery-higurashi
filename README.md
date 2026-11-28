# Higurashi

Higurashi 是一個以圖片為主的線上畫廊，首頁展示作品圖牆，也列出文章。作品和文章分開管理，各自排序。

網站使用 Astro 靜態輸出。頁面在建置時產生，投稿則透過 API 處理。

## 作品

每件作品放在 `src/content/paintings/` 下的獨立目錄。目錄名稱會用於生成作品頁網址，因此作品發布後不要隨意更名。

例如：

```text
paintings/
└── shore/
    ├── shore.yaml
    └── shore.jpg
```

`shore` 對應的網址是 `/works/shore`。

資料檔使用 YAML，圖片與資料檔放在同一目錄：

```yaml
completedAt: "2026-11-28"
image: ./shore.jpg
description: 這張畫的描述。
```

欄位說明：

- `completedAt`：作品完成日期，只記錄到日，使用 `YYYY-MM-DD` 格式。頁面日期以 Asia/Taipei 時區顯示。
- `image`：作品圖片的相對路徑。
- `description`：作品描述，顯示在作品頁。

首頁圖牆只顯示圖片，依完成日期由新到舊排列。

目前倉庫中的作品是示例內容，可以直接替換。

## 文章

每篇文章使用一個 Markdown 檔案，放在 `src/content/articles/`。

```md
---
title: 篇名
date: "2026-11-28"
---

正文寫在這裡。
```

首頁只顯示文章標題和日期，依日期由新到舊排列。目前沒有文章內頁，標題也不會連結到正文。

## 投稿

從 `/submit` 進入投稿頁，填寫目錄名稱、完成日期、描述和圖片。

提交成功後會建立一個指向 `main` 的 Pull Request。合併之前，作品不會出現在正式網站；合併之後，Vercel 會重新建置並發布更新。

目錄名稱必須符合以下規則：

- 只使用小寫英文字母、數字和連字號。
- 單字之間以連字號連接。
- 不可使用空格、底線或斜線。
- 不可在開頭或結尾使用連字號。

投稿圖片支援 JPEG、PNG 和 WebP，單檔不得超過 4 MB。

## 開發

使用 pnpm 管理依賴。

| 指令 | 用途 |
| --- | --- |
| `pnpm install` | 安裝依賴 |
| `pnpm dev` | 啟動本機開發伺服器 |
| `pnpm build` | 建置網站，輸出至 `dist/` |
| `pnpm preview` | 預覽建置結果 |
