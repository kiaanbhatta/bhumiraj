import type { Database } from "@/integrations/supabase/types";

export type DiscountCode = Database["public"]["Tables"]["discount_codes"]["Row"];

export function discountStatus(expiresAt: string, now = Date.now()): "Active" | "Expired" {
  return new Date(expiresAt).getTime() > now ? "Active" : "Expired";
}

export function normalizeWhatsApp(value: string): string {
  return value.replace(/[\s()+-]/g, "");
}

export function discountReminder(code: DiscountCode, name: string, location: string, now = Date.now()): string {
  const days = Math.max(0, Math.ceil((new Date(code.expires_at).getTime() - now) / 86_400_000));
  const expiry = new Date(code.expires_at).toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" });
  return `${name}\nYour discount code ${code.code} expires in ${days} day(s). Visit us and redeem your ${code.discount_percentage}% discount before it expires! One-time use only.\nExpires: ${expiry} (Nepal time)\nLocation: ${location}\n\n${name}\nतपाईंको छुट कोड ${code.code} को म्याद सकिन ${days} दिन बाँकी छ। म्याद सकिनुअघि आउनुहोस् र आफ्नो ${code.discount_percentage}% छुट लिनुहोस्! यो कोड एक पटक मात्र प्रयोग गर्न मिल्छ।\nम्याद समाप्त: ${expiry} (नेपाल समय)\nस्थान: ${location}`;
}
