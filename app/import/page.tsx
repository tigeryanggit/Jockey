import { ImportPanel } from "@/components/import-panel";

export const metadata = { title: "匯入" };

export default function ImportPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-4xl">匯入</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          從馬會公開頁寫入本機，或在連不到網頁時用檔案。已完結的賽日收賽果同開跑時獨贏賠率。即將舉行的賽日收排位表，並在每次更新時寫入當時最新的獨贏賠率。未有公布的數字留空，不會推算。
        </p>
      </div>
      <ImportPanel />
      <section className="max-w-3xl space-y-2 text-sm leading-6 text-muted-foreground">
        <h2 className="font-medium text-foreground">資料從哪裡來</h2>
        <p>
          賽果頁：
          <a className="underline underline-offset-4" href="https://racing.hkjc.com/zh-hk/local/information/localresults">
            racing.hkjc.com 本地賽果
          </a>
          。網址參數是 <span className="text-foreground">racedate=YYYY/MM/DD</span>、<span className="text-foreground">Racecourse=ST</span> 或{" "}
          <span className="text-foreground">HV</span>、<span className="text-foreground">RaceNo=場次</span>。程式讀的是頁面上的名次表，獨贏賠率就是「獨贏賠率」那一欄，即開跑時（截止）賠率。
        </p>
        <p>
          近期賽日清單：
          <span className="text-foreground"> /racing/information/json/DateList/LocalResults.aspx?lang=zh-hk</span>
          。清單大約覆蓋近一個馬季；更早的日期只要賽果頁仍在，可以直接輸入日期匯入。本機曾成功讀到 2020年1月1日沙田。
        </p>
        <p>
          每次向馬會取頁會相隔約一秒，並把成功讀到的頁面放在 <span className="text-foreground">data/cache</span>。賽果存在{" "}
          <span className="text-foreground">data/hkjc.sqlite</span>。
        </p>
      </section>
    </div>
  );
}
