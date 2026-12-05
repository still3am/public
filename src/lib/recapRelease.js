export const FIRST_RECAP_YEAR = 2027;
const FIRST_RECAP_RELEASE = Date.parse('2027-12-01T00:00:00-05:00');

export function releasedRecapYear(now = new Date()) {
  if (now.getTime() < FIRST_RECAP_RELEASE) return null;
  return now.getUTCFullYear() - (now.getUTCMonth() === 11 ? 0 : 1);
}

export function recapNoticeFilter(now = new Date()) {
  if (!releasedRecapYear(now)) return {type: {$ne: 'recap_ready'}};
  return {$or: [
    {type: {$ne: 'recap_ready'}},
    {type: 'recap_ready', source_key: {$gte: 'recap:' + FIRST_RECAP_YEAR}},
  ]};
}
