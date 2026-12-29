// Only inspect the streak widget. A message, nickname or unread badge is not evidence.
globalThis.sparkStatus = function sparkStatus(scope) {
  const icons = scope?.querySelectorAll('.commonStreakicon')
  if (icons?.length !== 1) return 'unknown'
  const image = icons[0]
  const widget = image.closest('.commonStreakstreakContainer')
  if (!widget || !scope.contains(widget)) return 'unknown'
  const text = [widget.innerText, ...[widget,image].flatMap(el =>
    ['alt','title','aria-label'].map(key => el.getAttribute(key)))]
    .filter(Boolean).join(' ').replace(/\s/g,'')
  if (/重燃|恢复|补签|复活|已熄灭|已中断|已断|等待对方|待对方/.test(text)) return 'special'
  const pending = /(?:今日|今天)?(?:尚未续|未续|待续|未点亮)/.test(text)
  const done = /(?:今日|今天)?(?:已续|已点亮|已完成)/.test(text)
  const src = (image.getAttribute('src') || '').split(/[?#]/)[0]
  // The web client uses gray_normal for both pending and recovery states.
  const gray = /\/flame_icon\/normal\/gray_normal\.png(?:~[^/]*)?$/i.test(src)
  const lit = /\/chat_days_normal_3140(?:%40|@)3x\.png(?:~[^/]*)?$/i.test(src)
  if ((pending && (done || lit)) || (done && gray)) return 'unknown'
  if (done) return 'done'
  if (pending) return 'pending'
  if (widget.querySelector('.commonStreaklabelText') ||
      !/^[1-9]\d*天?$/.test(text)) return 'unknown'
  if (gray) return 'pending'
  if (lit) return 'done'
  return 'unknown'
}
