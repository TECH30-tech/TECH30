// Submitter fields shown on /submissions. Email is selected for admins only,
// so it never reaches the server component's output for anyone else.
export const submissionUserSelect = (isAdmin: boolean) =>
  ({ name: true, memberId: true, branch: true, year: true, ...(isAdmin && { email: true as const }) });
