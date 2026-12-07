# Browser end-to-end test: two phones play together. Needs: wrangler dev (MOCK_AI=1) on :8787 and the frontend served on :8080.
import asyncio, sys, re
from playwright.async_api import async_playwright
FRONT = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080/'
WORKER = sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:8787'
SHOTS = '/tmp/shots/'
errors = []

async def phone(browser, name):
    ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    await ctx.add_init_script(f"localStorage.setItem('saltmarsh.worker', '{WORKER}'); localStorage.setItem('saltmarsh.prefs', JSON.stringify({{music:0,sfx:0,reduced:true}}));")
    p = await ctx.new_page()
    p.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    p.on('console', lambda m: m.type == 'error' and 'fonts.g' not in m.text and errors.append(f'{name} console: {m.text}'))
    return p

async def shot(p, n): await p.screenshot(path=SHOTS + n + '.png', full_page=False)
async def tap(p, sel, **kw): await p.locator(sel, **kw).first.click()

async def wizard(p, name, use_ai=False):
    await p.get_by_text('Create your character').click()
    if use_ai:
        await p.fill('#aiprompt', 'A singing sailor bard'); await tap(p, '#aibtn')
        await p.wait_for_selector('#cname', timeout=10000)
    else:
        await p.get_by_text('Start building').click()
    await p.fill('#cname', name)
    for i in range(20):
        h = await p.locator('h2').first.inner_text()
        if 'Review' in h: break
        if 'Skills' in h:
            chips = p.locator('[data-sk]:not([disabled])')
            n = await chips.count(); picked = await p.locator('[data-sk].on').count(); k = 0
            while picked < (2 if not use_ai else 3) and k < n:
                c = chips.nth(k); cls = await c.get_attribute('class')
                if 'on' not in cls.split(): await c.click(); picked += 1
                k += 1
        if i == 1 and not use_ai: await shot(p, '02_wizard_race')
        if 'Ability' in h: await shot(p, '03_wizard_abilities_' + name)
        if 'Spells' in h: await shot(p, '04_wizard_spells')
        await tap(p, '[data-next]')
        await p.wait_for_timeout(150)
    await shot(p, '05_wizard_review_' + name)
    await tap(p, '#wsave')
    await p.wait_for_selector('text=View my character', timeout=8000)

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        A = await phone(browser, 'A'); B = await phone(browser, 'B')
        await A.goto(FRONT); await A.wait_for_selector('#createbtn'); await shot(A, '01_home')
        await A.fill('#cname', 'Alice'); await tap(A, '#createbtn')
        await A.wait_for_selector('.roomcode', timeout=10000); code = (await A.locator('.roomcode').inner_text()).strip()
        print('room code', code); await shot(A, '06_lobby')
        await B.goto(FRONT + '?join=' + code); await B.wait_for_selector('#joinbtn')
        await B.fill('#jname', 'Bob'); await tap(B, '#joinbtn'); await B.wait_for_selector('.roomcode', timeout=10000)
        await wizard(A, 'Brannoc'); print('A character done')
        await wizard(B, 'Marin', use_ai=True); print('B character done')
        await tap(A, '#ready'); await tap(B, '#ready'); await A.wait_for_timeout(500)
        await A.wait_for_selector('#start:not([disabled])', timeout=5000); await shot(A, '07_lobby_ready'); await tap(A, '#start')
        await A.wait_for_selector('.parch.dm', timeout=15000); await B.wait_for_selector('.parch.dm', timeout=15000)
        await A.wait_for_timeout(2600); await shot(A, '08_adventure_A'); await shot(B, '09_adventure_B')
        # skill check
        await A.fill('#msg', 'I search the floor for clues'); await tap(A, '#send')
        await A.wait_for_selector('.rollbtn', timeout=15000); await shot(A, '10_roll_prompt'); await tap(A, '.rollbtn')
        await A.wait_for_selector('.dicebox', timeout=5000); await A.wait_for_timeout(500); await shot(A, '11_dice')
        await A.wait_for_timeout(3000)
        # combat
        await B.fill('#msg', 'I attack the smugglers!'); await tap(B, '#send')
        for p in (A, B):
            await p.wait_for_selector('#initroll', timeout=15000)
        await shot(A, '12_initiative'); await tap(A, '#initroll'); await tap(B, '#initroll')
        await A.wait_for_selector('.bgrid', timeout=10000); await A.wait_for_timeout(3500)
        await shot(A, '13_combat_A'); await shot(B, '14_combat_B')
        for i in range(60):
            if await A.locator('.bgrid').count() == 0: break
            acted = False
            for p, nm in ((A, 'A'), (B, 'B')):
                if await p.locator('.dicelayer').count(): await p.locator('.dicelayer').first.click(); await p.wait_for_timeout(300)
                if await p.locator('[data-a="end_turn"]').count() == 0: continue
                acted = True
                # try attack nearest enemy; if out of reach, move first
                await tap(p, '[data-a="attack"]'); await p.wait_for_timeout(150)
                tgt = p.locator('.token.enemy.targetable')
                if await tgt.count():
                    await tgt.first.click(force=True); await p.wait_for_timeout(700)
                    if await p.locator('.toast.err').count():
                        await p.wait_for_timeout(300)
                        if await p.locator('#cancelmode').count(): await tap(p, '#cancelmode')
                        if await p.locator('[data-a="move"]:not([disabled])').count():
                            await tap(p, '[data-a="move"]'); await p.wait_for_timeout(150)
                            cells = p.locator('.cell.reach')
                            if await cells.count():
                                # choose the reachable cell with the largest x (enemies start on the right)
                                best = None; bx = -1
                                for j in range(await cells.count()):
                                    x = int(await cells.nth(j).get_attribute('data-x'))
                                    if x > bx: bx = x; best = cells.nth(j)
                                await best.click(force=True); await p.wait_for_timeout(600)
                                await tap(p, '[data-a="attack"]'); await p.wait_for_timeout(150)
                                if await p.locator('.token.enemy.targetable').count(): await p.locator('.token.enemy.targetable').first.click(force=True); await p.wait_for_timeout(600)
                if i == 1: await shot(p, f'15_combat_turn_{nm}')
                if await p.locator('#cancelmode').count(): await tap(p, '#cancelmode')
                if await p.locator('.dicelayer').count(): await p.locator('.dicelayer').first.click()
                if await p.locator('[data-a="end_turn"]').count(): await tap(p, '[data-a="end_turn"]')
                await p.wait_for_timeout(500)
            if not acted: await A.wait_for_timeout(600)
        await A.wait_for_timeout(3000); await shot(A, '16_after_combat')
        # tabs
        for t in ['hero', 'pack', 'magic', 'map', 'journal', 'party', 'gear']:
            await tap(A, f'[data-tab="{t}"]'); await A.wait_for_timeout(400); await shot(A, f'20_tab_{t}')
        await tap(B, '[data-tab="magic"]'); await B.wait_for_timeout(300); await shot(B, '21_magic_bard')
        await tap(B, '[data-tab="hero"]'); await B.wait_for_timeout(300); await shot(B, '22_hero_bard')
        # chat
        await tap(B, '[data-tab="party"]'); await B.fill('#chatin', 'Nice fight!'); await tap(B, '#chatsend'); await A.wait_for_timeout(600); await shot(A, '23_party_chat')
        # reload / resume
        await B.reload(); await B.wait_for_selector('.nav', timeout=10000); await B.wait_for_timeout(800); await shot(B, '24_resumed')
        await browser.close()
    print('JS errors:', errors if errors else 'none')
asyncio.run(main())
