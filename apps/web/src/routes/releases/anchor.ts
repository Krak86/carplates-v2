/** `#2027-01-01` on /releases (the link of a day in the Atom feed): the day's element id and the month to open. */
export function releaseAnchor(hash: string): { date: string; month: string } | null {
  const match = /^#((\d{4}-\d{2})-\d{2})$/.exec(hash)
  return match ? { date: match[1]!, month: match[2]! } : null
}
