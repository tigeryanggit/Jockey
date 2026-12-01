"use client";

import { useState } from "react";
import { PlaceTag } from "@/components/place-tag";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatOdds, horseUrl } from "@/lib/format";
import { sortRunners, type SortDir, type SortKey } from "@/lib/sort-runners";
import type { RunnerView } from "@/lib/types";

const SORTABLE: Array<{ key: SortKey; label: string; align: "left" | "right" }> = [
  { key: "position", label: "名次", align: "left" },
  { key: "horseNo", label: "馬號", align: "left" },
  { key: "odds", label: "獨贏賠率", align: "right" },
  { key: "draw", label: "檔位", align: "left" },
];

export function RunnerTable({ runners }: { runners: RunnerView[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("odds");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const ordered = sortRunners(runners, sortKey, sortDir);
  const showTrump = runners.some((runner) => runner.trump != null);

  function toggle(key: SortKey) {
    if (sortKey === key) {
      setSortDir((direction) => (direction === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir("asc");
  }

  function header(key: SortKey, label: string, align: "left" | "right", className = "") {
    const active = sortKey === key;
    const arrow = active ? (sortDir === "asc" ? "↑" : "↓") : "↕";
    return (
      <TableHead className={className} aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          onClick={() => toggle(key)}
          className={`inline-flex items-center gap-1 font-medium hover:text-foreground ${align === "right" ? "w-full justify-end" : ""}`}
        >
          {label}
          <span className={active ? "text-foreground" : "text-muted-foreground"}>{arrow}</span>
        </button>
      </TableHead>
    );
  }

  const sortable = new Map(SORTABLE.map((column) => [column.key, column]));

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {header("position", sortable.get("position")!.label, "left", "sticky left-0 bg-card")}
          {header("horseNo", "馬號", "left")}
          <TableHead>馬名</TableHead>
          <TableHead>騎師</TableHead>
          <TableHead>練馬師</TableHead>
          {showTrump ? <TableHead>王牌</TableHead> : null}
          {header("odds", "獨贏賠率", "right")}
          {header("draw", "檔位", "left")}
          <TableHead>負磅</TableHead>
          <TableHead>排位體重</TableHead>
          <TableHead>頭馬距離</TableHead>
          <TableHead>完成時間</TableHead>
          <TableHead>沿途走位</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ordered.map((runner) => {
          const tone = runner.won
            ? "bg-[oklch(0.93_0.045_88)]"
            : runner.scratched
              ? "bg-muted/50 text-muted-foreground"
              : "bg-card";
          return (
            <TableRow key={runner.id} className={tone}>
              <TableCell className={`sticky left-0 font-medium ${tone}`}>
                <span className="inline-flex items-center gap-1.5">
                  {runner.positionText || "—"}
                  <PlaceTag positionNum={runner.positionNum} />
                </span>
              </TableCell>
              <TableCell className="tabular-nums">{runner.horseNo}</TableCell>
              <TableCell>
                {runner.horseId ? (
                  <a
                    href={horseUrl(runner.horseId)}
                    target="_blank"
                    rel="noreferrer"
                    className={runner.scratched ? "line-through" : "underline decoration-border underline-offset-4"}
                  >
                    {runner.horseName}
                  </a>
                ) : (
                  <span className={runner.scratched ? "line-through" : undefined}>{runner.horseName}</span>
                )}
              </TableCell>
              <TableCell>{runner.jockey || "—"}</TableCell>
              <TableCell>{runner.trainer || "—"}</TableCell>
              {showTrump ? <TableCell>{runner.trump ? "是" : "—"}</TableCell> : null}
              <TableCell className="text-right text-base font-semibold tabular-nums">
                {formatOdds(runner.winOddsText)}
              </TableCell>
              <TableCell className="tabular-nums">{runner.draw || "—"}</TableCell>
              <TableCell className="tabular-nums">{runner.actualWeight || "—"}</TableCell>
              <TableCell className="tabular-nums">{runner.horseWeight || "—"}</TableCell>
              <TableCell>{runner.margin || "—"}</TableCell>
              <TableCell className="tabular-nums">{runner.finishTime || "—"}</TableCell>
              <TableCell className="text-xs tabular-nums text-muted-foreground">{runner.runningPosition || "—"}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
