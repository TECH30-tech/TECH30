# Test disputes

Tests the fixer believes are wrong. The test files are unchanged; the owner of `e2e/` decides.

## APPLY-025 · stale page does not overwrite newer saved text (SB-30)

- **Test:** `e2e/p1/apply.spec.ts`, "APPLY-025 a stale page does not overwrite newer saved text (SB-30)".
- **Claim:** the test reads the field once, right after hydration, and treats that value as "what the page showed". The fix for APPLY-004 loads the latest draft just after hydration. So the page can change from A to B *after* the test reads A, and still *before* the test types C.
- **Flaky, not broken:** run alone, it failed 5 of 9 times (3/3, then 2/6). It passed in the full suite. The result depends on whether the hydration `GET` returns before or after the test reads the field.
- **Evidence (trace of a failing run):** `inputValue` returned A at t=47602 ms. `GET /api/apply/draft` returned B, and the page showed B, at about t=47670 ms. `fill(C)` ran at t=47741 ms. C then replaced B, which is the plan's own rule: "C replaces B only if the page had shown B". The page had shown B. The test fails with `page showed A, stored is now C`.
- **Why not change the app to pass it:** the only way to pass is to refuse C even though the page showed B when C was typed. Every reload-then-edit would then lose the first edit and show the conflict message. APPLY-004 (reload) needs the hydration load, so removing it is not an option either.
- **The rule still holds where it matters:** when the page still shows A as C is typed, the server refuses C (`409 draft_changed`). The page then reloads B, and B stays stored. The test passed with only the version check (hydration load off), and the unit tests in `test/apply-routes-db.test.ts` cover it.
- **Suggested test change:** after `hydrated(parts)` and the B poll, wait until the page has finished its hydration load (for example `page.waitForResponse` on the hydration `GET /api/apply/draft`, set up before `page.reload()`). Then read `shown`.
- **Resolved:** accepted, test changed in the commit "test(e2e): make APPLY-025 deterministic, log SB-31".
