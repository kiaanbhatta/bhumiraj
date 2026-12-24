# Discount checks

Run pure expiry and bilingual-message tests with `bun test tests/discount-codes.test.ts`.

Browser integration checks use Python Playwright at localhost:8080 and the temporary session provided by `lovable auth-session`. Use a temporary test user, not a customer account. Before running `python3 tests/discount-codes.integration.py`, grant that test user the admin role through Lovable Cloud. The check creates and deletes its own codes, exercises concurrent redemption and captures WhatsApp URLs without sending any message. Screenshots go under /tmp/browser/discount-codes (create that directory first).

Remove the test user's admin role before `python3 tests/discount-codes.access.py`. This tests non-admin and anonymous list/action denial.

For expiry integration, create a test-only code, update only its returned ID to a past creation/expiry date through Lovable Cloud, and verify both verify_discount_code and redeem_discount_code reject it. Confirm its UI status is Expired and WhatsApp is disabled, then delete that test-only ID. Never change real codes for tests.
