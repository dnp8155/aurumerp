import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Check, X, ShieldCheck, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { format } from "date-fns";

const STAGES = [
  { key: "procurement", label: "Procurement", role: "Procurement", desc: "PO created" },
  { key: "accounts_review", label: "Accounts", role: "Accounts", desc: "Budget review" },
  { key: "vendor_shared", label: "Vendor", role: "Vendor", desc: "PO shared" },
  { key: "pm_confirm", label: "Purchase Mgr", role: "Purchase Manager", desc: "Final confirm" },
  { key: "approved", label: "Approved", role: "Purchase Manager", desc: "Locked" },
];

const stageIndex = (stage) => STAGES.findIndex((s) => s.key === stage);

export default function POApprovalChain({ po, onUpdated }) {
  const { toast } = useToast();
  const [approver, setApprover] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const chain = po.approval_chain || [];
  const current = stageIndex(po.approval_stage || "procurement");
  const isRejected = po.approval_stage === "rejected" || po.status === "rejected";
  const isApproved = po.approval_stage === "approved" || po.status === "approved";

  const pushStep = (existing, step, role, status, name, note) => [
    ...existing,
    { step, role, status, approver: name || "—", date: new Date().toISOString(), comment: note || "" },
  ];

  const advance = async (action) => {
    if (!approver.trim()) {
      toast({ title: "Enter your name", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const baseUpdate = {};
      let newStage = po.approval_stage;
      let newStatus = po.status;
      let stepLabel = "";
      let note = comment;

      if (action === "accounts_approve") {
        newStage = "vendor_shared";
        stepLabel = "Accounts Review";
        Object.assign(baseUpdate, {
          accounts_approved_by: approver,
          accounts_approved_date: now,
          approval_stage: newStage,
          vendor_shared: true,
          vendor_shared_date: now,
        });
      } else if (action === "pm_approve") {
        newStage = "approved";
        newStatus = "approved";
        stepLabel = "Purchase Manager Confirm";
        Object.assign(baseUpdate, {
          pm_approved_by: approver,
          pm_approved_date: now,
          approval_stage: newStage,
          status: newStatus,
          approved_by: approver,
          approved_date: now,
          approval_locked: true,
        });
      } else if (action === "reject") {
        newStage = "rejected";
        newStatus = "rejected";
        stepLabel = "Reject";
        Object.assign(baseUpdate, { approval_stage: newStage, status: newStatus });
      }

      const newChain = pushStep(chain, stepLabel, STAGES[current]?.role || "", action === "reject" ? "rejected" : "approved", approver, note);
      baseUpdate.approval_chain = newChain;

      await base44.entities.PurchaseOrder.update(po.id, baseUpdate);
      toast({ title: action === "reject" ? "PO rejected" : "Approval step done", description: `${stepLabel} — by ${approver}` });
      setApprover("");
      setComment("");
      onUpdated?.();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const canAccountsAct = po.approval_stage === "accounts_review" || (po.approval_stage === "procurement" && po.status === "pending_approval");
  const canPMAct = po.approval_stage === "pm_confirm" || po.approval_stage === "vendor_shared";

  return (
    <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold">Approval Chain</h4>
        <span className={`text-xs px-2 py-0.5 rounded-full ${isApproved ? "bg-emerald-100 text-emerald-700" : isRejected ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
          {isApproved ? "Approved & Locked" : isRejected ? "Rejected" : `Stage: ${STAGES[current]?.label || po.approval_stage}`}
        </span>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {STAGES.map((s, i) => {
          const done = i < current || isApproved;
          const activeNow = i === current && !isApproved && !isRejected;
          return (
            <div key={s.key} className="flex items-center gap-1 shrink-0">
              <div className={`flex flex-col items-center gap-1 px-2 py-1 rounded-lg ${done ? "text-emerald-600" : activeNow ? "text-primary bg-primary/10" : "text-muted-foreground"}`}>
                <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border ${done ? "border-emerald-500 bg-emerald-50" : activeNow ? "border-primary" : "border-muted"}`}>
                  {done ? <Check className="h-4 w-4" /> : i + 1}
                </div>
                <span className="text-[10px] font-medium">{s.label}</span>
              </div>
              {i < STAGES.length - 1 && <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />}
            </div>
          );
        })}
      </div>

      {chain.length > 0 && (
        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {chain.map((c, i) => (
            <div key={i} className="flex items-start gap-2 text-xs border-l-2 pl-2 py-1" style={{ borderColor: c.status === "rejected" ? "#ef4444" : "#10b981" }}>
              <div>
                <p className="font-medium">{c.step} — {c.status === "rejected" ? "Rejected" : "Approved"} by {c.approver}</p>
                <p className="text-muted-foreground">{c.date ? format(new Date(c.date), "dd MMM yyyy, HH:mm") : ""}{c.comment ? ` — ${c.comment}` : ""}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {po.approval_locked && (
        <p className="text-xs text-emerald-600 flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> This PO is locked. No further edits allowed.</p>
      )}

      {!isApproved && !isRejected && (
        <div className="space-y-2 pt-2 border-t">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Your Name / Role *</Label>
              <Input value={approver} onChange={(e) => setApprover(e.target.value)} placeholder="e.g. Ramesh (Accounts)" className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs">Comment (optional)</Label>
              <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Note for next step" className="h-8 text-sm" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canAccountsAct && (
              <Button size="sm" onClick={() => advance("accounts_approve")} disabled={busy}>
                <Check className="mr-1 h-3.5 w-3.5" /> Accounts Approve & Share to Vendor
              </Button>
            )}
            {canPMAct && (
              <Button size="sm" onClick={() => advance("pm_approve")} disabled={busy} className="bg-emerald-600 hover:bg-emerald-700">
                <ShieldCheck className="mr-1 h-3.5 w-3.5" /> PM Confirm & Lock
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => advance("reject")} disabled={busy} className="text-red-600">
              <X className="mr-1 h-3.5 w-3.5" /> Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}