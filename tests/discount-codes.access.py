import asyncio
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=15000)
async def check(page):
 return await page.evaluate('''async ()=>{
 const {supabase:s}=await import('/src/integrations/supabase/client.ts');
 const list=await s.from('discount_codes').select('*');
 const calls=await Promise.all([s.rpc('generate_discount_code',{_percentage:20}),s.rpc('verify_discount_code',{_code:'BCI-TEST'}),s.rpc('redeem_discount_code',{_code:'BCI-TEST'}),s.rpc('delete_discount_code',{_id:'00000000-0000-0000-0000-000000000000'})]);
 const insert=await s.from('discount_codes').insert({code:'FORBIDDEN',discount_percentage:10});
 return {rows:list.data?.length??0,denials:calls.filter(c=>c.error).length,insertDenied:!!insert.error};
 }''')
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True)
  c=await signed_in_context(b,viewport={'width':1280,'height':1800});page=await c.new_page()
  try:
   await page.goto('http://localhost:8080/admin',wait_until='domcontentloaded')
   await expect(page.get_by_text('Admin access required',exact=True)).to_be_visible()
   r=await check(page);assert r=={'rows':0,'denials':4,'insertDenied':True},r
   print('PASS: non-admin cannot view, generate, verify, redeem, delete or directly insert codes')
   anon=await b.new_context(viewport={'width':1280,'height':1800});ap=await anon.new_page()
   await ap.goto('http://localhost:8080/',wait_until='domcontentloaded')
   await expect(ap.get_by_role('button',name='Toggle dark mode',exact=True)).to_be_visible()
   r=await check(ap);assert r=={'rows':0,'denials':4,'insertDenied':True},r
   print('PASS: anonymous users cannot access discount data or actions; homepage still loads')
  except Exception:
   print(await page.locator('body').aria_snapshot());raise
  await b.close()
asyncio.run(main())
