// Pure preparation for an opt-in local-time schedule. No alarms are registered.
function nextEvening(now, localTime) {
  if (!/^(?:1[89]|2[0-3]):[0-5][0-9]$/.test(localTime)) {
    throw new RangeError('请选择 18:00 到 23:59 的本地时间')
  }
  const [hours, minutes] = localTime.split(':').map(Number)
  const next = new Date(now)
  next.setHours(hours, minutes, 0, 0)
  if (next <= now) next.setDate(next.getDate()+1)
  return next
}
