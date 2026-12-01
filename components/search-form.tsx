"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function SearchForm({
  from,
  to,
  venue,
  horse,
  race,
}: {
  from: string;
  to: string;
  venue: string;
  horse: string;
  race: string;
}) {
  const [venueValue, setVenueValue] = useState(venue || "ALL");
  return (
    <form action="/search" className="grid gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2 lg:grid-cols-6">
      <input type="hidden" name="venue" value={venueValue === "ALL" ? "" : venueValue} />
      <div className="space-y-1.5">
        <Label htmlFor="from">由</Label>
        <Input id="from" name="from" type="date" defaultValue={from} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="to">至</Label>
        <Input id="to" name="to" type="date" defaultValue={to} />
      </div>
      <div className="space-y-1.5">
        <Label>馬場</Label>
        <Select value={venueValue} onValueChange={(value) => setVenueValue(value || "ALL")}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="全部" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">全部</SelectItem>
            <SelectItem value="ST">沙田</SelectItem>
            <SelectItem value="HV">跑馬地</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="horse">馬名</Label>
        <Input id="horse" name="horse" defaultValue={horse} placeholder="例如 精算無雙" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="race">場次或賽事</Label>
        <Input id="race" name="race" defaultValue={race} placeholder="場次、賽名或班次" />
      </div>
      <div className="flex items-end">
        <Button type="submit" className="w-full">
          搜尋
        </Button>
      </div>
    </form>
  );
}
