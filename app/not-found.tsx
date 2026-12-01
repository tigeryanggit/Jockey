import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";

export default function NotFound() {
  return (
    <div className="space-y-3 py-10">
      <h1 className="font-heading text-3xl">找不到這個賽事日</h1>
      <p className="text-sm text-muted-foreground">資料庫裡沒有這個日期或馬場。可以先匯入，或返回賽事日列表。</p>
      <Link href="/" className={cn(buttonVariants())}>
        返回賽事日
      </Link>
    </div>
  );
}
