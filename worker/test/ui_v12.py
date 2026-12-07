# v1.2 browser test: import a Wechselkind/Urchin character file, play to level 3 and pick Battle Master in the UI.
# Needs: wrangler dev (MOCK_AI=1) on :8787 and the frontend served on :8080.
# Usage: python3 test/ui_v12.py [frontend-url] [worker-url]
import asyncio, sys, os
from playwright.async_api import async_playwright
FRONT = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080/'
WORKER = sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:8787'
CHARFILE = os.path.join(os.path.dirname(__file__), '..', '..', 'characters', 'zenyck-fairmaine.json')
SHOTS = '/tmp/shots/v12_'
errors = []

async def phone(browser, name):
    ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    await ctx.add_init_script(f"localStorage.setItem('saltmarsh.worker', '{WORKER}'); localStorage.setItem('saltmarsh.prefs', JSON.stringify({{music:0,sfx:0,reduced:true}}));")
    p = await ctx.new_page()
    p.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    return p

async def shot(p, n): await p.screenshot(path=SHOTS + n + '.png', full_page=False)
async def tap(p, sel): await p.locator(sel).first.click()

async def to_review(p, pick_skills=False):
    for i in range(20):
        h = await p.locator('h2').first.inner_text()
        if 'Review' in h: return
        if pick_skills and 'Skills' in h:
            chips = p.locator('[data-sk]:not([disabled])'); picked = await p.locator('[data-sk].on').count(); k = 0
            while picked < 2 and k < await chips.count():
                c = chips.nth(k)
                if 'on' not in (await c.get_attribute('class')).split(): await c.click(); picked += 1
                k += 1
        await tap(p, '[data-next]'); await p.wait_for_timeout(150)
    raise RuntimeError('wizard never reached Review: ' + h)

async def main():
    os.makedirs('/tmp/shots', exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        A = await phone(browser, 'A'); B = await phone(browser, 'B')
        await A.goto(FRONT); await A.wait_for_selector('#createbtn'); await A.fill('#cname', 'Host'); await tap(A, '#createbtn')
        await A.wait_for_selector('.roomcode', timeout=10000); code = (await A.locator('.roomcode').inner_text()).strip()
        await B.goto(FRONT + '?join=' + code); await B.wait_for_selector('#joinbtn'); await B.fill('#jname', 'Zen'); await tap(B, '#joinbtn'); await B.wait_for_selector('.roomcode', timeout=10000)
        print('room', code)

        # B imports the optional character file
        await B.get_by_text('Create your character').click(); await B.wait_for_selector('#charfile', state='attached')
        await B.set_input_files('#charfile', CHARFILE); await B.wait_for_timeout(500); await shot(B, '01_imported')
        assert await B.locator('#cname').input_value() == 'Zenyck Fairmaine'
        await to_review(B); await shot(B, '02_review')
        review = await B.locator('main, body').first.inner_text()
        for needle in ['Wechselkind', 'Urchin', 'Stitch']: assert needle in review, needle + ' missing from review'
        await tap(B, '#wsave'); await B.wait_for_selector('text=View my character', timeout=8000); print('Zenyck saved from file')

        # A builds a quick default character
        await A.get_by_text('Create your character').click(); await A.get_by_text('Start building').click(); await A.fill('#cname', 'Brannoc')
        await to_review(A, pick_skills=True); await tap(A, '#wsave'); await A.wait_for_selector('text=View my character', timeout=8000)
        await tap(A, '#ready'); await tap(B, '#ready'); await A.wait_for_timeout(500)
        await A.wait_for_selector('#start:not([disabled])', timeout=5000); await tap(A, '#start')
        await B.wait_for_selector('.parch.dm', timeout=15000)

        await tap(B, '[data-tab="hero"]'); await B.wait_for_timeout(400)
        assert await B.get_by_text('Special nature').count() > 0, 'Special nature panel missing'
        await shot(B, '03_hero_special')

        for lvl in (2, 3):
            await A.fill('#msg', 'We reached a milestone in our journey'); await tap(A, '#send')
            await B.wait_for_selector('#lvlup', timeout=15000); await tap(B, '#lvlup'); await B.wait_for_timeout(400)
            if lvl == 3:
                await tap(B, '[data-sub="battle_master"]'); await B.wait_for_timeout(200)
                for k in ('riposte', 'precision_attack', 'feinting_attack'):
                    await tap(B, f'[data-mv="{k}"]'); await B.wait_for_timeout(120)
                await B.select_option('#tool', index=1); await shot(B, '04_levelup_battle_master')
            await tap(B, '#lvdone'); await B.wait_for_timeout(900)
            await tap(B, '[data-tab="hero"]'); await B.wait_for_timeout(300)
            assert await B.get_by_text(f'Fighter {lvl}').count() > 0, f'level {lvl} not shown'
        assert await B.get_by_text('Maneuvers').count() > 0, 'Maneuvers panel missing'
        await shot(B, '05_hero_maneuvers'); print('Battle Master level 3 via UI')

        # host-only sourcebook toggles in settings
        await tap(A, '[data-tab="gear"]'); await A.wait_for_timeout(400)
        assert await A.locator('[data-src]').count() > 0, 'host should see sourcebook toggles'; await shot(A, '06_host_sources')
        await tap(B, '[data-tab="gear"]'); await B.wait_for_timeout(400)
        assert await B.locator('[data-src]:not([disabled])').count() == 0, 'partner must not be able to toggle sourcebooks'
        await browser.close()
    print('JS errors:', errors if errors else 'none')
    sys.exit(1 if errors else 0)
asyncio.run(main())
