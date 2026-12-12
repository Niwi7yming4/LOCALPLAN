# LOCALPLAN Lab｜研究資料讀取

實驗者同意後，瀏覽器上傳 `.lpx` 到 Vercel 的**私人** Blob 儲存區，不會公開 LPX 下載網址。

## 下載紀錄
1. 登入 [LOCALPLAN Lab 的 Vercel 專案](https://vercel.com/niwi7yming4s-projects/localplan-lab-study)。
2. 開啟 **Storage → localplan-lab-experiment-records → Browser**，展開 `lab/YYYYMMDD/`。
3. 選擇要看的 `實驗_年月日時分秒_隨機碼.lpx`，點 **Download**。
4. 以 Chrome / Edge 開啟 [研究者解碼器](./decoder.html)，一次選擇多個 `.lpx`。
5. 檢視每筆任務秒數、SUS 分數、操作變更；輸出摘要 CSV、操作事件 CSV 或完整 JSON。

解碼過程留在本機瀏覽器。一般參與者不會因此取得其他受試者資料。

## 關於測試資料
暱稱以 `QA_`、`AUTO_` 或「測試」開頭的資料預設**不納入統計**；需要時勾選「包含自動化測試」。唯一紀錄 ID 用來避免相同檔案重複匯入，不要求受試者暱稱不重複。

格式：`LOCALPLAN-LPX/1`。自訂封裝只是讓資料不會直接顯示為 JSON，**並非加密**。私人儲存的安全性依賴 Vercel 權限，不應公開其寫入權杖。
