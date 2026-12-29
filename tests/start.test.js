const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const read = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8')

test('a click from outside Douyin opens the site, waits, injects once and reuses only its own tab', async () => {
  let onClick, saved={}, id=0, tab, injected=0, polls=0
  const chrome = {
    action: {onClicked:{addListener:fn=>onClick=fn},setTitle(){},setBadgeText(){}},
    storage:{session:{get:async()=>saved,set:async obj=>saved=obj}},
    tabs:{
      create:async options=>{
        assert.equal(options.url,'https://www.douyin.com/jingxuan')
        polls=0
        return tab={...options,id:++id}
      },
      get:async n=>{
        assert.equal(n,tab.id)
        return ++polls===1 ? {...tab,url:'about:blank'} : tab
      },
      update:async n=>{assert.equal(n,tab.id);return tab}
    },
    scripting:{executeScript:async ({target,files})=>{
      assert.equal(target.tabId,tab.id)
      assert.deepEqual(Array.from(files),['streak.js','panel.js'])
      assert.ok(polls>1)
      injected++
    }}
  }
  const ctx=vm.createContext({chrome,setTimeout:fn=>fn()})
  vm.runInContext(read('open.js'),ctx)
  const launch=()=>onClick({windowId:7,url:'chrome://newtab/'})
  launch();launch()
  await vm.runInContext('launching',ctx)
  assert.equal(id,1)
  assert.equal(injected,1)
  launch();await vm.runInContext('launching',ctx)
  assert.equal(id,1)
  tab.url='https://example.org/'
  launch();await vm.runInContext('launching',ctx)
  assert.equal(id,2)
  assert.equal(injected,3)
})
test('evening helper uses next local day after the cutoff, with no active alarm',()=>{
  const next=vm.runInNewContext(read('evening.js')+'\nnextEvening')
  const date=new Date(2026,11,31,20,0)
  assert.equal(+next(date,'21:30'),+new Date(2026,11,31,21,30))
  assert.equal(+next(date,'20:00'),+new Date(2027,0,1,20,0))
  assert.throws(()=>next(date,'24:00'))
  assert.ok(!JSON.parse(read('manifest.json')).permissions.includes('alarms'))
})
