import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import ConfirmCloseDialog from "@/components/erp/ConfirmCloseDialog";
import { useToast } from "@/components/ui/use-toast";

const INITIAL = {
  amount: 0,
  bank_account: "",
  reference_number: "",
  transaction_date: new Date().toISOString().split("T")[0],
  notes: "",
};

export default function CashDepositDialog({ open, onOpenChange, storeId, onSaved }) {
  const [form, setForm] = useState(INITIAL);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const dirty = JSON.stringify(form) !== JSON.stringify(INITIAL);

  const reset = () => setForm(INITIAL);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.amount || Number(form.amount) <= 0) {
      toast({ title: "Enter deposit amount", variant: "destructive" });
      return;
    }
    if (!form.bank_account) {
      toast({ title: "Enter bank account", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await base44.entities.BankTransaction.create({
        transaction_date: form.transaction_date,
        amount: Number(form.amount),
        type: "credit",
        bank_account: form.bank_account,
        reference_number: form.reference_number,
        description: `Cash deposit to bank${storeId ? ` (store)` : ""}`,
        matched_entity_type: "transaction",
        status: "matched",
        notes: form.notes || "Cash deposited to bank from store counter",
      });
      toast({ title: "Cash deposit logged", description: `₹${Number(form.amount).toLocaleString()} → ${form.bank_account}` });
      reset();
      onOpenChange(false);
      onSaved?.();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ConfirmCloseDialog open={open} onOpenChange={onOpenChange} isDirty={dirty}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Landmark className="h-4 w-4" /> Cash Deposit to Bank
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Amount (₹) *</Label>
            <Input
              type="number"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
              required
              autoFocus
            />
          </div>
          <div>
            <Label>Bank Account *</Label>
            <Input
              value={form.bank_account}
              onChange={(e) => setForm({ ...form, bank_account: e.target.value })}
              placeholder="e.g. HDFC Current — 1234"
              required
            />
          </div>
          <div>
            <Label>Reference / Slip No.</Label>
            <Input
              value={form.reference_number}
              onChange={(e) => setForm({ ...form, reference_number: e.target.value })}
              placeholder="Deposit slip reference (optional)"
            />
          </div>
          <div>
            <Label>Date</Label>
            <Input
              type="date"
              value={form.transaction_date}
              onChange={(e) => setForm({ ...form, transaction_date: e.target.value })}
            />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Log Deposit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </ConfirmCloseDialog>
  );
}