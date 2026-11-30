import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { ShoppingBag, Package, Globe, AlertTriangle, CheckCircle, RefreshCw, Boxes } from "lucide-react";
import { format } from "date-fns";

const CHANNELS = [
  { key: "shopify", label: "Shopify", icon: ShoppingBag, color: "emerald" },
  { key: "amazon", label: "Amazon", icon: Package, color: "amber" },
  { key: "website", label: "Website", icon: Globe, color: "blue" },
];

const colorMap = {
  emerald: { bg: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700", icon: "text-emerald-600" },
  amber: { bg: "bg-amber-50", border: "border-amber-200", text: "text-amber-700", icon: "text-amber-600" },
  blue: { bg: "bg-blue-50", border: "border-blue-200", text: "text-blue-700", icon: "text-blue-600" },
};

export default function EcomChannelHealth() {
  const [orders, setOrders] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [o, m, inv] = await Promise.all([
          base44.entities.Order.list("-created_date", 200),
          base44.entities.MarketplaceMapping.list("-created_date", 200),
          base44.entities.Inventory.list("-created_date", 300),
        ]);
        setOrders(o || []);
        setMappings(m || []);
        setInventory(inv || []);
      } catch (err) {
        console.error("channel health load failed", err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="h-32 rounded-xl bg-muted animate-pulse" />;

  const channelData = CHANNELS.map((ch) => {
    const chOrders = orders.filter((o) => (o.marketplace || "") === ch.key);
    const pending = chOrders.filter((o) => ["pending", "confirmed", "packed"].includes(o.fulfillment_status));
    const paid = chOrders.filter((o) => o.payment_status === "paid");
    const revenue = paid.reduce((s, o) => s + (o.total_amount || 0), 0);
    const chMappings = mappings.filter((m) => m.marketplace === ch.key);
    const lastSync = chMappings
      .map((m) => m.last_sync_date)
      .filter(Boolean)
      .sort((a, b) => new Date(b) - new Date(a))[0];
    const errors = chMappings.filter((m) => m.status === "error" || m.error_message);

    // Stock gaps: pending order items where inventory insufficient
    const gapItems = [];
    pending.forEach((o) => {
      (o.items || []).forEach((it) => {
        const inv = inventory.find((i) => i.product_id === it.product_id);
        const available = inv ? (inv.quantity || 0) - (inv.allocated_quantity || 0) : 0;
        if (available < (it.quantity || 0)) gapItems.push({ order: o.order_number, sku: it.sku, need: it.quantity, have: available });
      });
    });

    return { ...ch, total: chOrders.length, pending: pending.length, paid: paid.length, revenue, lastSync, errors: errors.length, gaps: gapItems.length, gapItems };
  });

  return (
    <div className="rounded-xl border bg-card p-4 mb-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold flex items-center gap-2"><Boxes className="h-4 w-4" /> E-commerce Channel Health</h3>
        <p className="text-xs text-muted-foreground">Per-channel sync status, pending orders & stock gaps</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {channelData.map((ch) => {
          const c = colorMap[ch.color];
          const Icon = ch.icon;
          const healthy = ch.errors === 0 && ch.gaps === 0;
          return (
            <div key={ch.key} className={`rounded-lg border ${c.border} ${c.bg} p-4 space-y-2`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Icon className={`h-5 w-5 ${c.icon}`} />
                  <span className="font-semibold">{ch.label}</span>
                </div>
                {healthy ? (
                  <span className="text-xs flex items-center gap-1 text-emerald-600"><CheckCircle className="h-3.5 w-3.5" /> Healthy</span>
                ) : (
                  <span className="text-xs flex items-center gap-1 text-amber-600"><AlertTriangle className="h-3.5 w-3.5" /> Needs attention</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex justify-between bg-white/60 rounded px-2 py-1"><span className="text-muted-foreground">Orders</span><span className="font-bold">{ch.total}</span></div>
                <div className="flex justify-between bg-white/60 rounded px-2 py-1"><span className="text-muted-foreground">Pending</span><span className="font-bold text-amber-600">{ch.pending}</span></div>
                <div className="flex justify-between bg-white/60 rounded px-2 py-1"><span className="text-muted-foreground">Revenue</span><span className="font-bold text-emerald-600">₹{ch.revenue.toLocaleString()}</span></div>
                <div className="flex justify-between bg-white/60 rounded px-2 py-1"><span className="text-muted-foreground">Stock Gaps</span><span className={`font-bold ${ch.gaps > 0 ? "text-red-600" : ""}`}>{ch.gaps}</span></div>
              </div>
              <div className="space-y-1 text-xs pt-1 border-t">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground flex items-center gap-1"><RefreshCw className="h-3 w-3" /> Last Sync</span>
                  <span className="font-medium">{ch.lastSync ? format(new Date(ch.lastSync), "dd MMM, HH:mm") : "Never"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Mapping Errors</span>
                  <span className={`font-medium ${ch.errors > 0 ? "text-red-600" : "text-emerald-600"}`}>{ch.errors}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}