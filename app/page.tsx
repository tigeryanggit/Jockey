import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listMeetings } from "@/lib/db";
import { formatMeetingDate, sourceLabel } from "@/lib/format";
import { cn } from "cn";

export default function HomePage() {
  const meetings = listMeetings();
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">香港賽馬會本地賽事</p>
          <h1 className="font-heading text-4xl">賽事日</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            揀一個賽事日，打開每場，就見到全部馬匹的名次同開跑時獨贏賠率。勝出的一列會標明。這是賽果存檔，不是貼士。
          </p>
        </div>
        <p className="text-sm text-muted-foreground">已收錄 {meetings.length} 個賽日</p>
      </div>

      {meetings.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>尚未有賽事</CardTitle>
            <CardDescription>可以載入內置的兩個真實賽日，或向馬會匯入另一天。</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/import" className={cn(buttonVariants())}>
              前往匯入
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {meetings.map((meeting) => {
            const byRace = meeting.cards;
            return (
              <Link key={meeting.id} href={`/m/${meeting.date}/${meeting.venueCode}`} className="block">
                <Card className="transition hover:ring-primary/30">
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <CardTitle className="font-heading text-2xl">{formatMeetingDate(meeting.date)}</CardTitle>
                        <CardDescription>
                          {meeting.venueName} · {sourceLabel(meeting.source)} · {meeting.raceCount} 場
                          {meeting.cancelledCount ? `（${meeting.cancelledCount} 場取消）` : ""} · {meeting.runnerCount} 匹
                        </CardDescription>
                      </div>
                      <Badge>{meeting.venueName}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {byRace.map((card) => (
                        <span
                          key={card.raceNo}
                          className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"
                        >
                          第{card.raceNo}場 {card.text}
                        </span>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
