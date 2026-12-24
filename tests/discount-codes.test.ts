import { describe, expect, test } from "bun:test";
import { discountStatus, discountReminder, normalizeWhatsApp } from "../src/lib/discount-codes";

const now = Date.parse("2026-12-24T00:00:00Z");
const code = { id: "test", code: "BCI-TEST", discount_percentage: 25, whatsapp_number: "9779848726531", created_at: "2026-12-24T00:00:00Z", expires_at: "2026-12-27T00:00:00Z" };
describe("discount code rules", () => {
  test("unexpired codes are Active", () => expect(discountStatus(code.expires_at, now)).toBe("Active"));
  test("expiry is inclusive", () => expect(discountStatus(code.expires_at, Date.parse(code.expires_at))).toBe("Expired"));
  test("past expiry is Expired", () => expect(discountStatus(code.expires_at, Date.parse(code.expires_at) + 1)).toBe("Expired"));
  test("phone keeps international digits", () => expect(normalizeWhatsApp("+977 9848726531")).toBe("9779848726531"));
  test("reminder includes English and Nepali, percentage, days, name and location", () => {
    const message = discountReminder(code, "Bhumiraj", "Main Road, Jhalari", now);
    expect(message).toContain("expires in 3 day(s)");
    expect(message).toContain("25% discount");
    expect(message).toContain("3 दिन बाँकी");
    expect(message).toContain("25% छुट");
    expect(message).toContain("Location: Main Road, Jhalari");
    expect(message).toContain("स्थान: Main Road, Jhalari");
    expect(message).toContain("Bhumiraj"); expect(message).toContain("BCI-TEST");
  });
  test("partial remaining days round up", () => expect(discountReminder(code, "Bhumiraj", "Jhalari", now + 1)).toContain("expires in 3 day(s)"));
});
