import type { Metadata } from "next";
import Link from "next/link";
import { todayNY } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { getTeam } from "@/lib/team";
import { STAGES, type ActivityType, type Stage } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

type StageCount = { owner_id: string | null; stage: Stage; lead_count: number };
type ActivityCount = { user_id: string; type: ActivityType; activity_count: number };
type WonRow = { owner_id: string | null; deals: number; revenue: number };

const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// Admin dashboard. The admin layout already checked the role, and the
// dashboard_* functions run under RLS, so only admins get everyone's numbers.
export default async function DashboardPage() {
  const supabase = await createClient();
  const [team, stageRes, activityRes, wonRes, wonAllRes] = await Promise.all([
    getTeam(supabase),
    supabase.rpc("dashboard_stage_counts"),
    supabase.rpc("dashboard_activity_counts"),
    supabase.rpc("dashboard_won_this_month"),
    supabase.rpc("dashboard_won_all_time"),
  ]);
  const stageCounts = (stageRes.data ?? []) as StageCount[];
  const activityCounts = (activityRes.data ?? []) as ActivityCount[];
  const won = (wonRes.data ?? []) as WonRow[];
  const wonAll = (wonAllRes.data ?? []) as WonRow[];

  // Rows: everyone who owns leads or did something, plus active reps.
  const people = team.filter(
    (m) =>
      m.active ||
      stageCounts.some((s) => s.owner_id === m.id) ||
      activityCounts.some((a) => a.user_id === m.id) ||
      wonAll.some((w) => w.owner_id === m.id),
  );
  const hasUnassigned = stageCounts.some((s) => s.owner_id === null);

  const leadsFor = (ownerId: string | null, stage?: Stage) =>
    stageCounts
      .filter((s) => s.owner_id === ownerId && (!stage || s.stage === stage))
      .reduce((sum, s) => sum + Number(s.lead_count), 0);
  const activitiesFor = (userId: string, types?: ActivityType[]) =>
    activityCounts
      .filter((a) => a.user_id === userId && (!types || types.includes(a.type)))
      .reduce((sum, a) => sum + Number(a.activity_count), 0);
  const wonFor = (ownerId: string) => won.find((w) => w.owner_id === ownerId);
  const wonAllFor = (ownerId: string | null) => wonAll.find((w) => w.owner_id === ownerId);

  const totalDeals = won.reduce((s, w) => s + Number(w.deals), 0);
  const totalRevenue = won.reduce((s, w) => s + Number(w.revenue), 0);
  const allTimeDeals = wonAll.reduce((s, w) => s + Number(w.deals), 0);
  const allTimeRevenue = wonAll.reduce((s, w) => s + Number(w.revenue), 0);
  const unassignedWon = wonAllFor(null);
  const totalActivities = activityCounts.reduce((s, a) => s + Number(a.activity_count), 0);

  const month = new Date(`${todayNY()}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });

  return (
    <div className="space-y-10">
      {/* Headline + tiles */}
      <section className="grid gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
        <div className="grid grid-cols-2 gap-px lg:col-span-2">
          <div className="flex flex-col justify-between bg-surface p-4 sm:p-5">
            <p className="text-xs leading-snug text-muted sm:text-label">Revenue won in {month}</p>
            <p className="mt-2 text-xl font-semibold tracking-tight">
              {money(totalRevenue)}
            </p>
          </div>
          <div className="flex flex-col justify-between bg-surface p-4 sm:p-5">
            <p className="text-xs leading-snug text-muted sm:text-label">All-time revenue</p>
            <p className="mt-2 text-xl font-semibold tracking-tight">
              {money(allTimeRevenue)}
            </p>
            <p className="mt-1 text-xs text-muted">
              {allTimeDeals.toLocaleString("en-US")} {allTimeDeals === 1 ? "deal" : "deals"} won
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-px lg:col-span-2">
          <Tile label={`Deals won in ${month}`} value={totalDeals.toLocaleString("en-US")} />
          <Tile label="Activities this week" value={totalActivities.toLocaleString("en-US")} />
        </div>
      </section>

      {/* Leads per stage per rep */}
      <Table title="Leads by stage" caption="Every lead each person owns right now.">
        <thead>
          <tr>
            <Th left>Owner</Th>
            {STAGES.map((s) => <Th key={s.value}>{s.label}</Th>)}
            <Th>Total</Th>
          </tr>
        </thead>
        <tbody>
          {people.map((m) => (
            <tr key={m.id}>
              <Td left>
                <Link href={`/leads?owner=${m.id}`} className="rounded-[4px] underline-offset-4 hover:underline">{m.full_name}</Link>
                {!m.active && <span className="pill pill-danger ml-2">inactive</span>}
              </Td>
              {STAGES.map((s) => <Td key={s.value}>{leadsFor(m.id, s.value) || "–"}</Td>)}
              <Td strong>{leadsFor(m.id)}</Td>
            </tr>
          ))}
          {hasUnassigned && (
            <tr>
              <Td left><Link href="/leads?owner=unassigned" className="rounded-[4px] underline-offset-4 hover:underline">Unassigned</Link></Td>
              {STAGES.map((s) => <Td key={s.value}>{leadsFor(null, s.value) || "–"}</Td>)}
              <Td strong>{leadsFor(null)}</Td>
            </tr>
          )}
        </tbody>
      </Table>

      {/* Activities this week */}
      <Table title="Activities this week" caption="Monday to today, New York time.">
        <thead>
          <tr>
            <Th left>Rep</Th>
            <Th>Calls</Th>
            <Th>Texts</Th>
            <Th>Notes</Th>
            <Th>Other</Th>
            <Th>Total</Th>
          </tr>
        </thead>
        <tbody>
          {people.map((m) => (
            <tr key={m.id}>
              <Td left>{m.full_name}</Td>
              <Td>{activitiesFor(m.id, ["call"])}</Td>
              <Td>{activitiesFor(m.id, ["text"])}</Td>
              <Td>{activitiesFor(m.id, ["note"])}</Td>
              <Td>{activitiesFor(m.id, ["email", "meeting", "stage_change", "reassignment"])}</Td>
              <Td strong>{activitiesFor(m.id)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>

      {/* Won this month and all time */}
      <Table title="Deals won" caption={`Deals marked Won, in ${month} by won date and all time.`}>
        <thead>
          <tr>
            <Th left>Rep</Th>
            <Th>{month} deals</Th>
            <Th>{month} revenue</Th>
            <Th>All-time deals</Th>
            <Th>All-time revenue</Th>
          </tr>
        </thead>
        <tbody>
          {people.map((m) => {
            const w = wonFor(m.id);
            const all = wonAllFor(m.id);
            return (
              <tr key={m.id}>
                <Td left>{m.full_name}</Td>
                <Td>{Number(w?.deals ?? 0)}</Td>
                <Td>{money(Number(w?.revenue ?? 0))}</Td>
                <Td>{Number(all?.deals ?? 0)}</Td>
                <Td>{money(Number(all?.revenue ?? 0))}</Td>
              </tr>
            );
          })}
          {unassignedWon && (
            <tr>
              <Td left>Unassigned</Td>
              <Td>{Number(won.find((w) => w.owner_id === null)?.deals ?? 0)}</Td>
              <Td>{money(Number(won.find((w) => w.owner_id === null)?.revenue ?? 0))}</Td>
              <Td>{Number(unassignedWon.deals)}</Td>
              <Td>{money(Number(unassignedWon.revenue))}</Td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t border-line-strong">
            <Td left strong>Total</Td>
            <Td strong>{totalDeals}</Td>
            <Td strong>{money(totalRevenue)}</Td>
            <Td strong>{allTimeDeals}</Td>
            <Td strong>{money(allTimeRevenue)}</Td>
          </tr>
        </tfoot>
      </Table>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col justify-between bg-surface p-4 sm:p-5">
      <p className="text-xs leading-snug text-muted sm:text-label">{label}</p>
      <p className="mt-2 text-base font-semibold sm:text-lg">{value}</p>
    </div>
  );
}

function Table({ title, caption, children }: { title: string; caption: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="section-title">{title}</h2>
        <p className="mt-0.5 text-sm text-muted">{caption}</p>
      </div>
      <div className="table-wrap">
        <table className="data-table">{children}</table>
      </div>
    </section>
  );
}

function Th({ children, left }: { children: React.ReactNode; left?: boolean }) {
  return (
    <th className={left ? "sticky left-0 z-[1] text-left" : "text-right"}>
      {children}
    </th>
  );
}

function Td({ children, left, strong }: { children?: React.ReactNode; left?: boolean; strong?: boolean }) {
  return (
    // The name column stays put while the numbers scroll sideways on phones.
    <td className={`${left ? "sticky left-0 bg-surface text-left font-medium" : "text-right"} ${strong ? "font-semibold" : left ? "" : "text-muted"}`}>{children}</td>
  );
}
