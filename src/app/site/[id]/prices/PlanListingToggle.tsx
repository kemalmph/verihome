"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setPlanListed } from "@/lib/actions/marketplace-listing-actions";

/**
 * "Tayang di marketplace" for one membership plan of this site (Tahap 1).
 * The server refuses with every reason the gate finds (price, ESTIMASI, a
 * description in the notes); they are shown under the checkbox.
 */
export function PlanListingToggle({ planId, name, listed }: { planId: string; name: string; listed: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(listed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [, startTransition] = useTransition();
  return (
    <div className="mt-3" data-plan-listing={name}>
      <label className="inline-flex items-center gap-2 text-sm text-ink-2">
        <input type="checkbox" checked={on} disabled={busy} className="rounded border-line-strong"
          onChange={async (e) => {
            const want = e.target.checked;
            setOn(want); setBusy(true); setError(""); setProblems([]);
            const res = await setPlanListed(planId, want);
            setBusy(false);
            if ("error" in res) {
              setOn(!want);
              setError(res.error);
              setProblems(("problems" in res && res.problems) || []);
              return;
            }
            startTransition(() => router.refresh());
          }} />
        Tayang di marketplace
      </label>
      {error && (
        <div className="mt-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2" data-listing-error>
          {error}
          {problems.length > 0 && <ul className="list-disc ml-5 mt-1">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}
