import Link from "next/link";
import { PlaceTag } from "@/components/place-tag";
import { buttonVariants } from "@/components/ui/button";
import { SearchForm } from "@/components/search-form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { searchRunners } from "@/lib/db";
import { formatMeetingDate, formatOdds, parseVenue } from "@/lib/format";
import { cn } from "cn";

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const from = one(params.from);
  const to = one(params.to);
  const venue = parseVenue(one(params.venue)) || "";
  const horse = one(params.horse).trim();
  const race = one(params.race).trim();
  const { hits, truncated } = searchRunners({ from, to, venue, horse, race, limit: 400 });
  const exportQuery = new URLSearchParams();
  if (from) exportQuery.set("from", from);
  if (to) exportQuery.set("to", to);
  if (venue) exportQuery.set("venue", venue);
  if (horse) exportQuery.set("horse", horse);
  if (race) exportQuery.set("race", race);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-4xl">搜尋</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          在已收錄的賽果裡找馬匹或賽事。結果只來自本機資料庫，不會即時向馬會查詢。
        </p>
      </div>
      <SearchForm from={from} to={to} venue={venue} horse={horse} race={race} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {hits.length} 匹{truncated ? "（只顯示首 400 匹，匯出會包含更多）" : ""}
        </p>
        <a className={cn(buttonVariants({ variant: "outline" }))} href={`/api/export?${exportQuery.toString()}`}>
          匯出這次結果
        </a>
      </div>
      {hits.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-8 text-sm text-muted-foreground ring-1 ring-foreground/10">
          沒有符合的馬匹。可以放寬日期或馬名，或先到匯入頁加入賽日。
        </p>
      ) : (
        <div className="rounded-2xl bg-card ring-1 ring-foreground/10">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>日期</TableHead>
                <TableHead>馬場</TableHead>
                <TableHead>場次</TableHead>
                <TableHead>名次</TableHead>
                <TableHead>馬號</TableHead>
                <TableHead>馬名</TableHead>
                <TableHead className="text-right">獨贏賠率</TableHead>
                <TableHead>騎師</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hits.map((hit) => (
                <TableRow key={`${hit.date}-${hit.venueCode}-${hit.raceNo}-${hit.horseNo}`} className={hit.won ? "bg-[oklch(0.93_0.045_88)]" : undefined}>
                  <TableCell className="whitespace-nowrap">{formatMeetingDate(hit.date).replace(/（星期.）/, "")}</TableCell>
                  <TableCell>{hit.venueName}</TableCell>
                  <TableCell>
                    <Link className="underline underline-offset-4" href={`/m/${hit.date}/${hit.venueCode}?race=${hit.raceNo}`}>
                      第 {hit.raceNo} 場
                    </Link>
                    <div className="max-w-40 truncate text-xs text-muted-foreground">{hit.raceName}</div>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1">
                      {hit.positionText || "—"}
                      <PlaceTag positionNum={hit.positionNum} />
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">{hit.horseNo}</TableCell>
                  <TableCell className={hit.scratched ? "text-muted-foreground line-through" : undefined}>
                    {hit.horseName}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatOdds(hit.winOddsText)}</TableCell>
                  <TableCell>{hit.jockey || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
