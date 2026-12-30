export const FIRST_RECAP_YEAR = 2027;

export function releasedRecapYear(now = new Date()) {
  if (!Number.isFinite(now.getTime())) return null;
  const year=now.getUTCFullYear();
  // December 1 at midnight Eastern (standard time, UTC-05:00) each year.
  const released=now.getTime()>=Date.UTC(year,11,1,5)?year:year-1;
  return released>=FIRST_RECAP_YEAR?released:null;
}

export function recapNoticeFilter(now = new Date()) {
  if (!releasedRecapYear(now)) return {type: {$ne: 'recap_ready'}};
  return {$or: [
    {type: {$ne: 'recap_ready'}},
    {type: 'recap_ready', source_key: {$gte: 'recap:' + FIRST_RECAP_YEAR}},
  ]};
}
