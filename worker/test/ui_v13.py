# v1.3 browser test: pick a PHB background with a tool choice and a Saltmarsh background in the wizard,
# then buy a ship, assign officers in the Party tab and weather a storm. Needs wrangler dev (MOCK_AI=1) on :8787 and the frontend on :8080.
import asyncio, sys, os
from playwright.async_api import async_playwright
FRONT = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080/'
WORKER = sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:8787'
SHOTS = '/tmp/shots/v13_'
errors = []

async def phone(browser, name):
    ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    await ctx.add_init_script(f"localStorage.setItem('saltmarsh.worker', '{WORKER}'); localStorage.setItem('saltmarsh.prefs', JSON.stringify({{music:0,sfx:0,reduced:true}}));")
    p = await ctx.new_page(); p.on('pageerror', lambda e: errors.append(f'{name}: {e}')); p.on('dialog', lambda d: asyncio.ensure_future(d.accept('Old Pell')))
    return p

async def shot(p, n): await p.screenshot(path=SHOTS + n + '.png', full_page=False)
async def tap(p, sel): await p.locator(sel).first.click()

async def wizard(p, name, bg, tool=None, tie=None):
    await p.get_by_text('Create your character').click(); await p.get_by_text('Start building').click(); await p.fill('#cname', name)
    for i in range(20):
        h = await p.locator('h2').first.inner_text()
        if 'Review' in h: break
        if 'Background' in h:
            await tap(p, f'[data-bg="{bg}"]'); await p.wait_for_timeout(200)
            if tool: await p.select_option('[data-bgtool="0"]', tool); await p.wait_for_timeout(150)
            if tie: await p.select_option('[data-bgtie]', tie); await p.wait_for_timeout(150)
            await shot(p, f'bg_{bg}')
        if 'Skills' in h:
            chips = p.locator('[data-sk]:not([disabled])'); picked = await p.locator('[data-sk].on').count(); k = 0
            while picked < 2 and k < await chips.count():
                c = chips.nth(k)
                if 'on' not in (await c.get_attribute('class')).split(): await c.click(); picked += 1
                k += 1
        await tap(p, '[data-next]'); await p.wait_for_timeout(150)
    await shot(p, f'review_{name}')
    await tap(p, '#wsave'); await p.wait_for_selector('text=View my character', timeout=8000)

async def main():
    os.makedirs('/tmp/shots', exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        A = await phone(browser, 'A'); B = await phone(browser, 'B')
        await A.goto(FRONT); await A.wait_for_selector('#createbtn'); await A.fill('#cname', 'Host'); await tap(A, '#createbtn')
        await A.wait_for_selector('.roomcode', timeout=10000); code = (await A.locator('.roomcode').inner_text()).strip()
        await B.goto(FRONT + '?join=' + code); await B.wait_for_selector('#joinbtn'); await B.fill('#jname', 'Wren'); await tap(B, '#joinbtn'); await B.wait_for_selector('.roomcode', timeout=10000)
        await wizard(A, 'Rook', 'folk_hero', tool="Smith's tools", tie='fire'); print('folk hero saved')
        await wizard(B, 'Wren', 'shipwright', tie='anders'); print('shipwright saved')
        await tap(A, '#ready'); await tap(B, '#ready'); await A.wait_for_timeout(500); await tap(A, '#start')
        await B.wait_for_selector('.parch.dm', timeout=15000)
        await tap(A, '[data-tab="hero"]'); await A.wait_for_timeout(300)
        assert await A.get_by_text('Saltmarsh tie').count() > 0, 'tie shown on sheet'; await shot(A, 'hero_bg')
        await tap(A, '[data-tab="adventure"]'); await A.fill('#msg', 'We buy a ship with our savings'); await tap(A, '#send')
        await A.wait_for_timeout(2500); await tap(A, '[data-tab="party"]'); await A.wait_for_selector('[data-role="captain"]', timeout=10000)
        await A.select_option('[data-role="captain"]', 'p1'); await A.wait_for_timeout(400)
        await A.select_option('[data-role="first_mate"]', 'npc'); await A.wait_for_timeout(600)
        await tap(B, '[data-tab="party"]'); await B.wait_for_selector('[data-shipact="patch"]', timeout=8000); await shot(B, 'ship_panel_wright')
        await tap(A, '[data-tab="adventure"]'); await A.fill('#msg', 'A storm rolls in as we sail out'); await tap(A, '#send'); await A.wait_for_timeout(3000)
        await shot(A, 'storm_log'); await tap(A, '[data-tab="party"]'); await A.wait_for_timeout(400); await shot(A, 'ship_panel_after_storm')
        await browser.close()
    print('JS errors:', errors if errors else 'none'); sys.exit(1 if errors else 0)
asyncio.run(main())
