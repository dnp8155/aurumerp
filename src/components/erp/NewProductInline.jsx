import React from "react";
import { Upload, RefreshCw, ImageIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Lite inline form for adding a brand-new product directly inside a PO row.
// Only the essentials are captured here (name, vendor SKU code, image); full
// cataloging attributes can be completed after QC.
export default function NewProductInline({ item, onUpdate, onImage, onRemoveImage, uploading, pendingImage, onRevert }) {
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-blue-700 flex items-center gap-1">
          <ImageIcon className="h-3.5 w-3.5" /> New Product (lite — full details after QC)
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onRevert} className="h-7 text-xs">
          Use existing SKU
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <Label className="text-xs">Product Name *</Label>
          <Input
            className="h-8"
            value={item.product_name || ""}
            onChange={(e) => onUpdate("product_name", e.target.value)}
            placeholder="Enter product name"
          />
        </div>
        <div>
          <Label className="text-xs">Vendor SKU Code</Label>
          <Input
            className="h-8"
            value={item.vendor_sku_code || ""}
            onChange={(e) => onUpdate("vendor_sku_code", e.target.value)}
            placeholder="Vendor's own SKU code"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 rounded-md border border-dashed border-blue-300 bg-white px-3 py-2 cursor-pointer hover:border-blue-500 transition-colors">
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => { const f = e.target.files[0]; if (f) onImage(f); e.target.value = ""; }}
            disabled={uploading}
          />
          {uploading ? (
            <><RefreshCw className="h-4 w-4 text-blue-600 animate-spin" /><span className="text-xs text-blue-600">Uploading...</span></>
          ) : (
            <><Upload className="h-4 w-4 text-blue-600" /><span className="text-xs text-blue-600">Upload product image</span></>
          )}
        </label>

        {pendingImage && (
          <div className="relative">
            <img src={pendingImage} alt="product" className="h-14 w-14 rounded-md object-cover border" />
            <button
              type="button"
              onClick={onRemoveImage}
              className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full h-5 w-5 flex items-center justify-center shadow"
              title="Remove image"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {!pendingImage && (
        <p className="text-xs text-amber-600">Product image recommended — helps identify the item during QC.</p>
      )}
    </div>
  );
}