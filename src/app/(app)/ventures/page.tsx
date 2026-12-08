import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { todayNY } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { getTeamMembers } from "@/lib/team";
import type { TeamMember, Venture } from "@/lib/types";
import { DEFAULT_TITLES, type TitlePromotion } from "@/lib/promotions";
import { personColor } from "@/lib/venture-map";
import { TeamChart, type ChartPerson, type ChartVenture } from "./team-chart";
import type { Person } from "./venture-forms";
import { VentureMap, type MapVenture } from "./venture-map";

export const metadata: Metadata = { title: "Ventures" };

export default async function VenturesPage({ searchParams }: PageProps<"/ventures">) {
  const profile = await getProfile();
  const isAdmin = profile.role === "admin";
  const { view } = await searchParams;
  // The map and the team chart used to be separate tabs (and there was a
  // list). Old links land on the same page, at the team chart for ?view=team.
  if (view === "team") redirect("/ventures#team");
  if (view !== undefined) redirect("/ventures");
  const today = todayNY();
  const supabase = await createClient();

  // Every active team member can see every venture.
  const [{ data: ventureRows }, { data: coLeadRows }, members] = await Promise.all([
    supabase.from("ventures").select("*").order("position").order("created_at").returns<Venture[]>(),
    // Missing until the venture_co_leads migration has run; then nobody co-leads.
    supabase
      .from("venture_co_leads")
      .select("venture_id, user_id")
      .order("created_at")
      .returns<{ venture_id: string; user_id: string }[]>(),
    getTeamMembers(supabase),
  ]);

  const names = new Map(members.map((m) => [m.id, m.full_name]));
  const colorIndex = new Map(members.map((m, i) => [m.id, i]));
  const colorOf = (id: string | null) => personColor(id ? (colorIndex.get(id) ?? -1) : -1);
  const people: Person[] = members.filter((m) => m.active).map((m) => ({ id: m.id, name: m.full_name }));

  const ventures: MapVenture[] = (ventureRows ?? []).map((v) => ({
    id: v.id,
    name: v.name,
    description: v.description,
    status: v.status,
    leadId: v.lead_id,
    lead: v.lead_id ? (names.get(v.lead_id) ?? "Former member") : null,
    leadColor: colorOf(v.lead_id),
    coLeads: (coLeadRows ?? [])
      .filter((c) => c.venture_id === v.id && c.user_id !== v.lead_id)
      .map((c) => ({ id: c.user_id, name: names.get(c.user_id) ?? "Former member", color: colorOf(c.user_id) })),
    startDate: v.start_date,
    targetDate: v.target_date,
  }));

  return (
    <div className="space-y-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Ventures</h1>
          <p className="mt-1.5 text-muted">The big branches of LEU and the team behind them.</p>
        </div>
        {isAdmin && (
          <Link href="/ventures/manage" className="btn btn-secondary">
            Manage ventures
          </Link>
        )}
      </header>

      <section aria-labelledby="ventures-map" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="ventures-map" className="section-title">Map</h2>
          <p className="text-label text-muted">
            {ventures.length} venture{ventures.length === 1 ? "" : "s"}
          </p>
        </div>
        {ventures.length === 0 ? (
          <div className="empty">
            <p>No ventures yet.</p>
            {isAdmin && <Link href="/ventures/manage" className="btn btn-secondary">Add ventures</Link>}
          </div>
        ) : (
          <VentureMap ventures={ventures} people={people} isAdmin={isAdmin} today={today} />
        )}
      </section>

      <section id="team" aria-labelledby="ventures-team" className="scroll-mt-20 space-y-4 border-t border-line pt-10">
        <h2 id="ventures-team" className="section-title">Team</h2>
        <TeamView members={members} ventures={ventures} meId={profile.id} isAdmin={isAdmin} colorOf={colorOf} />
      </section>
    </div>
  );
}

// The org chart, with the promotions up for grabs. Co-leads aren't on the
// chart; they're picked in each venture's own form.
async function TeamView({
  members,
  ventures,
  meId,
  isAdmin,
  colorOf,
}: {
  members: TeamMember[];
  ventures: MapVenture[];
  meId: string;
  isAdmin: boolean;
  colorOf: (id: string | null) => string;
}) {
  const supabase = await createClient();
  const { data: promotionRows, error: promotionError } = await supabase
    .from("promotions")
    .select("id, title")
    .order("seq")
    .returns<{ id: string; title: string }[]>();

  const people: ChartPerson[] = members
    .filter((m) => m.active)
    .map((m) => ({
      id: m.id,
      name: m.full_name,
      role: m.role,
      title: m.title ?? null,
      reportsTo: m.reports_to ?? null,
      color: colorOf(m.id),
      isMe: m.id === meId,
    }));
  const seats: ChartVenture[] = ventures.map((v) => ({ id: v.id, name: v.name, status: v.status, leadId: v.leadId }));
  // Before the promotions migration has run, fall back to the original three.
  const titles: TitlePromotion[] = promotionError
    ? DEFAULT_TITLES.map((title) => ({ id: null, title }))
    : (promotionRows ?? []).map((p) => ({ id: p.id, title: p.title }));
  return <TeamChart people={people} ventures={seats} titles={titles} isAdmin={isAdmin} />;
}
