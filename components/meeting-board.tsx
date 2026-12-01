"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RunnerTable } from "@/components/runner-table";
import { formatMeetingDate, formatOdds, sourceLabel } from "@/lib/format";
import type { MeetingView } from "@/lib/types";
import { cn } from "cn";

export function MeetingBoard({ meeting, initialRace }: { meeting: MeetingView; initialRace: number }) {
  const router = useRouter();
  const [raceNo, setRaceNo] = useState(initialRace);
  const [pending, setPending] = useState<"update" | "delete" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const race = meeting.races.find((item) => item.raceNo === raceNo) || meeting.races[0];
  const winners = race?.runners.filter((runner) => runner.won) || [];
  const missingOdds = race?.runners.some((runner) => !runner.winOddsText) || false;

  async function updateFromHkjc() {
    setPending("update");
    setMessage(null);
    try {
      const response = await fetch("/api/import/official", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: meeting.date, venue: meeting.venueCode, refresh: true }),
      });
      const data = (await response.json()) as { ok: boolean; message?: string; warnings?: string[] };
      if (!response.ok || !data.ok) {
        setMessage(data.message || "更新失敗，原有資料仍在。");
        return;
      }
      setMessage(data.warnings && data.warnings.length > 0 ? data.warnings.join(" ") : "已向馬會更新。");
      router.refresh();
    } catch {
      setMessage("連不到伺服器。原有資料仍在。");
    } finally {
      setPending(null);
    }
  }

  async function removeMeeting() {
    if (!window.confirm(`移除 ${formatMeetingDate(meeting.date)} ${meeting.venueName}？這只刪本機資料。`)) return;
    setPending("delete");
    try {
      const response = await fetch(`/api/meetings/${meeting.date}/${meeting.venueCode}`, { method: "DELETE" });
      if (!response.ok) {
        setMessage("未能移除。");
        setPending(null);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setMessage("未能移除。");
      setPending(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{meeting.venueName}</p>
          <h1 className="font-heading text-3xl sm:text-4xl">{formatMeetingDate(meeting.date)}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="secondary">{sourceLabel(meeting.source)}</Badge>
            <span>
              {meeting.races.length} 場
              {meeting.races.some((item) => item.status === "cancelled")
                ? `（${meeting.races.filter((item) => item.status === "cancelled").length} 場取消）`
                : ""}
              {" · "}
              {meeting.races.reduce((sum, item) => sum + item.runners.length, 0)} 匹
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            render={<a href={`/api/export/xlsx?date=${meeting.date}&venue=${meeting.venueCode}`} />}
          >
            匯出 Excel
          </Button>
          <Button
            variant="outline"
            render={<a href={`/api/export?date=${meeting.date}&venue=${meeting.venueCode}`} />}
          >
            匯出 CSV
          </Button>
          <Button variant="outline" disabled={pending !== null} onClick={updateFromHkjc}>
            {pending === "update" ? "更新中…" : "向馬會更新"}
          </Button>
          <Button variant="ghost" disabled={pending !== null} onClick={removeMeeting}>
            移除此賽日
          </Button>
        </div>
      </div>
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
          {meeting.races.map((item) => {
            const winner = item.runners.find((runner) => runner.won);
            const active = item.raceNo === race?.raceNo;
            return (
              <button
                key={item.raceNo}
                type="button"
                onClick={() => setRaceNo(item.raceNo)}
                className={cn(
                  "min-w-44 shrink-0 rounded-xl border px-3 py-2 text-left lg:min-w-0",
                  active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent",
                )}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">第 {item.raceNo} 場</span>
                  <span className="text-xs opacity-80">{item.distanceM ? `${item.distanceM}米` : item.status === "cancelled" ? "取消" : ""}</span>
                </div>
                <div className="truncate text-xs opacity-90">{item.name || (item.status === "cancelled" ? "此場取消" : "未有賽事名稱")}</div>
                <div className="truncate text-xs opacity-80">
                  {item.status === "cancelled"
                    ? "沒有名次"
                    : item.status === "upcoming"
                      ? "尚未開跑"
                      : winner
                        ? winner.jockey
                          ? `${winner.horseName}(${winner.jockey})`
                          : winner.horseName
                        : "未有勝出"}
                </div>
              </button>
            );
          })}
        </div>

        {race ? (
          <section className="min-w-0 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-heading text-2xl">
                第 {race.raceNo} 場{race.raceIndex ? `（${race.raceIndex}）` : ""}
              </h2>
              {race.raceTime ? <span className="text-sm tabular-nums text-muted-foreground">時間 {race.raceTime}</span> : null}
            </div>
            {race.status === "resulted" ? (
              <>
                <p className="mt-1 text-lg">{race.name || "未有賽事名稱"}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {[race.classLine, race.going, race.track, race.prize].filter(Boolean).join(" · ") || "馬會頁面沒有班次或場地資料"}
                </p>
              </>
            ) : null}
            {race.status === "cancelled" ? (
              <div className="mt-6 rounded-xl bg-muted px-4 py-6">
                <p className="font-medium">此場賽事宣佈取消</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {race.note || "馬會沒有公布名次或獨贏賠率。"}這裡不會列出馬匹，亦不會填上賠率。
                </p>
              </div>
            ) : race.status === "upcoming" ? (
              <>
                <p className="mt-1 text-lg">{race.name || "未有賽事名稱"}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {[race.classLine, race.track, race.prize].filter(Boolean).join(" · ") || "排位表未有班次或途程"}
                </p>
                <p className="mt-4 text-sm">{race.note || "尚未開跑。未有名次或勝出。"}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {race.runners.some((runner) => runner.winOddsText)
                    ? "獨贏賠率是今次向馬會更新時讀到的最新數字。開跑後的最終賠率，要等賽果頁再更新。未有公布的格子留空。"
                    : "獨贏賠率未有公布，欄位留空。按「向馬會更新」會再讀一次。"}
                </p>
                <div className="mt-4">
                  <RunnerTable runners={race.runners} />
                </div>
              </>
            ) : (
              <>
                <p className="mt-4 text-sm">
                  {winners.length > 1 ? "平頭勝出：" : "勝出："}
                  {winners.length === 0
                    ? "這場沒有名次為 1 的馬匹。"
                    : winners
                        .map((winner) => `${winner.horseNo} ${winner.horseName}，獨贏 ${formatOdds(winner.winOddsText)}`)
                        .join("；")}
                </p>
                <div className="mt-4">
                  <RunnerTable runners={race.runners} />
                </div>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">
                  預設按獨贏賠率由小至大排列。名次、馬號、獨贏賠率、檔位的標題可以再按一次改排序。獨贏賠率是馬會賽果頁該欄的數字，即開跑時（截止）賠率。
                  {missingOdds ? " 標成「—」的格子，該頁沒有公布；退出馬匹多數如此。" : ""}
                </p>
                <section className="mt-6 space-y-2" aria-labelledby="race-dividends">
                  <h3 id="race-dividends" className="text-lg font-semibold">派彩</h3>
                  {race.dividends?.length ? (
                    <div className="overflow-x-auto rounded-xl border">
                      <table className="w-full text-left text-sm" aria-labelledby="race-dividends">
                        <thead className="bg-muted">
                          <tr>
                            <th scope="col" className="px-3 py-2">彩池</th>
                            <th scope="col" className="px-3 py-2">勝出組合</th>
                            <th scope="col" className="whitespace-nowrap px-3 py-2 text-right">派彩（HK$）</th>
                          </tr>
                        </thead>
                        <tbody>
                          {race.dividends.map(({ pool, combination, payout }, index) => (
                            <tr key={index} className="border-t">
                              <td className="px-3 py-2">{pool}</td>
                              <td className="px-3 py-2 tabular-nums">{combination || "—"}</td>
                              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{payout}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">暫未有派彩資料。可按「向馬會更新」重新擷取。</p>
                  )}
                </section>
              </>
            )}
          </section>
        ) : (
          <p>這個賽日未有場次。</p>
        )}
      </div>
    </div>
  );
}
