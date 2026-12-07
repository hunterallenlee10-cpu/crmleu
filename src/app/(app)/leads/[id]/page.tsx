import type { Metadata } from "next";
import { ArrowUpRight, Ban, Eye, History, Mail, MessageSquare, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { StageBadge } from "@/components/badges";
import { LeadForm } from "@/components/lead-form";
import { getProfile } from "@/lib/auth";
import { formatDate, formatDateTime, todayNY } from "@/lib/dates";
import { formatPhone } from "@/lib/normalize";
import { createClient } from "@/lib/supabase/server";
import { SERVICE_INTERESTS, type Activity, type ActivityType, type Lead } from "@/lib/types";
import { getNiches } from "@/lib/niches";
import { updateLead } from "../actions";
import { AdminLeadControls } from "./admin-controls";
import { FollowUpControl } from "./follow-up-control";
import { AddNote, HistoryEntry } from "./history";
import { QuickLog } from "./quick-log";
import { StageControl } from "./stage-control";

export const metadata: Metadata = { title: "Lead" };

const ACTIVITY_LABELS: Record<ActivityType, string> = {
  call: "Call",
  text: "Text",
  email: "Email",
  meeting: "Meeting",
  note: "Note",
  stage_change: "Stage",
  reassignment: "Reassigned",
};

// Stage changes and reassignments are the audit trail, so they stay locked.
const EDITABLE_TYPES = new Set<ActivityType>(["call", "text", "email", "meeting", "note"]);

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const profile = await getProfile();
  const isAdmin = profile.role === "admin";
  const { id } = await params;
  const supabase = await createClient();

  // Everyone on the team can read any lead; only its owner (or an admin) can
  // change it, which the database enforces too.
  const { data: lead } = await supabase.from("leads").select("*").eq("id", id).maybeSingle<Lead>();
  if (!lead) notFound();

  const [{ data: activities }, { data: team }, niches] = await Promise.all([
    supabase
      .from("activities")
      .select("*")
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .returns<Activity[]>(),
    supabase.from("team_members").select("id, full_name, active"),
    getNiches(supabase),
  ]);

  const names = new Map((team ?? []).map((m) => [m.id as string, m.full_name as string]));
  const assignees = (team ?? [])
    .filter((m) => m.active)
    .map((m) => ({ value: m.id as string, label: m.full_name as string }));
  const canEdit = isAdmin || lead.owner_id === profile.id;
  const ownerName = lead.owner_id ? names.get(lead.owner_id) ?? "Someone" : null;
  const today = todayNY();
  const place = [lead.city, lead.state].filter(Boolean).join(", ");
  const tel = lead.phone ? `+1${lead.phone}` : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Header */}
      <div className="space-y-3 pb-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="page-title">{lead.business_name}</h1>
          <StageBadge stage={lead.stage} />
        </div>
        <p className="text-muted">
          {[lead.contact_name, place, lead.niche].filter(Boolean).join(" · ")}
        </p>
        {lead.phone && <p className="text-lg font-medium">{formatPhone(lead.phone)}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {lead.email && <a href={`mailto:${lead.email}`} className={LINK_PILL}><Mail aria-hidden="true" className="size-3.5 text-muted" strokeWidth={1.75} />{lead.email}</a>}
          {lead.website && <a href={externalUrl(lead.website)} target="_blank" rel="noreferrer" className={LINK_PILL}>Website <ArrowUpRight aria-hidden="true" className="size-3.5 text-muted" strokeWidth={1.75} /></a>}
          {lead.spec_site_url && <a href={externalUrl(lead.spec_site_url)} target="_blank" rel="noreferrer" className={LINK_PILL}>Spec site <ArrowUpRight aria-hidden="true" className="size-3.5 text-muted" strokeWidth={1.75} /></a>}
          {lead.service_interest && (
            <span className="px-1 text-label text-muted">
              Interested in {SERVICE_INTERESTS.find((s) => s.value === lead.service_interest)?.label.toLowerCase()}
            </span>
          )}
        </div>
        {lead.stage === "won" && lead.won_date && (
          <p className="pill pill-success">
            Won {formatDate(lead.won_date, today)} · ${Number(lead.deal_value).toLocaleString("en-US")}
          </p>
        )}
        {lead.stage === "lost" && lead.lost_reason && (
          <p className="pill pill-danger whitespace-normal">Lost: {lead.lost_reason}</p>
        )}
      </div>

      {!canEdit && (
        <div className="flex gap-3 rounded-card border border-line bg-surface-2 p-4">
          <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted" strokeWidth={1.75} />
          <p className="text-label text-muted">
            {ownerName ? (
              <>This is <span className="font-medium text-fg">{ownerName}</span>&apos;s lead. You can look at it, but only they can change it.</>
            ) : (
              <>This lead isn&apos;t assigned to anyone yet. You can look at it, but only an admin can change it.</>
            )}
          </p>
        </div>
      )}

      {/* Call / text, or a do-not-contact warning */}
      {lead.do_not_contact ? (
        <div role="alert" className="flex gap-3 rounded-card border border-danger/30 bg-danger/[0.08] p-4 text-danger">
          <Ban aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
          <div>
            <p className="font-semibold">Do not contact</p>
            <p className="mt-0.5 text-label">This business asked not to be contacted. Don&apos;t call or text them.</p>
          </div>
        </div>
      ) : !canEdit ? null : tel ? (
        <div className="grid grid-cols-2 gap-3">
          <a href={`tel:${tel}`} className="btn btn-primary min-h-12 text-base sm:min-h-12"><Phone aria-hidden="true" className="size-4" strokeWidth={2} />Call</a>
          <a href={`sms:${tel}`} className="btn btn-secondary min-h-12 text-base sm:min-h-12"><MessageSquare aria-hidden="true" className="size-4" strokeWidth={2} />Text</a>
        </div>
      ) : (
        <div className="empty py-5">
          <Phone aria-hidden="true" className="empty-icon" strokeWidth={1.75} />
          <p>No phone number yet. Add one below.</p>
        </div>
      )}

      {canEdit ? (
        <>
          <Section title="Next follow-up">
            <FollowUpControl leadId={lead.id} date={lead.next_follow_up} today={today} />
          </Section>

          <Section title="Log activity">
            <QuickLog leadId={lead.id} />
          </Section>

          <Section title="Stage">
            <StageControl leadId={lead.id} stage={lead.stage} dealValue={lead.deal_value} />
          </Section>
        </>
      ) : (
        <Section title="Next follow-up">
          <p className="text-sm">{lead.next_follow_up ? formatDate(lead.next_follow_up, today) : <span className="text-muted">None set</span>}</p>
        </Section>
      )}

      <Section title="History">
        {canEdit && <AddNote leadId={lead.id} />}
        {(activities ?? []).length === 0 ? (
          <div className="empty py-6">
            <History aria-hidden="true" className="empty-icon" strokeWidth={1.75} />
            <p>Nothing logged yet.</p>
          </div>
        ) : (
          <ol>
            {(activities ?? []).map((a) => (
              <HistoryEntry
                key={a.id}
                id={a.id}
                label={ACTIVITY_LABELS[a.type]}
                meta={`${a.user_id ? names.get(a.user_id) ?? "Someone" : "System"} · ${formatDateTime(a.created_at)}`}
                body={a.body}
                edited={!!a.edited_at}
                isNote={a.type === "note"}
                canEdit={EDITABLE_TYPES.has(a.type) && (isAdmin || (a.user_id === profile.id && lead.owner_id === profile.id))}
                canDelete={isAdmin}
              />
            ))}
          </ol>
        )}
      </Section>

      <Section title="Details">
        {canEdit ? (
          <LeadForm action={updateLead.bind(null, lead.id)} lead={lead} niches={niches} submitLabel="Save changes" />
        ) : (
          <ReadOnlyDetails lead={lead} owner={ownerName ?? "Unassigned"} />
        )}
      </Section>

      {isAdmin && (
        <Section title="Admin">
          <p className="text-label text-muted">
            Owner: <span className="text-fg">{lead.owner_id ? names.get(lead.owner_id) ?? "Unknown" : "Unassigned"}</span>
            {" · "}Source: <span className="text-fg">{lead.source}</span>
          </p>
          <AdminLeadControls leadId={lead.id} ownerId={lead.owner_id} assignees={assignees} />
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// What the edit form shows, as plain text, for people who can't edit the lead.
function ReadOnlyDetails({ lead, owner }: { lead: Lead; owner: string }) {
  const rows: [string, React.ReactNode][] = [
    ["Owner", owner],
    ["Business name", lead.business_name],
    ["Contact name", lead.contact_name],
    ["Phone", lead.phone ? formatPhone(lead.phone) : null],
    ["Email", lead.email],
    ["Website", lead.website],
    ["City", lead.city],
    ["State", lead.state],
    ["Niche", lead.niche],
    ["Service interest", SERVICE_INTERESTS.find((s) => s.value === lead.service_interest)?.label],
    ["Deal value", lead.deal_value != null ? `$${Number(lead.deal_value).toLocaleString("en-US")}` : null],
    ["Spec site", lead.spec_site_url],
    ["Do not contact", lead.do_not_contact ? "Yes" : "No"],
  ];
  return (
    <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-label text-muted">{label}</dt>
          <dd className="mt-0.5 break-words">{value || <span className="text-muted">None</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

const LINK_PILL =
  "inline-flex min-h-9 items-center gap-1.5 rounded-control border border-line bg-surface px-2.5 text-label font-medium text-fg transition-colors duration-150 hover:border-line-strong hover:bg-surface-2 sm:min-h-8";

function externalUrl(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}
