"""Run from repository root with Python Playwright and Chromium. All requests are mocked."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    ctx=browser.new_context()
    ctx.set_default_timeout(15000)
    ctx.route('**/*', lambda r: r.fulfill(path=root/'tests/mock.html',content_type='text/html')
              if r.request.url == 'https://example.test/' else r.abort())
    p=ctx.new_page()
    p.goto('https://example.test/')
    p.evaluate("""() => {
      const db={'attempt:N1':new Date().toLocaleDateString('sv-SE')}
      chrome.storage={local:{get:async()=>({...db}),set:async values=>Object.assign(db,values)}}
    }""")
    def inject():
        for name in ['streak.js','panel.js']:
            code=(root/name).read_text().replace("mode:'closed'", "mode:'open'")
            p.add_script_tag(content=code)
    p.evaluate("""() => {
      const login=document.createElement('button')
      login.innerText='登录'
      document.body.append(login)
    }""")
    inject()
    def wait(s):
        p.get_by_text(s,exact=False).first.wait_for()
    wait('请先在抖音页面登录')
    p.wait_for_timeout(850)
    assert p.evaluate('clicks')==0
    p.evaluate("document.querySelector('button').remove()")
    wait('已滚动至列表底部')
    print(p.inner_text('#totals'))
    assert p.evaluate('clicks===1 && pane.scrollTop===0 && !opened.length')
    assert p.locator('#list input').count()==18
    p.click('#all')
    assert p.locator(':checked').count()==13
    for n in ('same','N1','N3','N5','N6'):
        assert p.locator(f'input[value="{n}"]').is_disabled()
    p.click('#none')
    for n in ('N0','N8','N19'):
        p.locator(f'input[value="{n}"]').check()
    p.click('#go')
    assert not p.evaluate('opened')
    p.evaluate("overrides.N0='done';render()")
    p.click('#go')
    wait('已尝试发送 1 条，跳过 2 条')
    assert p.evaluate('opened')==['N8','N19']
    assert p.evaluate('sent')==['N19']
    assert p.locator('input[value="N19"]').is_disabled()
    print('PASS: launch, auto scan, selection, state changes, offscreen send')
    inject()
    wait('已滚动至列表底部')
    assert len(ctx.pages)==1 and p.evaluate('clicks')==1
    p.evaluate('changeOnInput=true')
    p.locator('input[value="N7"]').check()
    p.click('#go');p.click('#go')
    wait('火花状态已变化')
    assert p.evaluate('sent')==['N19']
    print('PASS: panel reuse and last-moment change')
    ctx.close()
