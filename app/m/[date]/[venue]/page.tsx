import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MeetingBoard } from "@/components/meeting-board";
import { getMeeting } from "@/lib/db";
import { fillCachedDividends } from "@/lib/hkjc";
import { formatMeetingDate, isIsoDate, parseVenue } from "@/lib/format";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ date: string; venue: string }>;
}): Promise<Metadata> {
  const { date, venue } = await params;
  const code = parseVenue(venue);
  if (!code || !isIsoDate(date)) return { title: "賽事日" };
  return { title: `${formatMeetingDate(date)} ${code === "HV" ? "跑馬地" : "沙田"}` };
}

export default async function MeetingPage({
  params,
  searchParams,
}: {
  params: Promise<{ date: string; venue: string }>;
  searchParams: Promise<{ race?: string }>;
}) {
  const { date, venue } = await params;
  const query = await searchParams;
  const code = parseVenue(venue);
  if (!code || !isIsoDate(date)) notFound();
  const meeting = getMeeting(date, code);
  if (!meeting) notFound();
  fillCachedDividends(meeting);
  const requested = Number(query.race);
  const initialRace = meeting.races.some((race) => race.raceNo === requested)
    ? requested
    : meeting.races[0]?.raceNo || 1;
  return <MeetingBoard meeting={meeting} initialRace={initialRace} />;
}
