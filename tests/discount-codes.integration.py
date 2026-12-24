import asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context

expect.set_options(timeout=15000)
async def main():
 async with async_playwright() as p:
  browser = await p.chromium.launch(headless=True)
  context = await signed_in_context(browser, viewport={"width":1280,"height":1800})
  page = await context.new_page()
  page.on('pageerror', lambda e: print('PAGEERROR:', e))
  try:
   await page.goto('http://localhost:8080/admin', wait_until='domcontentloaded')
   await expect(page.get_by_role('tab', name='Discount Codes', exact=True)).to_be_visible()
   await page.get_by_role('tab', name='Discount Codes', exact=True).click()
   await expect(page.get_by_role('heading', name='Discount Codes', exact=True)).to_be_visible()
   await page.get_by_label('Discount percentage', exact=True).fill('25')
   await page.get_by_label('Customer WhatsApp number (optional)', exact=True).fill('+977 9848726531')
   async with page.expect_response(lambda r: '/rpc/generate_discount_code' in r.url) as response:
    await page.get_by_role('button', name='Generate Code', exact=True).click()
   generated = await (await response.value).json()
   code = generated['code']
   card = page.get_by_test_id('discount-'+code)
   await expect(card).to_be_visible()
   await expect(card.get_by_text('25% off', exact=True)).to_be_visible()
   # Capture the WhatsApp URL without sending any message or visiting WhatsApp.
   await page.evaluate('window.open = (url) => { window.__reminder = url; return null; }')
   await card.get_by_role('button', name='Contact with WhatsApp', exact=True).click()
   url = await page.evaluate('window.__reminder')
   from urllib.parse import urlparse, parse_qs
   message = parse_qs(urlparse(url).query)['text'][0]
   assert '25% discount' in message and '25% छुट' in message and code in message
   assert 'Main Road, jhalari' in message and 'Bhumiraj It Jhalari' in message
   print('PASS: generation, persisted code, bilingual WhatsApp reminder')
   await page.reload(wait_until='domcontentloaded')
   await expect(page.get_by_role('tab', name='Discount Codes', exact=True)).to_be_visible()
   await page.get_by_role('tab', name='Discount Codes', exact=True).click()
   await expect(page.get_by_test_id('discount-'+code)).to_be_visible()
   await page.get_by_label('Discount code', exact=True).fill(code.lower())
   await page.get_by_role('button', name='Verify', exact=True).click()
   await expect(page.get_by_role('button', name='Redeem', exact=True)).to_be_visible()
   await page.screenshot(path='/tmp/browser/discount-codes/admin.png')
   page.once('dialog', lambda d: d.accept())
   await page.get_by_role('button', name='Redeem', exact=True).click()
   await expect(page.get_by_text('Used', exact=True)).to_be_visible()
   await expect(page.get_by_test_id('discount-'+code)).to_have_count(0)
   await page.get_by_role('button', name='Verify', exact=True).click()
   await expect(page.get_by_role('alert')).to_contain_text('already used')
   print('PASS: verification, redemption, permanent deletion, repeat rejection')
   result = await page.evaluate('''async () => {
    const {supabase:s} = await import('/src/integrations/supabase/client.ts');
    const invalid = await s.rpc('generate_discount_code', {_percentage:101});
    const made = await s.rpc('generate_discount_code', {_percentage:15});
    if (made.error) throw new Error(made.error.message);
    const row=made.data;
    const expiry=new Date(row.expires_at), created=new Date(row.created_at);
    const results=await Promise.all([s.rpc('redeem_discount_code',{_code:row.code}),s.rpc('redeem_discount_code',{_code:row.code})]);
    const retained=await s.from('discount_codes').select('id').eq('id',row.id);
    const deletion=await s.rpc('generate_discount_code',{_percentage:5});
    if (deletion.error) throw new Error(deletion.error.message);
    const removed=await s.rpc('delete_discount_code',{_id:deletion.data.id});
    const deletedVerify=await s.rpc('verify_discount_code',{_code:deletion.data.code});
    return {invalidRejected:!!invalid.error, oneMonth:expiry.getUTCMonth()===(created.getUTCMonth()+1)%12, winners:results.filter(r=>!r.error).length, retained:retained.data.length, deleteOk:!removed.error, deleteRejected:!!deletedVerify.error};
   }''')
   assert result['invalidRejected'] and result['oneMonth'] and result['winners']==1 and result['retained']==0 and result['deleteOk'] and result['deleteRejected'], result
   print('PASS: backend percentage validation, one-month expiry, concurrent single redemption, admin deletion')
   await page.set_viewport_size({'width':390,'height':844})
   await expect(page.get_by_role('heading', name='Discount Codes', exact=True)).to_be_visible()
   assert await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
   await page.screenshot(path='/tmp/browser/discount-codes/mobile.png')
   print('PASS: mobile width has no horizontal overflow')
  except Exception:
   print(await page.locator('body').aria_snapshot())
   raise
  finally: await browser.close()
asyncio.run(main())
