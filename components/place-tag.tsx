import { Badge } from "@/components/ui/badge";

export function PlaceTag({ positionNum }: { positionNum: number | null }) {
  if (positionNum === 1) {
    return <Badge variant="winner">勝出</Badge>;
  }
  if (positionNum === 2 || positionNum === 3 || positionNum === 4) {
    return <Badge variant="placed">第{positionNum}名</Badge>;
  }
  return null;
}
