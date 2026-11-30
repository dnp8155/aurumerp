import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Coffee, Wrench, Settings, Zap, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import ConfirmCloseDialog from "@/components/erp/ConfirmCloseDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";

const QUICK_CATEGORIES = [
  { value: "tea_snacks", label: "Tea / Snacks", icon: Coffee },
  { value: "repair", label: "Repair", icon: Wrench },
  { value: "maintenance", label: "Maintenance", icon: Settings },
  { value: "utilities", label: "Utilities", icon: Zap },
  { value: "miscellaneous", label: "Other", icon: MoreHorizontal },
];

const INITIAL = {
  category: "tea_snacks",
  description: "",
  amount: 0,
  payment_mode: "cash",
  expense_date: new Date().toISOString().split("T")[0],
  notes: "",
};

export default function QuickExpenseDialog({ open, onOpenChange, storeId, stores, onSaved }) {
  const [form, setForm] = useState(INITIAL);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const dirty = JSON.stringify(form) !== JSON.stringify(INITIAL);

  const reset = () => setForm(INITIAL);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.amount || Number(form.amount) <= 0) {
      toast({ title: "Enter amount", variant: "destructive" });
      return;
    }
    if (!form.description.trim()) {
      toast({ title: "Description required", description: "Enter what the expense was for.", variant: "destructive" });
      return;
    }
    if (!form.expense_date) {
      toast({ title: "Date required", description: "Pick the expense date.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const store = stores.find((s) => s.id === storeId);
      const expenseNumber = `EXP-${Date.now().toString().slice(-8)}`;
      const total = Number(form.amount);
      await base44.entities.Expense.create({
        ...form,
        store_id: storeId || "",
        store_name: store?.name || "",
        expense_number: expenseNumber,
        total_amount: total,
        gst_amount: 0,
        status: "pending",
      });
      toast({ title: "Expense logged", description: `${expenseNumber} — pending approval` });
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
          <DialogTitle>Quick Expense</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label className="text-xs">Category</Label>
            <div className="grid grid-cols-5 gap-2 mt-2">
              {QUICK_CATEGORIES.map((c) => {
                const Icon = c.icon;
                const active = form.category === c.value;
                return (
                  <button
                    type="button"
                    key={c.value}
                    onClick={() => setForm({ ...form, category: c.value })}
                    className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[11px] transition-colors ${
                      active ? "border-primary bg-primary/10 text-primary font-medium" : "border-input hover:bg-accent"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <Label>Description</Label>
            <Input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="e.g. Tea for staff, tap repair, AC service"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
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
              <Label>Paid By</Label>
              <Select value={form.payment_mode} onValueChange={(v) => setForm({ ...form, payment_mode: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="bank">Bank</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Date</Label>
            <Input
              type="date"
              value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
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
              {saving ? "Saving..." : "Log Expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </ConfirmCloseDialog>
  );
}