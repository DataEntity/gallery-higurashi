# Higurashi

靜態圖片檔案。圖片是主體，文章是次要內容。網站用 Astro 靜態輸出，沒有後端。

畫與文章分開存放，各自排序，不混成同一條動態。

## 畫

每張畫一個目錄，放在 `src/content/paintings/`。目錄名就是單張圖片頁的網址。`shore/` 對應 `/works/shore`。目錄裡放同名的資料檔和圖片，例如 `shore/shore.yaml` 與 `shore/shore.jpg`。發布後不要改目錄名，網址才不會跟著變。排序只影響首頁圖牆的順序。

```yaml
completedAt: "2026-11-28"
image: ./shore.jpg
description: 這張畫的描述。
```

- `completedAt`：完成時間，只記到日，格式 `YYYY-MM-DD`。頁面上的日期以 Asia/Taipei 顯示，例如「2026年11月28日」。
- `image`：與資料檔放在同一目錄的圖片。
- `description`：這張畫的描述，顯示在單張圖片頁。

圖片牆只顯示圖片，依完成時間由新到舊排列。

目前目錄裡的圖片是示例，可以整組換掉。

## 文章

每篇文章一個 Markdown 檔，放在 `src/content/articles/`。

```md
---
title: 篇名
date: "2026-11-28"
---

正文寫在這裡。
```

首頁只讀篇名和日期，依日期由新到舊排列，不顯示正文。本輪沒有文章頁，篇名不能點進正文。

## 投稿

站主從信箱收到圖片後，手動把圖片和完成時間放進 `src/content/paintings/`，再重新建置網站。網站上沒有上傳或投稿表單。

## 指令

| 指令 | 作用 |
| --- | --- |
| `pnpm install` | 安裝依賴 |
| `pnpm dev` | 啟動本機開發伺服器 |
| `pnpm build` | 靜態建置到 `./dist/` |
| `pnpm preview` | 預覽建置結果 |
