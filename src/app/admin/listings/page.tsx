import Link from "next/link";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission, requirePermissionOrRedirect } from "@/lib/auth/guards";
import { PIPELINE_STAGES, statusColor, statusLabel } from "@/lib/pipeline";
import { StatusSelect } from "./StatusSelect";
import { DeleteButton } from "./DeleteButton";

async function createNewProperty() {
  "use server";
  await requirePermission("listings.manage");

  const admin = createAdminClient();
  const slug = `new-property-${Date.now().toString(36)}`;
  const { data, error } = await admin
    .from("properties")
    .insert({ name: "New Property", slug, status: "new_lead", submission_type: "internal" })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to create property");
  redirect(`/admin/listings/${data.id}/build`);
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusColor(status)}`}>
      {statusLabel(status)}
    </span>
  );
}

interface AdminListingsPageProps {
  searchParams: Promise<{ status?: string }>;
}

// Pipeline stages shown as filter tabs (in SOP order, with separator before terminal states)
const FILTER_TABS = [
  { value: "all", label: "All" },
  ...PIPELINE_STAGES,
];

export default async function AdminListingsPage({ searchParams }: AdminListingsPageProps) {
  await requirePermissionOrRedirect(["listings.manage"]);
  const { status } = await searchParams;
  const admin = createAdminClient();

  // Counts per stage for the pipeline summary
  const { data: allProperties } = await admin
    .from("properties")
    .select("id, name, slug, area, property_type, price_monthly, status, created_at")
    .order("created_at", { ascending: false });

  const all = allProperties ?? [];

  // Count per status
  const counts: Record<string, number> = {};
  for (const p of all) counts[p.status] = (counts[p.status] ?? 0) + 1;

  // Active pipeline (not closed/archived)
  const activeStages = ["new_lead", "owner_approved", "survey_scheduled", "survey_completed", "draft", "approved"];
  const activePipeline = PIPELINE_STAGES.filter((s) => activeStages.includes(s.value));

  // Filtered table rows
  const filtered = status && status !== "all" ? all.filter((p) => p.status === status) : all;

  return (
    <div className="flex min-h-screen bg-canvas">
      <AppSidebar activeHref="/admin/listings" />
      <main className="flex-1 min-w-0 ml-0 md:ml-(--sidebar-w) md:transition-[margin] p-6 md:p-12 pt-20 md:pt-12">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-ink">Listings Pipeline</h1>
            <p className="text-ink-2 mt-1">{all.length} total · {counts["live"] ?? 0} live</p>
          </div>
          <form action={createNewProperty}>
            <button
              type="submit"
              className="bg-brand text-white px-5 py-2.5 rounded-lg font-medium text-sm hover:opacity-90 flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-lg">add</span>
              New Property
            </button>
          </form>
        </div>

        {/* Pipeline stage summary */}
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3 mb-8">
          {activePipeline.map((stage, i) => (
            <Link
              key={stage.value}
              href={`/admin/listings?status=${stage.value}`}
              className={`bg-white rounded-xl border p-4 text-center hover:border-brand transition-colors ${
                status === stage.value ? "border-brand ring-1 ring-brand" : "border-line-strong"
              }`}
            >
              <div className="text-2xl font-bold text-ink">{counts[stage.value] ?? 0}</div>
              <div className="text-xs text-ink-3 mt-0.5 leading-tight">{stage.label}</div>
              {i < activePipeline.length - 1 && (
                <div className="text-line-strong text-xs mt-1">↓</div>
              )}
            </Link>
          ))}
        </div>

        {/* Live + terminal stage quick stats */}
        <div className="flex gap-3 mb-8">
          {[
            { value: "live",     label: "Live on site" },
            { value: "closed",   label: "Closed leads" },
            { value: "archived", label: "Archived" },
          ].map((s) => (
            <Link
              key={s.value}
              href={`/admin/listings?status=${s.value}`}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm transition-colors ${
                status === s.value
                  ? "border-brand bg-white text-brand-ink font-semibold"
                  : "border-line-strong bg-white text-ink-2 hover:border-brand"
              }`}
            >
              <StatusBadge status={s.value} />
              <span className="font-bold">{counts[s.value] ?? 0}</span>
              <span className="text-ink-3">{s.label}</span>
            </Link>
          ))}
          <Link
            href="/admin/listings"
            className={`ml-auto px-4 py-2 rounded-lg border text-sm transition-colors ${
              !status || status === "all"
                ? "border-brand bg-white text-brand-ink font-semibold"
                : "border-line-strong bg-white text-ink-2 hover:border-brand"
            }`}
          >
            View all
          </Link>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-line shadow-card overflow-x-auto">
          <table className="w-full min-w-max">
            <thead>
              <tr className="bg-canvas border-b border-line-strong">
                {["Property", "Area", "Price", "Stage", "Added", "Actions"].map((h) => (
                  <th key={h} className="text-left px-6 py-4 text-xs font-bold text-ink-2 uppercase tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-strong">
              {filtered.map((p) => {
                const price = p.price_monthly
                  ? `IDR ${new Intl.NumberFormat("id-ID").format(p.price_monthly)}`
                  : "—";
                const added = new Date(p.created_at).toLocaleDateString("en-GB", {
                  day: "numeric", month: "short", year: "numeric",
                });
                return (
                  <tr key={p.id} className="hover:bg-canvas transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-ink text-sm">{p.name}</p>
                      <p className="text-xs text-ink-2 capitalize">{p.property_type ?? "—"}</p>
                    </td>
                    <td className="px-6 py-4 text-sm text-ink">{p.area ?? "—"}</td>
                    <td className="px-6 py-4 text-sm font-medium text-brand-ink">{price}</td>
                    <td className="px-6 py-4">
                      <StatusSelect propertyId={p.id} currentStatus={p.status} />
                    </td>
                    <td className="px-6 py-4 text-xs text-ink-3">{added}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {p.status === "live" && (
                          <Link href={`/listings/${p.slug}`} target="_blank" className="text-ink-3 hover:text-brand-ink text-xs">
                            View
                          </Link>
                        )}
                        <Link href={`/admin/listings/${p.id}/build`} className="text-brand-ink text-sm font-medium hover:underline">
                          Edit
                        </Link>
                        <DeleteButton propertyId={p.id} propertyName={p.name} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-ink-3">
                    No listings in this stage.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
