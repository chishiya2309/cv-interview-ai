const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function getVietnamDateKey(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // YYYY-MM-DD
}

export function getVietnamNextResetIso(date = new Date()) {
  const todayKey = getVietnamDateKey(date);
  const [year, month, day] = todayKey.split('-').map(Number);
  const nextDayUtc = new Date(Date.UTC(year, month - 1, day + 1));
  const nextKey = nextDayUtc.toISOString().slice(0, 10);
  return `${nextKey}T00:00:00+07:00`;
}
