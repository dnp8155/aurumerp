import React, { useState } from "react";
import { ScanSearch, Loader2, AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";

/**
 * RentalConditionCompare
 * Triggers the rentalConditionCompare backend function to compare handover
 * vs return photos using a vision LLM, and renders the damage assessment.
 * Calls onResult(report) so the parent can auto-fill damage charge and persist the report.
 */
const SEVERITY_STYLES = {
  none: { color: "text-emerald-700 bg-emerald-50 border-emerald-200", icon: CheckCircle2, label: "No Damage" },
  minor: { color: "text-amber-700 bg-amber-50 border-amber-200", icon: ShieldAlert, label: "Minor" },
  moderate: { color: "text-orange-700 bg-orange-50 border-orange-200", icon: ShieldAlert, label: "Moderate" },
  severe: { color: "text-red-700 bg-red-50 border-red-200", icon: AlertTriangle, label: "Severe" },
};

export default function RentalConditionCompare({ rentalId, handoverImages, returnImages, onResult }) {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const { toast } = useToast();

  const canCompare = (handoverImages?.length || 0) > 0 && (returnImages?.length || 0) > 0;

  const handleCompare = async () => {
    if (!canCompare) {
      toast({ title: "Handover aur return dono photos chahiye", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const res = await base44.functions.invoke("rentalConditionCompare", {
        rental_id: rentalId,
        handover_images: handoverImages,
        return_images: returnImages,
      });
      const data = res.data || res;
      if (data.error) {
        toast({ title: "Compare failed", description: data.error, variant: "destructive" });
        return;
      }
      const r = data.report;
      setReport(r);
      onResult?.(r);
      toast({
        title: r.damaged ? "Damage detected" : "No new damage",
        description: r.damage_description,
        variant: r.damaged ? "destructive" : "default",
      });
    } catch (err) {
      toast({ title: "Compare failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const sev = report ? SEVERITY_STYLES[report.severity] || SEVERITY_STYLES.none : null;
  const SevIcon = sev?.icon;

  return (
    <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-violet-900">
          <ScanSearch className="h-4 w-4" />
          AI Condition Check (Handover vs Return)
        </div>
        <Button size="sm" variant="outline" onClick={handleCompare} disabled={loading || !canCompare}>
          {loading ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <ScanSearch className="mr-1 h-3.5 w-3.5" />}
          {loading ? "Comparing..." : "Compare Photos"}
        </Button>
      </div>

      {!canCompare && (
        <p className="text-xs text-muted-foreground">
          Handover aur return dono ki photos upload hone pe compare hoga.
        </p>
      )}

      {report && (
        <div className={`rounded-md border p-2.5 text-sm ${sev.color}`}>
          <div className="flex items-center gap-1.5 font-semibold mb-1">
            <SevIcon className="h-4 w-4" />
            {sev.label} · Confidence {report.confidence}%
          </div>
          <p className="text-xs leading-relaxed">{report.damage_description}</p>
          {report.affected_parts?.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {report.affected_parts.map((p, i) => (
                <span key={i} className="rounded bg-white/60 px-1.5 py-0.5 text-[11px] font-medium">{p}</span>
              ))}
            </div>
          )}
          {report.recommendation && (
            <p className="mt-1.5 text-xs italic">Recommendation: {report.recommendation}</p>
          )}
        </div>
      )}
    </div>
  );
}