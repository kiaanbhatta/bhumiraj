import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, MessageCircle, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { discountReminder, discountStatus, normalizeWhatsApp, type DiscountCode } from "@/lib/discount-codes";
import { useSiteSettings } from "@/lib/queries";

const listKey = ["admin", "discount_codes"];
const dateTime = (value: string) => new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" });

export function DiscountCodesTab() {
  const client = useQueryClient();
  const { data: settings } = useSiteSettings();
  const [percentage, setPercentage] = useState("10");
  const [phone, setPhone] = useState("");
  const [inputCode, setInputCode] = useState("");
  const [verified, setVerified] = useState<DiscountCode | null>(null);
  const [used, setUsed] = useState<DiscountCode | null>(null);
  const [verificationError, setVerificationError] = useState("");
  const [page, setPage] = useState(0);
  const { data: rows, isLoading, error } = useQuery({
    queryKey: [...listKey, page],
    queryFn: async () => {
      const { data, error } = await supabase.from("discount_codes").select("*")
        .order("created_at", { ascending: false }).order("id", { ascending: false }).range(page * 20, page * 20 + 19);
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const refresh = () => { void client.invalidateQueries({ queryKey: listKey }); };
  const generate = useMutation({
    mutationFn: async () => {
      const amount = Number(percentage);
      if (!Number.isInteger(amount) || amount < 1 || amount > 100) throw new Error("Enter a whole percentage from 1 to 100.");
      const number = normalizeWhatsApp(phone);
      if (number && !/^[1-9][0-9]{7,14}$/.test(number)) throw new Error("Enter a WhatsApp number with country code, e.g. +977 9848726531.");
      const { data, error } = await supabase.rpc("generate_discount_code", { _percentage: amount, ... (number ? { _whatsapp: number } : {}) });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => { setPage(0); refresh(); toast.success("Discount code generated. Valid for one month."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const verify = useMutation({
    mutationFn: async () => {
      setVerified(null); setUsed(null); setVerificationError("");
      const { data, error } = await supabase.rpc("verify_discount_code", { _code: inputCode.trim().toUpperCase() });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (data) => setVerified(data),
    onError: (error: Error) => setVerificationError(error.message),
  });
  const redeem = useMutation({
    mutationFn: async (code: string) => {
      const { data, error } = await supabase.rpc("redeem_discount_code", { _code: code });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (data) => { setUsed(data); setVerified(null); refresh(); toast.success("Code redeemed and permanently deleted."); },
    onError: (error: Error) => { setVerified(null); setVerificationError(error.message); refresh(); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("delete_discount_code", { _id: id });
      if (error) throw new Error(error.message);
      return id;
    },
    onSuccess: (id) => { if (verified?.id === id) setVerified(null); refresh(); toast.success("Code permanently deleted."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const busy = generate.isPending || verify.isPending || redeem.isPending || remove.isPending;
  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast.success("Code copied"); }
    catch { toast.error("Could not copy. Select and copy the code manually."); }
  };

  return <div className="space-y-6">
    <div><h2 className="font-display text-xl font-semibold">Discount Codes</h2>
      <p className="mt-2 text-sm text-muted-foreground">Admin-only, one-time discounts. Valid for one calendar month. Redeeming or deleting permanently removes the code. All dates are Nepal time.</p></div>
    <div className="grid gap-6 lg:grid-cols-2">
      <form className="space-y-4 rounded-2xl border border-border bg-card p-5" onSubmit={(e) => { e.preventDefault(); generate.mutate(); }}>
        <h3 className="font-semibold">Generate a discount code</h3>
        <div className="space-y-2"><Label htmlFor="discount-percentage">Discount percentage</Label><Input id="discount-percentage" type="number" min="1" max="100" step="1" required value={percentage} onChange={(e) => setPercentage(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="discount-whatsapp">Customer WhatsApp number (optional)</Label><Input id="discount-whatsapp" type="tel" placeholder="+977 9848726531" value={phone} onChange={(e) => setPhone(e.target.value)} /><p className="text-xs text-muted-foreground">Include the country code. Used only when you open a reminder in WhatsApp.</p></div>
        <Button type="submit" disabled={busy}>{generate.isPending ? "Generating..." : "Generate Code"}</Button>
      </form>
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); verify.mutate(); }}>
          <h3 className="font-semibold">Verify and redeem</h3>
          <div className="space-y-2"><Label htmlFor="verify-discount">Discount code</Label><Input id="verify-discount" required value={inputCode} onChange={(e) => { setInputCode(e.target.value); setVerified(null); setUsed(null); setVerificationError(""); }} placeholder="Enter customer’s code" /></div>
          <Button type="submit" disabled={busy || !inputCode.trim()}>{verify.isPending ? "Verifying..." : "Verify"}</Button>
        </form>
        {verificationError && <p role="alert" className="text-sm text-destructive">{verificationError}</p>}
        {verified && <div className="space-y-3 rounded-xl bg-muted p-4"><Badge>Active</Badge><p className="break-all font-mono text-sm">{verified.code}</p><p className="font-semibold">{verified.discount_percentage}% discount</p><p className="text-sm">Expires: {dateTime(verified.expires_at)}</p>
          <Button disabled={busy} onClick={() => { if (window.confirm(`Redeem ${verified.discount_percentage}% discount? This permanently deletes the code and cannot be undone.`)) redeem.mutate(verified.code); }}>{redeem.isPending ? "Redeeming..." : "Redeem"}</Button></div>}
        {used && <div role="status" className="space-y-2 rounded-xl bg-muted p-4"><Badge variant="secondary">Used</Badge><p>{used.discount_percentage}% discount redeemed. This code was permanently deleted and cannot be reused.</p></div>}
      </div>
    </div>
    <div className="space-y-3">
      <h3 className="font-semibold">Generated codes</h3>
      {isLoading ? <p>Loading codes...</p> : error ? <p role="alert" className="text-destructive">{error.message}</p> : !rows?.length ? <p className="text-muted-foreground">No codes on this page. Used and deleted codes are not retained.</p> : rows.map((row) => {
        const status = discountStatus(row.expires_at);
        return <div key={row.id} className="space-y-4 rounded-2xl border border-border bg-card p-5" data-testid={`discount-${row.code}`}>
          <div className="flex flex-wrap items-center gap-3"><p className="min-w-0 break-all font-mono font-semibold">{row.code}</p><Badge variant={status === "Active" ? "default" : "secondary"}>{status}</Badge><span className="font-semibold">{row.discount_percentage}% off</span></div>
          <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2"><p>Created: {dateTime(row.created_at)}</p><p>Expires: {dateTime(row.expires_at)}</p>{row.whatsapp_number && <p>WhatsApp: +{row.whatsapp_number}</p>}</div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void copy(row.code)}><Copy className="mr-2 size-4" />Copy code</Button>
            <Button variant="outline" size="sm" disabled={busy || status === "Expired"} onClick={() => { setInputCode(row.code); setUsed(null); setVerified(null); setVerificationError(""); verify.reset(); }} >Use in verification</Button>
            <Button variant="outline" size="sm" disabled={!row.whatsapp_number || status === "Expired" || !settings?.["institute_name"] || !settings?.["address"]} onClick={() => {
              if (!row.whatsapp_number || discountStatus(row.expires_at) === "Expired") return;
              const message = discountReminder(row, settings?.["institute_name"] ?? "", settings?.["address"] ?? "");
              window.open(`https://wa.me/${row.whatsapp_number}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
            }}><MessageCircle className="mr-2 size-4" />Contact with WhatsApp</Button>
            <Button variant="destructive" size="sm" disabled={busy} onClick={() => { if (window.confirm(`Permanently delete code ${row.code}? This cannot be undone.`)) remove.mutate(row.id); }}><Trash2 className="mr-2 size-4" />Delete code</Button>
          </div>
        </div>;
      })}
      <p className="text-xs text-muted-foreground">WhatsApp opens an English + Nepali reminder. Review it and tap Send in WhatsApp.</p>
      <div className="flex items-center gap-3"><Button variant="outline" disabled={page === 0 || isLoading} onClick={() => setPage((p) => p - 1)}>Previous codes</Button><span className="text-sm">Page {page + 1}</span><Button variant="outline" disabled={isLoading || (rows?.length ?? 0) < 20} onClick={() => setPage((p) => p + 1)}>Next codes</Button></div>
    </div>
  </div>;
}
