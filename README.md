# 賽事簿

香港賽馬會本地賽果的本機存檔。用來翻查每一個賽事日、每一場、每一匹馬的名次，以及賽果頁上的開跑時獨贏賠率。

這是賽果整理工具，不是貼士，也不會預測勝出。

## 開始使用

需要 Node.js 20 或以上。

```bash
npm install
npm run dev
```

開啟 [http://127.0.0.1:4317](http://127.0.0.1:4317)。

第一次啟動會建立 `data/hkjc.sqlite`，並載入兩個內置賽日：

- 2026年11月14日 沙田（11 場，其中第 6 場取消）
- 2026年11月11日 跑馬地（9 場）

這兩日的名次同獨贏賠率來自馬會公開賽果頁，包括退出馬匹沒有賠率的情況。

## 日常用法

1. 在「賽事日」揀日期同馬場。
2. 點一場，看全部馬匹。已完結的賽事會標「勝出」，第 2 至第 4 名也有標籤。獨贏賠率是賽果頁「獨贏賠率」欄，即開跑時（截止）賠率。尚未開跑的賽事列出排位表的馬匹、騎師、檔位，並在每次向馬會更新時寫入當時最新的獨贏賠率。名次同勝出留空。排位表「優先參賽次序」有「+」的馬，王牌欄顯示「是」。
3. 「—」代表該頁沒有公布。退出（WV、WX）多數沒有賠率，程式不會填 0 或估計。
4. 「搜尋」可以按日期、沙田／跑馬地、馬名、場次或賽事名稱過濾。
5. 賽事日可以匯出 Excel：每場並排，馬匹按最終獨贏賠率由小至大，一名紅、二名黃、三名綠、四名灰。搜尋結果和賽事日也可以匯出 CSV，欄位是 `date,venue,race,horse_no,name,final_win_odds,position,won`。`won` 為 `Y` 或 `N`。沒有賠率的格子留空。

## 從馬會匯入一個賽日

到「匯入」，輸入日期，馬場可選自動、沙田或跑馬地，然後按「匯入此賽日」。

已完結的賽日逐場讀賽果頁：

`https://racing.hkjc.com/zh-hk/local/information/localresults?racedate=YYYY/MM/DD&Racecourse=ST&RaceNo=1`

尚未開跑、賽果頁還沒有該日資料時，改讀排位表：

`https://racing.hkjc.com/zh-hk/local/information/racecard?racedate=YYYY/MM/DD&Racecourse=HV&RaceNo=1`

- `racedate`：`YYYY/MM/DD`
- `Racecourse`：`ST`（沙田）或 `HV`（跑馬地）
- `RaceNo`：場次

賽日清單合併已有賽果的日期，以及賽期表上即將舉行的日期：

`https://racing.hkjc.com/racing/information/json/DateList/LocalResults.aspx?lang=zh-hk`

`https://racing.hkjc.com/zh-hk/local/information/fixture`

讀取時會遵守幾件事：

- 每次請求相隔約 1 秒，一次只處理你選的那個賽日
- 每次匯入都會重新向馬會讀取。全部場次都讀到、而且日期和馬場相符之後，才刪除該日原有紀錄並寫入新的一份
- 讀取失敗、或頁面日期對不上時會中止，原有資料保留
- 取消的場次只記「此場取消」，不會捏造馬匹或賠率
- 尚未開跑的場次不填名次或勝出。每次匯入會再讀馬會當時公布的獨贏賠率；未有公布就留空

馬會網頁若被攔截或逾時，畫面上會說明原因。可以改用檔案匯入。

## 用檔案匯入

範本：

- [public/templates/meeting.csv](public/templates/meeting.csv)
- [public/templates/meeting.json](public/templates/meeting.json)

CSV 範本是 2026年11月14日沙田第 1 場的完整馬匹。JSON 範本是同一場，加上當日第 6 場（馬會宣布取消）。

檔案匯入會先刪除檔案裡該日該馬場的舊紀錄，再寫入檔案內容。檔案沒有的場次不會保留。

日期用 `YYYY-MM-DD`。馬場可填 `沙田`、`跑馬地`、`ST` 或 `HV`。名次必填；退出填 `WV` 或 `WX`。獨贏賠率只接受數字，沒有就留空。

搜尋結果匯出的 CSV 也可以再匯入，但檔裡沒有的馬匹會從該場消失。整日備份請在賽事日頁按「匯出 CSV」。

## 資料放在哪裡

| 路徑 | 內容 |
| --- | --- |
| `data/hkjc.sqlite` | 賽事、場次、馬匹。第一次啟動時建立，不會提交到 git |
| `data/cache/` | 馬會頁面暫存 |
| `data/samples/` | 內置範例的原始 JSON |
| `public/templates/` | 匯入範本 |

刪掉 `data/hkjc.sqlite` 後再啟動，會重新載入內置範例。

Docker 部署時，資料庫同暫存改放在 volume `/data`（`hkjc.sqlite` 同 `cache/`）。內置範例仍在映像內的 `/app/data/samples`，不會被 volume 蓋住。

## 用 Docker 放到 jockey.mottoeducation.com

`jockey.mottoeducation.com` 的 A 記錄已經指向 Hostinger VPS `187.77.159.20`（`srv2076526.hstgr.cloud`）。這台機器的 80 埠已有 Caddy，會把 HTTP 轉去 HTTPS，但這個主機名稱的憑證尚未配好，所以 https 連線會在握手時失敗。

這台 VPS 的 Caddy 跑在 Docker 容器 `motto-caddy-1`，設定檔是 `/root/motto/Caddyfile`。賽事簿要加入同一個 Docker 網絡 `motto_default`，Caddy 才叫得到它。

```bash
cd /opt/hkjc-ledger
docker compose -f docker-compose.yml -f deploy/docker-compose.vps.yml up -d --build
```

`deploy/jockey.caddy` 的內容要附加在 `/root/motto/Caddyfile` 末尾（不要覆蓋原檔，否則其他網址會消失），然後：

```bash
docker exec motto-caddy-1 caddy reload --config /etc/caddy/Caddyfile
```

Caddy 會為 `jockey.mottoeducation.com` 自動申請 Let's Encrypt 憑證。完成後開啟 https://jockey.mottoeducation.com 。應用同時聽主機的 `127.0.0.1:4317`。Postgres 和其他網站不用改。

在你自己的電腦上開 http://127.0.0.1:3002 ，Docker 必須裝在那台電腦。先安裝並啟動 [Docker Desktop](https://www.docker.com/products/docker-desktop/)，打開這個專案的資料夾，然後：

```bash
docker compose up -d --build
```

看到 `hkjc-ledger-app-1` 是 Started 之後，瀏覽器再開 http://127.0.0.1:3002 。賽果留在 Docker volume `ledger`。

如果 PowerShell 說連不到 Docker，代表 Docker Desktop 還沒開。如果說 port is already allocated，代表 3002 已被其他程式佔用。網上那台 VPS 仍然用 `127.0.0.1:4317`，不會跟本機的 3002 撞埠。

## 範圍同限制

- 只收香港本地賽事（沙田、跑馬地），不收海外轉播場。
- 獨贏賠率是賽果頁公布的開跑時賠率，不是投注期間的即時賠率。
- 賽日清單大約列出近一個馬季。更早的日期只要賽果頁仍在就可以直接輸入。開發時曾讀到 2020年1月1日沙田；再早的日子馬會未必還放在網上。
- 馬會若改版，頁面結構變了，匯入會失敗並保留舊資料。屆時可用檔案匯入。
- 本工具與香港賽馬會沒有關係。

## 檢查

```bash
npm test
```

測試會用已保存的馬會頁面片段，核對勝出馬、獨贏賠率、退出馬的空賠率，以及取消場次。
