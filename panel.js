void (async () => {
  if (document.readyState === 'loading') {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true}))
  }
  if (globalThis.sparkPanel?.isConnected) {
    globalThis.sparkRescan?.()
    return
  }
  const classify = globalThis.sparkStatus
  const host = globalThis.sparkPanel = document.createElement('div')
  host.style.cssText = 'all:initial;position:fixed;left:16px;top:60px;z-index:2147483647'
  const root = host.attachShadow({mode:'closed'})
  root.innerHTML = `<style>
    *{box-sizing:border-box}section{width:min(354px,95vw);background:#191925;color:#fafaff;padding:18px;border-radius:18px;box-shadow:0 12px 50px #0005;font:14px/1.6 system-ui;max-height:85vh;overflow:auto}
    header,label{display:flex;align-items:center;gap:9px}
    strong{font-size:19px;margin-right:auto}small{color:#bbbacc;font-size:12px;margin-left:auto;white-space:nowrap}
    button,input{font:inherit;border:0;border-radius:9px;padding:8px;color:inherit;background:#323242}
    button{cursor:pointer}button:hover{background:#45455c}button:disabled{opacity:.55;cursor:default}
    #msg{width:100%;margin:6px 0 12px;padding:11px}#list{margin:10px 0;max-height:36vh;overflow:auto}
    label{padding:7px 2px;cursor:pointer;border-bottom:1px solid #ffffff12;overflow-wrap:anywhere}
    label:has(input:disabled){color:#aaa9bc}label:has(input:checked){background:#323242}input[type=checkbox]{accent-color:#ed4167;flex:none;width:16px;height:16px}
    #go{background:#ed4167;width:100%;font-weight:700}
    footer{margin-top:12px;color:#80e8d6;white-space:pre-wrap;overflow-wrap:anywhere}
  </style><section><header><strong>🔥 火花助手 <small>0.5</small></strong><button id="deep">重新扫描</button><button id="close">关闭</button></header>
  <div id="totals" style="margin-top:12px;color:#80e8d6">准备检查火花…</div>
  <header style="margin-top:12px"><button id="all">全选待续</button><button id="none">取消全选</button><small id="count"></small></header><div id="list"></div>本次消息<input id="msg" maxlength="150" value="续个火花 🔥">
  <button id="probe" style="width:100%;margin-bottom:8px">测试打开（不发送）</button><button id="go">预览发送名单</button><footer></footer></section>`
  for (const type of ['mousedown','pointerdown','click','keydown','keyup']) {
    root.addEventListener(type, e => e.stopPropagation())
  }
  document.documentElement.append(host)
  const $ = s => root.querySelector(s)
  const status = s => {
    $('footer').textContent = s
  }
  const all = s => [...document.querySelectorAll(s)].filter(e =>
    e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
  function check(ok, reason) { if (!ok) throw Error(reason) }
  function one(s) {
    const items = all(s)
    check(items.length === 1, '无法唯一定位私信控件，请返回消息列表后刷新。')
    return items[0]
  }
  const row = '.conversationConversationItemwrapper'
  const title = '.conversationConversationItemtitle'
  const head = '.StackLayoutStackChatHeadertitle,[class*="ChatHeadertitle" i]:not([class*="Container" i]):not([class*="Icon" i]):not([class*="Wrapper" i]):not([class*="Bar" i])'
  const area = '.componentsRightPanelinputArea '
  const editor = '.componentsRightPanelinputArea [contenteditable=true],.messageEditorinputArea[contenteditable=true],.messageEditorimChatEditorContainer [contenteditable=plaintext-only]'
  const send = area + '.e2e-send-msg-btn'
  const back = '.StackLayoutStackTitleBarbackBtn'
  const icon = '.commonStreakicon'
  const day = () => new Date().toLocaleDateString('sv-SE')
  const store = chrome.storage.local
  let plan, busy = false, stopped = false, selected = new Set()
  const reset = () => { plan = null; $('#go').textContent = '预览发送名单' }
  const controls = disabled => root.querySelectorAll('button:not(#close),input:not([data-blocked])')
    .forEach(e => e.disabled = disabled)
  function cancel() {
    stopped = true
    reset()
    status('已停止。请检查草稿，已点击的发送无法撤回。')
  }
  const escape = e => { if (e.key === 'Escape') cancel() }
  window.addEventListener('keydown', escape, true)
  $('#close').onclick = () => {
    cancel()
    window.removeEventListener('keydown', escape, true)
    delete globalThis.sparkRescan
    host.remove()
  }
  function rows() {
    return all(row).map(el => ({
      el, name:el.querySelector(title)?.innerText.trim(), spark:!!el.querySelector(icon)
    })).filter(r => r.name)
  }
  function friend(name) {
    const matches = rows().filter(r => r.name === name)
    check(matches.length === 1 && matches[0].spark, '重名、未加载或火花标记变化：' + name)
    return matches[0].el
  }
  let catalog = new Map()
  function scroller() {
    let el = all(row)[0]?.parentElement
    while (el && el !== document.body && el !== document.documentElement) {
      if (el.clientHeight && el.scrollHeight > el.clientHeight &&
          /auto|scroll|overlay/.test(getComputedStyle(el).overflowY)) return el
      el = el.parentElement
    }
  }
  function collect(map, container) {
    const top = container?.getBoundingClientRect().top || 0
    const offset = container?.scrollTop || 0
    const seen = new Set()
    for (const {name,el,spark} of rows()) {
      const y = Math.round(el.getBoundingClientRect().top - top + offset)
      const entry = map.get(name) || {name,y,offset}
      if (seen.has(name) || Math.abs(entry.y-y)>12) entry.duplicate = true
      seen.add(name)
      entry.spark ||= spark
      if (spark) {
        const state = classify(el)
        entry.state = entry.state && entry.state !== state ? 'unknown' : state
      }
      entry.unread = !!el.querySelector('[class*=UnReadCount]')
      map.set(name,entry)
    }
  }
  async function move(el,y,date) {
    active(date)
    check(el.isConnected && el.clientHeight,'消息列表已关闭，请重新扫描。')
    el.scrollTo({top:y,behavior:'instant'})
    await sleep(280)
    active(date)
    check(el.isConnected && el.clientHeight,'列表发生变化，请重新扫描。')
  }
  async function walk(el,date,visit) {
    let bottom = 0
    for (let i=0,y=0;i<600;i++) {
      await move(el,y,date)
      if (visit()) return true
      const end = el.scrollHeight-el.clientHeight
      if (el.scrollTop >= end-2) {
        if (++bottom >= 6) return false
        y = end
      } else {
        bottom = 0
        y = Math.min(end,el.scrollTop+Math.max(1,Math.floor(el.clientHeight*0.65)))
      }
    }
    throw Error('扫描达到步数上限，列表可能未加载完。请缩小会话范围后重试。')
  }
  async function locate(name,date) {
    const entry = catalog.get(name)
    check(entry && !entry.duplicate,'请重新扫描并核对重名。')
    if (rows().some(r => r.name === name)) return
    const el = scroller()
    check(el,'请返回消息列表，再点重新扫描。')
    status('正在滚动查找 '+name+' · Esc 停止')
    await move(el,entry.offset,date)
    const found = () => rows().some(r => r.name === name)
    check(found() || await walk(el,date,found),'未找到 '+name+'，请重新扫描。')
  }
  function count() {
    const available = root.querySelectorAll('#list input:not([data-blocked])').length
    $('#count').textContent = '已选 '+selected.size+' / '+available
  }
  function selectAll(on) {
    reset()
    selected.clear()
    for (const box of root.querySelectorAll('#list input:not([data-blocked])')) {
      box.checked = on
      if (on) selected.add(box.value)
    }
    count()
    status(on ? '已选中列表内可选会话，请排除群聊和不需要发送的好友。' : '已取消全选。')
  }
  $('#all').onclick = () => selectAll(true)
  $('#none').onclick = () => selectAll(false)
  async function scan(full=false, reuse=false) {
    reset()
    const db = await store.get(null)
    const el = scroller()
    const next = reuse ? catalog : new Map()
    const date = day()
    if (full && el) {
      check(!headers().length,'请先返回消息列表。')
      const original = el.scrollTop
      try {
        await walk(el,date,() => {
          collect(next,el)
          status('扫描中 · 已记录 '+next.size+' 个昵称 · Esc 停止')
          return false
        })
      } finally {
        if (el.isConnected) el.scrollTo({top:original,behavior:'instant'})
      }
    } else if (!reuse) collect(next,el)
    catalog = next
    const sparks = [...catalog.values()].filter(r => r.spark)
    const labels = {done:'已续',special:'特殊状态',unknown:'无法判断'}
    for (const entry of sparks) {
      entry.reason = entry.duplicate ? '重名' : labels[entry.state] ||
        (db['attempt:'+entry.name] === day() ? '今日已尝试' : '')
    }
    sparks.sort((a,b) => Number(!!a.reason)-Number(!!b.reason))
    const pending = sparks.filter(r => !r.reason).length
    const done = sparks.filter(r => r.reason === '已续').length
    $('#totals').textContent = '待续可选 '+pending+'　已续 '+done+'　其他跳过 '+(sparks.length-pending-done)
    $('#list').replaceChildren()
    selected.clear()
    for (const {name,unread,reason} of sparks) {
      const item = document.createElement('label')
      const box = document.createElement('input')
      const tag = document.createElement('small')
      box.type = 'checkbox'; box.value = name
      if (reason) { box.disabled = true; box.dataset.blocked = '1' }
      tag.textContent = reason || (unread ? '待续 · 未读' : '待续')
      box.onchange = () => {
        if (box.checked) selected.add(name)
        else selected.delete(name)
        reset()
        count()
        status('已选 '+selected.size+' 个会话')
      }
      item.append(box,document.createTextNode(name),tag)
      $('#list').append(item)
    }
    count()
    const scope = full && el ? '已滚动至列表底部' : full ? '已检查当前列表' : '当前已加载'
    status(catalog.size ? scope+' · 火花 '+sparks.length+' 个。'+(full ? '只选待续。灰色也可能在等对方回复，请排除已发和群聊。' : '点「重新扫描」查找更多。') :
      '请打开抖音顶部「消息」，返回列表后再扫描。')
  }
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
  function active(date) {
    check(!stopped && host.isConnected && !document.hidden && day() === date, '已停止、切换标签页或日期变化。请检查草稿。')
  }
  async function waitFor(test,date,error) {
    for (let i=0;i<50;i++) {
      active(date)
      if (test()) return
      await sleep(100)
    }
    throw Error(error)
  }
  function current(name,date) {
    active(date)
    check(headers().length === 1,'未识别唯一聊天标题。')
    const h = headers()[0]
    check(h.innerText.trim() === name && h.parentElement.querySelector(icon), '聊天标题或火花不符，已停止。')
    return one(editor)
  }
  function click(el) {
    if (typeof el.click === 'function') el.click()
    else el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}))
  }
  const text = box => box.innerText.replace(/[\u200b\ufeff]/g,'').trim()
  const empty = box => !text(box) && !box.querySelector('img,video,[contenteditable=false]')
  function headers() {
    return all(head).filter(h => !h.closest(row) && h.parentElement.querySelector(icon))
  }
  function matches(name) {
    const list = headers()
    return list.length === 1 && list[0].innerText.trim() === name
  }
  function openRow(name) {
    const line = friend(name)
    check(classify(line) === 'pending','火花状态变化，请重新扫描。')
    line.scrollIntoView({block:'nearest'})
    const target = line.querySelector(title)
    const rect = target.getBoundingClientRect()
    const opts = {bubbles:true,cancelable:true,composed:true,view:window,
      clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2,detail:1}
    for (const type of ['pointerdown','mousedown','pointerup','mouseup','click']) {
      if (!target.isConnected || stopped || !line.contains(target) ||
          target.innerText.trim() !== name) break
      const params = {...opts,buttons:type.endsWith('down') ? 1 : 0}
      target.dispatchEvent(type.startsWith('pointer') ?
        new PointerEvent(type,{...params,pointerType:'mouse',isPrimary:true}) :
        new MouseEvent(type,params))
    }
  }
  async function openChat(name,date) {
    active(date)
    status('正在打开 '+name+' · Esc 停止')
    if (!matches(name)) {
      check(rows().length,'消息列表已收起，请重新点击抖音顶部「消息」。')
      await locate(name,date)
      active(date)
      if (classify(friend(name)) !== 'pending') return null
      openRow(name)
    }
    for (let i=0;i<120;i++) {
      active(date)
      if (matches(name) && all(editor).length === 1) {
        await sleep(450)
        return current(name,date)
      }
      if (i===25 && !all(editor).length && !headers().length) {
        status('请手动点开「'+name+'」的聊天窗口，插件将继续核对。按 Esc 取消。')
      }
      await sleep(100)
    }
    const info = '（标题 '+headers().length+'，输入框 '+all(editor).length+'）'
    if (headers().length && !matches(name)) throw Error('聊天标题不匹配，已停止。'+info)
    if (all(editor).length && !headers().length) throw Error('未识别聊天标题或火花，请使用顶部「消息」浮窗。'+info)
    if (headers().length) throw Error('聊天已打开，未找到唯一可用输入框。'+info)
    throw Error((rows().length ? '会话点击未生效，请手动打开该好友，再点测试。' : '消息浮窗已收起，请重新打开「消息」。')+info)
  }
  function stillPending(name) {
    if (!matches(name) || classify(headers()[0].parentElement) !== 'pending') return false
    const visible = rows().filter(r => r.name === name)
    return !visible.length || (visible.length === 1 && classify(visible[0].el) === 'pending')
  }
  async function returnToList(date) {
    if (!all(back).length && rows().length) return
    click(one(back))
    await waitFor(() => !headers().length && rows().length,date,'请手动返回消息列表。')
  }
  async function run({names,msg,date}) {
    let count = 0
    for (const name of names) {
      const key = 'attempt:'+name
      const db = await store.get(key)
      active(date)
      if (db[key] === date) continue
      check(catalog.get(name)?.state === 'pending' && !catalog.get(name).duplicate,'名单无效，请重扫。')
      const box = await openChat(name,date)
      if (!box || !stillPending(name)) {
        catalog.get(name).state = box ? classify(headers()[0].parentElement) : classify(friend(name))
        if (catalog.get(name).state === 'pending') catalog.get(name).state = 'unknown'
        if (box) await returnToList(date)
        continue
      }
      check(empty(box),'发现草稿，已停止。')
      box.focus()
      check(current(name,date) === box && document.activeElement === box && empty(box) && stillPending(name),'输入框状态异常。')
      document.execCommand('insertText',false,msg)
      await sleep(400)
      function verify() {
        check(current(name,date) === box && text(box) === msg,'内容变化，已停止。请检查草稿。')
        check(stillPending(name),'火花状态已变化，未发送。请检查输入框中的草稿。')
        const button = one(send)
        check(!button.closest('[aria-disabled=true],:disabled') && getComputedStyle(button).pointerEvents !== 'none','发送键不可用。')
        return button
      }
      const button = verify()
      await store.set({[key]:date})
      check(verify() === button,'发送控件变化，请手动核对。')
      click(button)
      await waitFor(() => empty(current(name,date)),date,'发送结果不明，请手动核对 '+name)
      count++
      await sleep(600)
      current(name,date)
      await returnToList(date)
    }
    await scan(false,true)
    status('已尝试发送 '+count+' 条，跳过 '+(names.length-count)+' 条。请核实送达和火花状态。')
  }
  async function task(fn) {
    if (busy) return
    busy = true
    stopped = false
    controls(true)
    try { await fn() }
    catch (e) {
      reset()
      if (!catalog.size) $('#totals').textContent = '扫描未完成'
      status(e.message)
    }
    finally { busy = false; controls(false) }
  }
  $('#probe').onclick = e => {
    if (!e.isTrusted) return
    task(async () => {
      reset()
      check(selected.size === 1,'请只勾选一位好友。测试打开可能标为已读。')
      const [name] = selected
      const box = await openChat(name,day())
      check(box && stillPending(name),'待续状态无法确认，已跳过。请重新扫描。')
      check(empty(box),'已打开，检测到草稿，未修改。')
      check(all(send).length === 1,'聊天已打开，未识别唯一发送按钮。未输入消息。')
      status('测试通过，标题、火花、输入框和发送键均已识别。未输入或发送消息。')
    })
  }
  function messageEntry() {
    const candidates = all('p,span,button,li,[role=button],div[aria-label="消息"]').filter(el =>
      (el.innerText.trim() === '消息' || el.getAttribute('aria-label') === '消息') &&
      el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().top < 130 &&
      el.closest('#douyin-header,header,pace-island,[role=banner]'))
    const leaves = candidates.filter(el => !candidates.some(child => el !== child && el.contains(child)))
    return leaves.length === 1 ? leaves[0] : null
  }
  async function start() {
    reset()
    selected.clear()
    catalog.clear()
    $('#list').replaceChildren()
    count()
    $('#totals').textContent = '准备检查火花…'
    status('正在打开抖音消息…')
    const date = day()
    let clicks = 0
    let nextTry = Date.now()+650
    for (let i=0;i<100;i++) {
      active(date)
      if (headers().length) {
        const box = all(editor)
        check(box.length === 1 && empty(box) && all(back).length === 1,
          '当前有草稿或聊天窗口正在加载，请处理后重试。')
        await returnToList(date)
      }
      if (rows().length) {
        await sleep(550)
        active(date)
        if (rows().length) return scan(true)
      }
      const loading = all('.componentsLeftPanelwrapper,.conversationConversationListwrapper').length
      const login = all('button').some(el => ['登录','Login'].includes(el.innerText.trim()))
      if (login) status('请先在抖音页面登录，登录后点「重新扫描」。')
      if (!login && !loading && clicks < 2 && Date.now() >= nextTry) {
        const button = messageEntry()
        if (button) {
          click(button)
          clicks++
          nextTry = Date.now()+5000
        }
      }
      if (i===25) status('正在等待私信列表。如登录已过期，请在抖音登录后点「重新扫描」。')
      await sleep(200)
    }
    throw Error('未加载私信列表。请检查登录状态和网络，点「重新扫描」。')
  }
  globalThis.sparkRescan = () => task(start)
  $('#deep').onclick = globalThis.sparkRescan
  $('#msg').oninput = () => {reset();status('请重新预览。')}
  $('#go').onclick = e => {
    if (!e.isTrusted) return
    task(async () => {

      if (!plan) {
        const msg = $('#msg').value.trim()
        check(selected.size && msg,'请勾选好友并填写消息。')
        const names = [...selected]
        check(names.every(n => catalog.has(n) && !catalog.get(n).duplicate && catalog.get(n).state === 'pending' && !catalog.get(n).reason),'请重新扫描。')
        await store.set({msg})
        if (stopped) return
        plan = {names,msg,date:day()}
        status('收件人：'+names.join('、')+'\n内容：'+msg+'\n打开会话可能标为已读。按 Esc 停止。')
        $('#go').textContent = '确认发送给 '+names.length+' 人'
      } else {
        const batch = plan
        reset()
        await navigator.locks.request('spark-send',{ifAvailable:true},lock => {
          check(lock,'已有任务在运行。')
          return run(batch)
        })
      }
    })
  }
  await task(async () => {
    const {msg} = await store.get('msg')
    if (msg) $('#msg').value = msg
    await start()
  })
})()
