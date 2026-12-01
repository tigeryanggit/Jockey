"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMeetingDate } from "@/lib/format";

type MeetingResult = {
  date: string;
  venueCode: string;
  venueName: string;
  raceCount: number;
  runnerCount: number;
  cancelledCount: number;
  updatedRaces?: number;
};

export function ImportPanel() {
  const [date, setDate] = useState("2026-11-14");
  const [venue, setVenue] = useState("AUTO");
  const [refresh, setRefresh] = useState(false);
  const [dates, setDates] = useState<string[]>([]);
  const [dateNote, setDateNote] = useState("正在讀取馬會近期賽日…");
  const [showAllDates, setShowAllDates] = useState(false);
  const [busy, setBusy] = useState<"official" | "file" | "sample" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [done, setDone] = useState<MeetingResult[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/dates")
      .then((response) => response.json())
      .then((data: { ok: boolean; dates?: string[]; message?: string }) => {
        if (cancelled) return;
        if (data.ok && data.dates) {
          setDates(data.dates);
          setDateNote("點選日期後再按匯入。清單來自馬會公開賽日，不含馬場；匯入時會判斷沙田或跑馬地。");
          const today = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Hong_Kong",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date());
          const sorted = [...data.dates].sort();
          const preferred = sorted.find((item) => item >= today) || sorted[sorted.length - 1];
          if (preferred) setDate(preferred);
        } else {
          setDateNote(data.message || "暫時讀不到賽日清單，仍可自行輸入日期。");
        }
      })
      .catch(() => {
        if (!cancelled) setDateNote("暫時讀不到賽日清單，仍可自行輸入日期。");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function importOfficial() {
    setBusy("official");
    setError(null);
    setWarnings([]);
    setDone(null);
    try {
      const response = await fetch("/api/import/official", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, venue, refresh }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        message?: string;
        warnings?: string[];
        meetings?: MeetingResult[];
      };
      if (!response.ok || !data.ok || !data.meetings) {
        setError(data.message || "匯入失敗。");
        return;
      }
      setDone(data.meetings);
      setWarnings(data.warnings || []);
    } catch {
      setError("連不到本機伺服器。");
    } finally {
      setBusy(null);
    }
  }

  async function importFile(formData: FormData) {
    setBusy("file");
    setError(null);
    setWarnings([]);
    setDone(null);
    try {
      const response = await fetch("/api/import/file", { method: "POST", body: formData });
      const data = (await response.json()) as { ok: boolean; message?: string; meetings?: MeetingResult[] };
      if (!response.ok || !data.ok || !data.meetings) {
        setError(data.message || "檔案匯入失敗。");
        return;
      }
      setDone(data.meetings);
    } catch {
      setError("連不到本機伺服器。");
    } finally {
      setBusy(null);
    }
  }

  async function loadSample() {
    setBusy("sample");
    setError(null);
    setWarnings([]);
    setDone(null);
    try {
      const response = await fetch("/api/import/sample", { method: "POST" });
      const data = (await response.json()) as { ok: boolean; message?: string; meetings?: MeetingResult[] };
      if (!response.ok || !data.ok || !data.meetings) {
        setError(data.message || "未能載入範例。");
        return;
      }
      setDone(data.meetings);
    } catch {
      setError("連不到本機伺服器。");
    } finally {
      setBusy(null);
    }
  }

  const visibleDates = showAllDates ? dates : dates.slice(0, 16);

  return (
    <div className="space-y-6">
      <Tabs defaultValue="official">
        <TabsList>
          <TabsTrigger value="official">馬會網頁</TabsTrigger>
          <TabsTrigger value="file">檔案</TabsTrigger>
          <TabsTrigger value="sample">內置範例</TabsTrigger>
        </TabsList>

        <TabsContent value="official" className="mt-4 space-y-4">
          <p className="text-sm leading-6 text-muted-foreground">
            已完結的賽日讀賽果，獨贏賠率是開跑時數字。尚未開跑的賽日讀排位表，並一併讀當時最新的獨贏賠率。未有的名次同勝出會留空。每次匯入都會先刪除該日原有紀錄，再寫入今次讀到的資料。若讀取失敗，舊資料會保留。
          </p>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
            <div className="space-y-2">
              <Label htmlFor="race-date">日期</Label>
              <Input id="race-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>馬場</Label>
              <Select value={venue} onValueChange={(value) => setVenue(value || "AUTO")}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="馬場" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="AUTO">自動判斷</SelectItem>
                  <SelectItem value="ST">沙田</SelectItem>
                  <SelectItem value="HV">跑馬地</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={refresh} onChange={(event) => setRefresh(event.target.checked)} />
            略過暫存，重新向馬會讀取
          </label>
          <Button disabled={busy !== null || !date} onClick={importOfficial}>
            {busy === "official" ? "讀取中，請稍候…" : "匯入此賽日"}
          </Button>
          <div>
            <p className="text-sm text-muted-foreground">{dateNote}</p>
            {visibleDates.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {visibleDates.map((item) => (
                  <Button key={item} size="sm" variant={item === date ? "default" : "outline"} onClick={() => setDate(item)}>
                    {item.slice(5)}
                  </Button>
                ))}
                {dates.length > 16 ? (
                  <Button size="sm" variant="ghost" onClick={() => setShowAllDates((value) => !value)}>
                    {showAllDates ? "收起" : `其餘 ${dates.length - 16} 個`}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="file" className="mt-4 space-y-4">
          <p className="text-sm leading-6 text-muted-foreground">
            馬會網頁連不到時，用 CSV 或 JSON。匯入會先刪除檔案裡該日該馬場的舊紀錄，再寫入檔案內容。獨贏賠率留空代表沒有公布，不要填 0。
          </p>
          <div className="flex flex-wrap gap-3 text-sm">
            <a className="underline underline-offset-4" href="/templates/meeting.csv">
              下載 CSV 範本
            </a>
            <a className="underline underline-offset-4" href="/templates/meeting.json">
              下載 JSON 範本
            </a>
          </div>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              void importFile(formData);
            }}
          >
            <Label htmlFor="import-file">CSV 或 JSON</Label>
            <Input id="import-file" name="file" type="file" accept=".csv,.json,text/csv,application/json" required />
            <Button type="submit" disabled={busy !== null}>
              {busy === "file" ? "匯入中…" : "由檔案匯入"}
            </Button>
          </form>
        </TabsContent>

        <TabsContent value="sample" className="mt-4 space-y-4">
          <p className="text-sm leading-6 text-muted-foreground">
            內置兩個已完結賽日：2026年11月14日沙田，以及 2026年11月11日跑馬地。數字是從馬會賽果頁抄下來的，包括一場取消賽事同一匹沒有賠率的退出馬。第一次開啟資料庫時會自動載入；這裡可以再載入一次。
          </p>
          <Button disabled={busy !== null} onClick={loadSample}>
            {busy === "sample" ? "載入中…" : "載入內置範例"}
          </Button>
        </TabsContent>
      </Tabs>

      {error ? <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p> : null}
      {warnings.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}
      {done ? (
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <p className="font-medium">已寫入本機資料庫</p>
          <ul className="mt-2 space-y-2 text-sm">
            {done.map((meeting) => (
              <li key={`${meeting.date}-${meeting.venueCode}`}>
                <Link className="underline underline-offset-4" href={`/m/${meeting.date}/${meeting.venueCode}`}>
                  {formatMeetingDate(meeting.date)} {meeting.venueName}
                </Link>
                <span className="text-muted-foreground">
                  {" "}
                  · {meeting.raceCount} 場
                  {meeting.updatedRaces && meeting.updatedRaces !== meeting.raceCount
                    ? `（這次更新 ${meeting.updatedRaces} 場）`
                    : ""}
                  {meeting.cancelledCount ? `（${meeting.cancelledCount} 場取消）` : ""} · {meeting.runnerCount} 匹
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
