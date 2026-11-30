import { base44 } from "@/api/base44Client";

// Loyalty config: 1 point per ₹100 spent; 1 point = ₹1 redemption discount.
export const POINTS_PER_RUPEE = 1 / 100; // earn
export const RUPEES_PER_POINT = 1; // redeem

export const computeEarnPoints = (amount) => Math.floor((amount || 0) * POINTS_PER_RUPEE);
export const pointsToRupees = (points) => Math.floor((points || 0) * RUPEES_PER_POINT);

export async function findOrCreateCustomerByPhone(phone, name = "") {
  if (!phone) return null;
  const normalized = String(phone).replace(/\D/g, "").slice(-10);
  if (!normalized) return null;
  try {
    const existing = await base44.entities.Customer.filter({ phone: normalized });
    if (existing && existing.length > 0) return existing[0];
    const created = await base44.entities.Customer.create({
      name: name || "Walk-in Customer",
      phone: normalized,
      customer_type: "registered",
      loyalty_points: 0,
      total_orders: 0,
      total_spent: 0,
      status: "active",
    });
    return created;
  } catch (err) {
    console.error("loyalty findOrCreateCustomer failed", err);
    return null;
  }
}

export async function earnPoints(customer, saleAmount, saleId, saleNumber) {
  if (!customer || !saleAmount) return { earned: 0, balance: customer?.loyalty_points || 0 };
  const earned = computeEarnPoints(saleAmount);
  if (earned <= 0) return { earned: 0, balance: customer?.loyalty_points || 0 };
  const newBalance = (customer.loyalty_points || 0) + earned;
  try {
    await base44.entities.Customer.update(customer.id, {
      loyalty_points: newBalance,
      total_orders: (customer.total_orders || 0) + 1,
      total_spent: (customer.total_spent || 0) + saleAmount,
    });
    await base44.entities.LoyaltyTransaction.create({
      customer_id: customer.id,
      customer_name: customer.name,
      customer_phone: customer.phone,
      type: "earn",
      points: earned,
      balance_after: newBalance,
      amount_reference: saleAmount,
      reference_type: "sale",
      reference_id: saleId,
      reference_number: saleNumber,
    });
  } catch (err) {
    console.error("earnPoints failed", err);
  }
  return { earned, balance: newBalance };
}

export async function redeemPoints(customer, points, saleId, saleNumber) {
  if (!customer || !points || points <= 0) return { redeemed: 0, discount: 0, balance: customer?.loyalty_points || 0 };
  const safePoints = Math.min(points, customer.loyalty_points || 0);
  if (safePoints <= 0) return { redeemed: 0, discount: 0, balance: customer?.loyalty_points || 0 };
  const discount = pointsToRupees(safePoints);
  const newBalance = (customer.loyalty_points || 0) - safePoints;
  try {
    await base44.entities.Customer.update(customer.id, { loyalty_points: newBalance });
    await base44.entities.LoyaltyTransaction.create({
      customer_id: customer.id,
      customer_name: customer.name,
      customer_phone: customer.phone,
      type: "redeem",
      points: -safePoints,
      balance_after: newBalance,
      amount_reference: discount,
      reference_type: "sale",
      reference_id: saleId,
      reference_number: saleNumber,
    });
  } catch (err) {
    console.error("redeemPoints failed", err);
  }
  return { redeemed: safePoints, discount, balance: newBalance };
}

export async function adjustPointsOnReturn(customer, refundAmount, returnId, returnNumber) {
  if (!customer || !refundAmount) return { adjusted: 0, balance: customer?.loyalty_points || 0 };
  const reverse = computeEarnPoints(refundAmount);
  if (reverse <= 0) return { adjusted: 0, balance: customer?.loyalty_points || 0 };
  const newBalance = Math.max(0, (customer.loyalty_points || 0) - reverse);
  try {
    await base44.entities.Customer.update(customer.id, { loyalty_points: newBalance });
    await base44.entities.LoyaltyTransaction.create({
      customer_id: customer.id,
      customer_name: customer.name,
      customer_phone: customer.phone,
      type: "return_adjust",
      points: -reverse,
      balance_after: newBalance,
      amount_reference: refundAmount,
      reference_type: "return",
      reference_id: returnId,
      reference_number: returnNumber,
    });
  } catch (err) {
    console.error("adjustPointsOnReturn failed", err);
  }
  return { adjusted: reverse, balance: newBalance };
}