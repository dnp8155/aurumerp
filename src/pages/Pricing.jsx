import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Tag, Plus, Pencil, Trash2, Calendar, Percent, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import StatCard from "@/components/erp/StatCard";
import StatusBadge from "@/components/erp/StatusBadge";
import PageHeader from "@/components/erp/PageHeader";
import EmptyState from "@/components/erp/EmptyState";
import { formatRuleSteps } from "@/lib/pricingEngine";
import { useToast } from "@/components/ui/use-toast";
import { format } from "date-fns";

const today = () => new Date().toISOString().split("T")[0];
const isLive = (p) => {
  if (p.status === "inactive") return false;
  const now = today();
  if (p.start_date && now < p.start_date) return false;
  if (p.end_date && now > p.end_date) return false;
  return true;
};

function discountLabel(t) {
  return t === "percentage" ? "% Discount" : t === "flat_amount" ? "Flat ₹ Off" : "Buy X Get Y";
}

export default function Pricing() {
  const [tab, setTab] = useState("promotions");
  const [promotions, setPromotions] = useState([]);
  const [vendorRules, setVendorRules] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: "", code: "", discount_type: "percentage", discount_value: 0,
    applies_to: "all", category: "", product_id: "", product_name: "",
    min_quantity: 0, free_quantity: 0, channel: "all",
    store_id: "", store_name: "", start_date: today(), end_date: "",
    status: "active", description: ""
  });
  const { toast } = useToast();

  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    try {
      const [promos, rules, vens] = await Promise.all([
        base44.entities.Promotion.list('-created_date', 500),
        base44.entities.VendorPricingRule.filter({ is_active: true }),
        base44.entities.Vendor.list('-created_date', 200)
      ]);
      setPromotions(promos || []);
      setVendorRules(rules || []);
      setVendors(vens || []);
    } catch (err) {
      console.error("Failed to load pricing data", err);
    } finally {
      setLoading(false);
    }
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", code: "", discount_type: "percentage", discount_value: 0, applies_to: "all", category: "", product_id: "", product_name: "", min_quantity: 0, free_quantity: 0, channel: "all", store_id: "", store_name: "", start_date: today(), end_date: "", status: "active", description: "" });
    setDialogOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({ ...p, discount_value: p.discount_value || 0, min_quantity: p.min_quantity || 0, free_quantity: p.free_quantity || 0 });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.discount_value) {
      toast({ title: "Required", description: "Name and discount value are required", variant: "destructive" });
      return;
    }
    try {
      if (editing) {
        await base44.entities.Promotion.update(editing.id, form);
      } else {
        await base44.entities.Promotion.create(form);
      }
      toast({ title: "Saved", description: "Promotion saved" });
      setDialogOpen(false);
      loadAll();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleDelete = async (p) => {
    if (!confirm("Delete this promotion?")) return;
    try {
      await base44.entities.Promotion.delete(p.id);
      loadAll();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const livePromos = promotions.filter(isLive);
  const scheduled = promotions.filter((p) => p.start_date && today() < p.start_date && p.status !== "inactive");

  if (loading) return <div className="p-8 text-center text-muted-foreground">Loading…</div>;

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto" style={{ background: "#faf9f6", minHeight: "100vh" }}>
      <PageHeader title="Pricing & Promotions" description="Manage vendor pricing rules and sales promotions / offers">
        <Button onClick={openAdd}><Plus className="h-4 w-4" /> New Promotion</Button>
      </PageHeader>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <StatCard label="Live Promotions" value={livePromos.length} icon={Tag} accent="emerald" />
        <StatCard label="Scheduled" value={scheduled.length} icon={Calendar} accent="blue" />
        <StatCard label="Active Vendor Rules" value={vendorRules.length} icon={Percent} accent="amber" />
        <StatCard label="Total Promotions" value={promotions.length} icon={Gift} accent="violet" />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="promotions">Promotions & Offers</TabsTrigger>
          <TabsTrigger value="rules">Vendor Pricing Rules</TabsTrigger>
        </TabsList>

        <TabsContent value="promotions">
          {promotions.length === 0 ? (
            <EmptyState title="No promotions yet" description="Create festive offers, category discounts, or buy-X-get-Y deals for POS and e-commerce." />
          ) : (
            <div className="rounded-lg border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Applies To</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {promotions.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}{p.code ? <span className="ml-2 text-xs text-muted-foreground">[{p.code}]</span> : null}</TableCell>
                      <TableCell className="text-xs">{discountLabel(p.discount_type)}</TableCell>
                      <TableCell className="text-sm">
                        {p.discount_type === "percentage" ? `${p.discount_value}%` : p.discount_type === "flat_amount" ? `₹${p.discount_value}` : `Buy ${p.min_quantity} get ${p.free_quantity}`}
                      </TableCell>
                      <TableCell className="text-xs">{p.applies_to === "all" ? "All" : p.applies_to === "category" ? p.category : p.product_name}</TableCell>
                      <TableCell className="text-xs capitalize">{p.channel}</TableCell>
                      <TableCell className="text-xs">{p.start_date ? format(new Date(p.start_date), "dd MMM") : "—"} → {p.end_date ? format(new Date(p.end_date), "dd MMM yyyy") : "∞"}</TableCell>
                      <TableCell><StatusBadge status={isLive(p) ? "active" : p.status} /></TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(p)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="rules">
          {vendorRules.length === 0 ? (
            <EmptyState title="No active vendor pricing rules" description="Vendor buy-price → sell-price calculation rules are managed from the Vendors page. Active rules appear here." />
          ) : (
            <div className="rounded-lg border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Vendor</TableHead>
                    <TableHead>Rule Name</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Calculation</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Effective</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorRules.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.vendor_name || "—"}</TableCell>
                      <TableCell className="text-sm">{r.rule_name}</TableCell>
                      <TableCell className="text-xs capitalize">{r.applies_to_channel || "all"}</TableCell>
                      <TableCell className="text-xs font-mono">{formatRuleSteps(r.steps)}</TableCell>
                      <TableCell className="text-xs">v{r.version_number}</TableCell>
                      <TableCell className="text-xs">{r.effective_from ? format(new Date(r.effective_from), "dd MMM yyyy") : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Promotion" : "New Promotion"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Promotion Name *</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Promo Code</Label><Input value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder="FESTIVE25" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Discount Type</Label>
                <Select value={form.discount_type} onValueChange={v => setForm({ ...form, discount_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="flat_amount">Flat Amount (₹)</SelectItem>
                    <SelectItem value="buy_x_get_y">Buy X Get Y</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.discount_type === "buy_x_get_y" ? (
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Min Qty</Label><Input type="number" value={form.min_quantity} onChange={e => setForm({ ...form, min_quantity: Number(e.target.value) })} /></div>
                  <div><Label>Free Qty</Label><Input type="number" value={form.free_quantity} onChange={e => setForm({ ...form, free_quantity: Number(e.target.value) })} /></div>
                </div>
              ) : (
                <div><Label>Discount Value {form.discount_type === "percentage" ? "(%)" : "(₹)"}</Label><Input type="number" value={form.discount_value} onChange={e => setForm({ ...form, discount_value: Number(e.target.value) })} /></div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Applies To</Label>
                <Select value={form.applies_to} onValueChange={v => setForm({ ...form, applies_to: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Products</SelectItem>
                    <SelectItem value="category">Category</SelectItem>
                    <SelectItem value="product">Specific Product</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.applies_to === "category" && <div><Label>Category</Label><Input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></div>}
              {form.applies_to === "product" && <div><Label>Product Name</Label><Input value={form.product_name} onChange={e => setForm({ ...form, product_name: e.target.value })} placeholder="Product name" /></div>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Channel</Label>
                <Select value={form.channel} onValueChange={v => setForm({ ...form, channel: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Channels</SelectItem>
                    <SelectItem value="store">Store</SelectItem>
                    <SelectItem value="ecommerce">E-commerce</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Status</Label>
                <Select value={form.status} onValueChange={v => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="scheduled">Scheduled</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Start Date</Label><Input type="date" value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} /></div>
              <div><Label>End Date (blank = no expiry)</Label><Input type="date" value={form.end_date} onChange={e => setForm({ ...form, end_date: e.target.value })} /></div>
            </div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={2} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editing ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}