chrome.action.onClicked.addListener(async tab=>{
 if(!/^https:\/\/(www\.)?douyin\.com\//.test(tab.url||'')){
   await chrome.action.setBadgeText({tabId:tab.id,text:'抖音'})
   return
 }
 await chrome.scripting.executeScript({target:{tabId:tab.id},files:['panel.js']})
})
