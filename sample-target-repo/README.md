# Night Shift sample target repository

A small, intentionally imperfect TypeScript app to use as the **target
repository** the Tech Debt Night Crew agents operate on (see the main
project's SRS, section 2.5, and Phase 6 of the Phase Plan). It is a real,
runnable app with real passing tests - not an empty shell - so SonarQube
has something genuine to analyze and the agents have something genuine to
fix.

## Seeded findings

| File | Issue | Kind | Why it's a safe first fix |
|---|---|---|---|
| src/mathUtils.ts | `isEven` returns a boolean literal from if/else | code smell | pure function, fully covered by tests, no I/O |
| src/mathUtils.ts | `classifyScore` nests if/else four deep | code smell (cognitive complexity) | same function, same test coverage |
| src/stringUtils.ts | `"application/json"` literal repeated three times | code smell (duplicated literal) | pure functions, no I/O |
| src/reportUtils.ts | unused import of `randomUUID` | code smell | the TypeScript compiler would flag this too |
| src/reportUtils.ts | a Promise created without await or error handling | bug | still low blast radius - no auth, payment, billing or infra path |

None of these touch authentication, payment, billing or infrastructure
code, matching the Planner's risk filter in the main project
(`src/agents/planner.ts`) - they are exactly the kind of issue the rules
want a first safe pass to fix. The exact rule IDs SonarQube assigns these
(e.g. `typescript:Sxxxx`) depend on your SonarQube instance's current
TypeScript rule set - the point of each seeded issue is the *pattern*,
which any reasonably current analyzer should flag under some rule.

## Using this as your hackathon target repo

1. Copy this folder's contents into the public GitHub repo you create in
   Phase 3 of the Phase Plan (or push it as-is and rename the remote).
2. `npm install`, then `npm test` to confirm the seeded code is genuinely
   covered and green before SonarQube ever sees it.
3. Import it into SonarQube Cloud (Phase 4) - `sonar-project.properties`
   has placeholder `projectKey`/`organization` values; replace both with
   your real ones.
4. Point the main `tech-debt-night-crew` project's `SONARQUBE_PROJECT_KEY`
   at this repo's project key, and run `npm run dry-run` there (Phase 15)
   once SonarQube's first analysis has completed.

## Adding more findings later

Keep anything you add in the same spirit: pure, well-tested, no
auth/payment/infra paths, and a fix that could not plausibly break
behavior. That is what makes a judge - and you, reviewing the PR at 3am -
trust the result.
