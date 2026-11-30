import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const scope = body.scope || "today"; // today | week

    const now = new Date();
    const start = new Date();
    if (scope === "week") start.setDate(now.getDate() - 7);
    else start.setHours(0, 0, 0, 0);
    const startISO = start.toISOString();
    const today = now.toISOString().split("T")[0];

    const [sales, expenses, pos, inventory] = await Promise.all([
      base44.entities.Sale.list("-created_date", 200),
      base44.entities.Expense.list("-created_date", 200),
      base44.entities.PurchaseOrder.list("-created_date", 200),
      base44.entities.Inventory.list("-created_date", 300),
    ]);

    const inRange = (arr, field) => (arr || []).filter((x) => x[field] && new Date(x[field]) >= new Date(startISO));
    const fSales = inRange(sales, "sale_date");
    const fExpenses = inRange(expenses, "expense_date");

    const revenue = fSales.filter((s) => s.status === "completed").reduce((sum, s) => sum + (s.total_amount || 0), 0);
    const saleCount = fSales.length;
    const expTotal = fExpenses.filter((e) => e.status === "paid" || e.status === "approved").reduce((sum, e) => sum + (e.total_amount || 0), 0);
    const payables = (pos || []).filter((p) => p.payment_status !== "paid").reduce((sum, p) => sum + (p.payable_amount || p.total_amount || 0), 0);
    const lowStock = (inventory || []).filter((i) => i.min_stock_level > 0 && (i.quantity || 0) <= (i.min_stock_level || 0)).length;
    const totalStockUnits = (inventory || []).reduce((sum, i) => sum + (i.quantity || 0), 0);

    const prompt = `You are a concise business analyst for an Indian jewellery ERP. Based on the ${scope === "today" ? "today's" : "last 7 days'"} numbers below, write ONE short plain-language insight (max 2 sentences, simple Hindi-English mix is fine) highlighting the most important thing the owner should know. Be specific with numbers.

Numbers (${scope}):
- Sales revenue: ₹${Math.round(revenue).toLocaleString()} from ${saleCount} invoices
- Expenses: ₹${Math.round(expTotal).toLocaleString()}
- Net: ₹${Math.round(revenue - expTotal).toLocaleString()}
- Outstanding vendor payables: ₹${Math.round(payables).toLocaleString()}
- Total stock units: ${totalStockUnits}
- Low-stock items: ${lowStock}

Write only the insight line, no preamble.`;

    const llmRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      model: "automatic",
    });

    const summary = (llmRes && (llmRes.response || llmRes.output || llmRes.text || llmRes)) || "No summary available.";

    return Response.json({
      scope,
      summary: typeof summary === "string" ? summary : JSON.stringify(summary),
      metrics: { revenue, saleCount, expTotal, payables, lowStock, totalStockUnits },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}