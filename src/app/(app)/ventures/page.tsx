import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getProfile } from "@/lib/auth";
import { todayNY } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { getTeamMembers } from "@/lib/team";
import type { Task, TeamMember, Venture } from "@/lib/types";
import { DEFAULT_TITLES, type TitlePromotion } from "@/lib/promotions";
import { personColor } from "@/lib/venture-map";
import { TeamChart, type ChartPerson, type ChartVenture } from "./team-chart";
import { PersonChips, type PersonChip } from "./toolbar";
import type { Person } from "./venture-forms";
import { VentureMap, type MapTask, type MapVenture } from "./venture-map";

export const metadata: Metadata = { title: "Ventures" };

export default async function VenturesPage({ searchParams }: PageProps<"/ventures">) {
  const profile = await getProfile();
  const isAdmin = profile.role === "admin";
  const { person, view } = await searchParams;
  // The map and the team chart used to be separate tabs (and there was a
  // list). Old links land on the same page, at the team chart for ?view=team.
  if (view === "team") redirect("/ventures#team");
  if (view !== undefined) redirect("/ventures");
  const personFilter =
    typeof person === "string" && (person === "team" || z.guid().safeParse(person).success) ? person : "";
  const today = todayNY();
  const supabase = await createClient();

  // Every active team member can see every venture and every task.
  const [{ data: ventureRows }, { data: taskRows }, { data: coLeadRows }, members] = await Promise.all([
    supabase.from("ventures").select("*").order("position").order("created_at").returns<Venture[]>(),
    supabase
      .from("tasks")
      .select("*")
      .not("venture_id", "is", null)
      .order("completed_at", { ascending: true, nullsFirst: true })
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at")
      .returns<Task[]>(),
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
  const rows = taskRows ?? [];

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

  const tasks: MapTask[] = rows.map((t) => ({
    id: t.id,
    title: t.title,
    details: t.details,
    ventureId: t.venture_id!,
    assigneeId: t.assignee_id,
    assignee: !t.assignee_id ? "Whole team" : t.assignee_id === profile.id ? "You" : (names.get(t.assignee_id) ?? "Former member"),
    color: colorOf(t.assignee_id),
    dueDate: t.due_date,
    done: t.completed_at !== null,
    everyone: t.everyone_must_complete,
    canCheck: !t.everyone_must_complete && (isAdmin || !t.assignee_id || t.assignee_id === profile.id),
    task: t,
  }));

  // Filter by anyone who has a task on a venture.
  const isOpen = (t: MapTask) => !t.done;
  const chips: PersonChip[] = [];
  for (const m of members) {
    const theirs = tasks.filter((t) => t.assigneeId === m.id);
    if (theirs.length) {
      chips.push({
        value: m.id,
        label: `${m.id === profile.id ? "You" : m.full_name}${m.active ? "" : " (inactive)"}`,
        color: colorOf(m.id),
        count: theirs.filter(isOpen).length,
      });
    }
  }
  const team = tasks.filter((t) => !t.assigneeId);
  if (team.length) chips.push({ value: "team", label: "Whole team", color: colorOf(null), count: team.filter(isOpen).length });

  const openCount = tasks.filter(isOpen).length;

  return (
    <div className="space-y-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Ventures</h1>
          <p className="mt-1.5 text-muted">The big branches of LEU, the tasks moving each one forward, and the team behind them.</p>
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
            {ventures.length} venture{ventures.length === 1 ? "" : "s"} · {openCount} open task{openCount === 1 ? "" : "s"}
          </p>
        </div>
        {ventures.length === 0 ? (
          <div className="empty">
            <p>No ventures yet.</p>
            {isAdmin && <Link href="/ventures/manage" className="btn btn-secondary">Add ventures</Link>}
          </div>
        ) : (
          <>
            {chips.length > 0 && <PersonChips value={personFilter} people={chips} total={openCount} />}
            <VentureMap
              ventures={ventures}
              tasks={tasks}
              people={people}
              person={personFilter}
              isAdmin={isAdmin}
              today={today}
            />
          </>
        )}
      </section>

      <section id="team" aria-labelledby="ventures-team" className="scroll-mt-20 space-y-4 border-t border-line pt-10">
        <h2 id="ventures-team" className="section-title">Team</h2>
        <TeamView members={members} ventures={ventures} meId={profile.id} isAdmin={isAdmin} colorOf={colorOf} />
      </section>
    </div>
  );
}

// The org chart, with the promotions up for grabs. Counts every open task
// assigned to each person, not just ones on a venture. Co-leads aren't on the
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
  const [{ data: open }, { data: promotionRows, error: promotionError }] = await Promise.all([
    supabase
      .from("tasks")
      .select("assignee_id")
      .is("completed_at", null)
      .not("assignee_id", "is", null)
      .returns<{ assignee_id: string }[]>(),
    supabase.from("promotions").select("id, title").order("seq").returns<{ id: string; title: string }[]>(),
  ]);
  const openCount = new Map<string, number>();
  for (const t of open ?? []) openCount.set(t.assignee_id, (openCount.get(t.assignee_id) ?? 0) + 1);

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
      openTasks: openCount.get(m.id) ?? 0,
    }));
  const seats: ChartVenture[] = ventures.map((v) => ({ id: v.id, name: v.name, status: v.status, leadId: v.leadId }));
  // Before the promotions migration has run, fall back to the original three.
  const titles: TitlePromotion[] = promotionError
    ? DEFAULT_TITLES.map((title) => ({ id: null, title }))
    : (promotionRows ?? []).map((p) => ({ id: p.id, title: p.title }));
  return <TeamChart people={people} ventures={seats} titles={titles} isAdmin={isAdmin} />;
}
