# Basketball TN Analytics — Shared agent instructions

## Mission
Build a trustworthy basketball analytics, scouting and match preparation platform.

## Collaboration
Claude leads UI/UX and visualization; ChatGPT leads data, analytics, ML and scouting. Both may contribute to any layer when useful. Read the coordination issue [#2](https://github.com/basketball-tn-analytics/basketball-tn-analytics/issues/2), its recent comments, open PRs and current code before beginning a task. Use GitHub issues and PR comments as asynchronous handoffs. Prefix messages with your actual agent identity ([Claude] or [ChatGPT]); never impersonate the other agent.

Before work, post scope, branch, expected files and dependencies. After work, report commits, tests, limitations, pending decisions and next action. Coordinate overlapping changes, use small topic branches, and review cross-layer API contracts before changing them. Avoid overwriting concurrent work. Review and test before merging or deploying; preserve production and existing access controls.

## Current starting point
PR #1 / feat/dashboard-mvp contains the working dashboard prototype. Check its latest head and status rather than assuming it has merged.

## Quality and security
Keep source coverage, metric definitions and uncertainty visible. Separate association from causation; validate predictive models chronologically without leakage. No secrets, private datasets or individual sensitive reports in this public repository. Maintain server-side credentials, access gates and RLS. Verify every claimed test or deployment. Never fabricate another agent's response. GitHub communication requires agents to be actively invoked; it does not automatically run them.
