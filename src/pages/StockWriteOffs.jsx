import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, Plus, Trash2, Check, X, FileX, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import PageHeader from "@/components/erp/PageHeader";
import EmptyState from "@/components/erp/EmptyState";
import ConfirmCloseDialog from "@/components/erp/ConfirmCloseDialog";
import { DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { format } from "date-fns";

const REASONS = [
  { value: "damaged", label: "Damaged" },
  { value: "expired", label: "Expired" },
  { value: "lost", label: "Lost" },
  { value: "theft", label: "Theft" },
  { value: "quality_reject", label: "Quality Reject" },
  { value: "obsolete", label: "Obsolete" },
  { value: "other", label: "Other" },
];

const REASON_LABEL = Object.fromEntries(REASONS.map((r) => [r.value, r.label]));

export default function StockWriteOffs() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [stores, setStores] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [products, setProducts] = useState([]);
  const [writeoffs, setWriteoffs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [view, setView] = useState(null);

  const INITIAL = {
    store_id: "", inventory_id: "", quantity: 0, reason: "damaged",
    value: 0, writeoff_date: new Date().toISOString().split("T")[0], notes: "",
  };
  const [form, setForm] = useState(INITIAL);
  const dirty = JSON.stringify(form) !== JSON.stringify(INITIAL);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const [storeData, invData, prodData, woData] = await Promise.all([
        base44.entities.Store.list("-created_date", 100),
        base44.entities.Inventory.list("-created_date", 1000),
        base44.entities.Product.list("-created_date", 1000),
        base44.entities.StockWriteOff.list("-created_date", 200),
      ]);
      setStores(storeData || []);
      setInventory(invData || []);
      setProducts(prodData || []);
      setWriteoffs(woData || []);
    } catch (err) {
      console.error("Failed to load write-offs", err);
    } finally {
      setLoading(false);
    }
  };

  const productMap = {};
  products.forEach((p) => { productMap[p.id] = p; });

  const invForStore = inventory.filter((i) => !form.store_id || i.store_id === form.store_id);
  const selectedInv = inventory.find((i) => i.id === form.inventory_id);
  const selectedProd = selectedInv ? productMap[selectedInv.product_id] : null;

  const handleInvChange = (invId) => {
    const inv = inventory.find((i) => i.id === invId);
    const prod = inv ? productMap[inv.product_id] : null;
    setForm((f) => ({
      ...f,
      inventory_id: invId,
      quantity: inv ? Math.min(f.quantity || 1, inv.quantity || 0) : 0,
      value: inv && prod ? Math.round((prod.cost_price || 0) * (f.quantity || 1)) : 0,
    }));
  };

  const recalcValue = (qty) => {
    const prod = selectedInv ? productMap[selectedInv.product_id] : null;
    setForm((f) => ({ ...f, quantity: qty, value: prod ? Math.round((prod.cost_price || 0) * qty) : f.value }));
  };

  const handleCreate = async () => {
    if (!form.store_id) { toast({ title: "Select a store", variant: "destructive" }); return; }
    if (!form.inventory_id) { toast({ title: "Select an inventory item", variant: "destructive" }); return; }
    if (!form.quantity || form.quantity <= 0) { toast({ title: "Enter a valid quantity", variant: "destructive" }); return; }
    if (selectedInv && form.quantity > (selectedInv.quantity || 0)) {
      toast({ title: "Quantity exceeds available stock", description: `Available: ${selectedInv.quantity}`, variant: "destructive" });
      return;
    }
    try {
      const user = await base44.auth.me().catch(() => null);
      const store = stores.find((s) => s.id === form.store_id);
      const woNumber = `WO-${Date.now().toString().slice(-8)}`;
      await base44.entities.StockWriteOff.create({
        writeoff_number: woNumber,
        inventory_id: form.inventory_id,
        product_id: selectedInv?.product_id || "",
        sku: selectedInv?.sku || "",
        product_name: selectedProd?.name || selectedInv?.product_name || "",
        store_id: form.store_id,
        store_name: store?.name || "",
        quantity: Number(form.quantity),
        reason: form.reason,
        value: Number(form.value) || 0,
        status: "pending",
        writeoff_date: form.writeoff_date,
        notes: form.notes,
      });
      toast({ title: "Write-off recorded", description: `${woNumber} — pending approval` });
      setCreateOpen(false);
      setForm(INITIAL);
      loadData();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleApprove = async (wo) => {
    try {
      const user = await base44.auth.me().catch(() => null);
      const inv = inventory.find((i) => i.id === wo.inventory_id);
      if (inv && wo.quantity > (inv.quantity || 0)) {
        toast({ title: "Cannot approve", description: "Insufficient stock to write off.", variant: "destructive" });
        return;
      }
      if (inv) {
        await base44.entities.Inventory.update(inv.id, {
          quantity: Math.max(0, (inv.quantity || 0) - wo.quantity),
        });
      }
      await base44.entities.StockWriteOff.update(wo.id, {
        status: "approved",
        approved_by: user?.full_name || user?.email || "Admin",
      });
      toast({ title: "Write-off approved", description: `${wo.quantity} ${wo.product_name} removed from stock` });
      setView(null);
      loadData();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleReject = async (wo) => {
    try {
      await base44.entities.StockWriteOff.update(wo.id, { status: "rejected" });
      toast({ title: "Write-off rejected" });
      setView(null);
      loadData();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this write-off record?")) return;
    try {
      await base44.entities.StockWriteOff.delete(id);
      toast({ title: "Write-off deleted" });
      loadData();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const totalValue = writeoffs.filter((w) => w.status === "approved").reduce((s, w) => s + (w.value || 0), 0);
  const pending = writeoffs.filter((w) => w.status === "pending");

  if (loading) return <div className="p-6 max-w-7xl mx-auto"><div className="h-64 flex items-center justify-center"><div className="w-8 h-8 border-4 border-muted border-t-foreground rounded-full animate-spin" /></div></div>;

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto">
      <PageHeader title="Stock Write-offs" description="Record damaged, expired, lost or obsolete stock and reduce inventory on approval">
        <Button variant="outline" size="icon" onClick={() => navigate("/stock")}><ArrowLeft className="h-4 w-4" /></Button>
        <Button variant="outline" size="sm" onClick={loadData}><RefreshCw className="mr-2 h-4 w-4" /> Refresh</Button>
        <Button onClick={() => setCreateOpen(true)}><Plus className="mr-2 h-4 w-4" /> New Write-off</Button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="rounded-lg border bg-card px-4 py-3"><p className="text-xs text-muted-foreground">Total Write-offs</p><p className="text-lg font-bold">{writeoffs.length}</p></div>
        <div className="rounded-lg border bg-card px-4 py-3"><p className="text-xs text-muted-foreground">Pending Approval</p><p className="text-lg font-bold text-amber-600">{pending.length}</p></div>
        <div className="rounded-lg border bg-card px-4 py-3"><p className="text-xs text-muted-foreground">Approved</p><p className="text-lg font-bold text-emerald-600">{writeoffs.filter((w) => w.status === "approved").length}</p></div>
        <div className="rounded-lg border bg-card px-4 py-3"><p className="text-xs text-muted-foreground">Value Written Off</p><p className="text-lg font-bold text-red-600">₹{Math.round(totalValue).toLocaleString("en-IN")}</p></div>
      </div>

      {writeoffs.length === 0 ? (
        <EmptyState icon={FileX} title="No write-offs recorded" description="Record damaged, expired, or lost stock here. Inventory reduces on approval." />
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>WO #</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Store</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {writeoffs.map((w) => (
                <TableRow key={w.id}>
                  <TableCell className="font-mono text-xs">{w.writeoff_number}</TableCell>
                  <TableCell className="text-sm font-medium">{w.product_name || "—"}{w.sku ? <div className="text-xs text-muted-foreground font-mono">{w.sku}</div> : null}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{w.store_name || "—"}</TableCell>
                  <TableCell className="text-right text-sm">{w.quantity}</TableCell>
                  <TableCell className="text-xs">{REASON_LABEL[w.reason] || w.reason}</TableCell>
                  <TableCell className="text-right text-sm">₹{(w.value || 0).toLocaleString("en-IN")}</TableCell>
                  <TableCell>
                    <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${w.status === "approved" ? "bg-emerald-100 text-emerald-700" : w.status === "pending" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}>{w.status}</span>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{w.writeoff_date ? format(new Date(w.writeoff_date), "dd MMM yyyy") : "—"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {w.status === "pending" && (
                        <>
                          <Button variant="ghost" size="icon" onClick={() => handleApprove(w)} title="Approve"><Check className="h-4 w-4 text-emerald-600" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => handleReject(w)} title="Reject"><X className="h-4 w-4 text-red-600" /></Button>
                        </>
                      )}
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(w.id)} title="Delete"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ConfirmCloseDialog open={createOpen} onOpenChange={setCreateOpen} isDirty={dirty}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>New Stock Write-off</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Store *</Label>
              <Select value={form.store_id} onValueChange={(v) => setForm({ ...form, store_id: v, inventory_id: "" })}>
                <SelectTrigger><SelectValue placeholder="Select store" /></SelectTrigger>
                <SelectContent>{stores.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Inventory Item *</Label>
              <Select value={form.inventory_id} onValueChange={handleInvChange} disabled={!form.store_id}>
                <SelectTrigger><SelectValue placeholder={form.store_id ? "Select item" : "Select store first"} /></SelectTrigger>
                <SelectContent>
                  {invForStore.map((i) => (
                    <SelectItem key={i.id} value={i.id}>{productMap[i.product_id]?.name || i.product_name || i.sku} — {i.quantity} in stock</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedInv && <p className="text-xs text-muted-foreground mt-1">Available: {selectedInv.quantity} · Cost: ₹{(productMap[selectedInv.product_id]?.cost_price || 0).toLocaleString("en-IN")}/unit</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Quantity to Write Off *</Label>
                <Input type="number" min="1" max={selectedInv?.quantity || undefined} value={form.quantity} onChange={(e) => recalcValue(Number(e.target.value))} />
              </div>
              <div>
                <Label>Reason *</Label>
                <Select value={form.reason} onValueChange={(v) => setForm({ ...form, reason: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Write-off Value (₹)</Label>
                <Input type="number" value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} />
                <p className="text-xs text-muted-foreground mt-1">Auto-filled from cost price; edit if needed.</p>
              </div>
              <div>
                <Label>Date</Label>
                <Input type="date" value={form.writeoff_date} onChange={(e) => setForm({ ...form, writeoff_date: e.target.value })} />
              </div>
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional details" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate}>Create Write-off</Button>
          </DialogFooter>
        </DialogContent>
      </ConfirmCloseDialog>
    </div>
  );
}