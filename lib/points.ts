/**
 * Return the start of the current month in Asia/Kolkata as a UTC Date.
 * The leaderboard "This month" tab counts entries from this instant.
 */
export function getMonthStartAsiaKolkata(): Date {
  const now = new Date();

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});

  // Build an ISO-like string for the first day of the current month in
  // Asia/Kolkata. Asia/Kolkata is UTC+5:30 all year (no DST).
  const isoKolkata = `${parts.year}-${parts.month}-01T00:00:00.000+05:30`;
  return new Date(isoKolkata);
}

/**
 * Compute competition ranks with tie handling: tied scores share the same
 * rank, and the next rank skips the tied positions.
 */
export function rankWithTies<T extends { points: number }>(rows: T[]): Array<T & { rank: number }> {
  let currentRank = 0;
  let skip = 0;
  let previousPoints: number | null = null;

  return rows.map((row) => {
    if (previousPoints === null || row.points !== previousPoints) {
      currentRank += 1 + skip;
      skip = 0;
    } else {
      skip += 1;
    }
    previousPoints = row.points;
    return { ...row, rank: currentRank };
  });
}
