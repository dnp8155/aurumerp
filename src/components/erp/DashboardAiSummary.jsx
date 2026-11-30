import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Sparkles, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";

export default function DashboardAiSummary() {
  const [summary, setSummary] = useState("");
  const [scope, setScope] = useState("today");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const generate = async (s = scope) => {
    setScope(s);
    setLoading(true);
    try {
      const res = await base44.functions.invoke("dashboardAiSummary", { scope: s });
      const data = res.data || res;
      if (data.error) {
        toast({ title: "Summary failed", description: data.error, variant: "destructive" });
        return;
      }
      setSummary(data.summary || "No summary available.");
    } catch (err) {
      toast({ title: "Summary failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-neutral-200 bg-gradient-to-br from-violet-50/60 to-white p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold flex items-center gap-2"><Sparkles className="h-4 w-4 text-violet-600" /> AI Business Summary</h3>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border bg-white p-0.5">
            <button
              type="button"
              onClick={() => generate("today")}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${scope === "today" ? "bg-neutral-900 text-white" : "text-muted-foreground"}`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => generate("week")}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${scope === "week" ? "bg-neutral-900 text-white" : "text-muted-foreground"}`}
            >
              This Week
            </button>
          </div>
          {summary && (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => generate()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          )}
        </div>
      </div>
      {loading ? (
        <div className="space-y-2">
          <div className="h-3 w-3/4 rounded bg-violet-100 animate-pulse" />
          <div className="h-3 w-1/2 rounded bg-violet-100 animate-pulse" />
        </div>
      ) : summary ? (
        <p className="text-sm text-foreground leading-relaxed">{summary}</p>
      ) : (
        <p className="text-sm text-muted-foreground">Tap Today or This Week to generate a plain-language insight from your sales, expenses, payables and stock.</p>
      )}
    </div>
  );
}