// One launch path for the toolbar and a future opt-in evening scan.
// Opening a tab never confirms a batch or starts sending.
const landing = 'https://www.douyin.com/jingxuan'
let launching

async function launchScan(windowId) {
  const {scanTab} = await chrome.storage.session.get('scanTab')
  const previous = scanTab == null ? null : await chrome.tabs.get(scanTab).catch(() => null)
  const reuse = previous && previous.windowId === windowId && previous.url === landing
  const tab = reuse
    ? await chrome.tabs.update(previous.id, {active: true})
    : await chrome.tabs.create({url: landing, active: true, windowId})
  await chrome.storage.session.set({scanTab: tab.id})
  for (let i=0; i<100; i++) {
    const info = await chrome.tabs.get(tab.id)
    if (!info.active) throw Error('请在前台启动扫描')
    if (info.url?.startsWith('https://www.douyin.com/')) {
      try {
        await chrome.scripting.executeScript({target:{tabId:tab.id}, files:['streak.js','panel.js'], injectImmediately:true})
        return
      } catch (e) {
        if (info.status === 'complete') throw e
      }
    }
    await new Promise(resolve => setTimeout(resolve,200))
  }
  throw Error('加载超时，请检查抖音站点权限和网络')
}

chrome.action.onClicked.addListener(tab => {
  if (launching) return
  chrome.action.setBadgeText({text:''})
  chrome.action.setTitle({title:'打开抖音并检查待续火花'})
  launching = launchScan(tab.windowId).catch(error => {
    chrome.action.setBadgeText({text:'!'})
    chrome.action.setTitle({title:'启动失败，检查抖音权限后重试 · '+error.message})
  }).finally(() => { launching = null })
})
