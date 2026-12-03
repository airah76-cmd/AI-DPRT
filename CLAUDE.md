# AI-DPRT — house rules for Claude Code

Read first: [`BRIEF.md`](BRIEF.md) (what to build; it wins any disagreement), [`ARCHITECTURE.md`](ARCHITECTURE.md) (how it fits), [`tickets/README.md`](tickets/README.md) (what to build next).
The rules in BRIEF.md §9 always apply: small steps, no secrets in git, explain new libraries, never delete files or data without asking, keep the officer in control, explain how to test in plain language.

## The ticket loop — every ticket, no exceptions

Roles: **builder** = the main Claude Code session (Opus). **Reviewer** = the `code-reviewer` agent in [`.claude/agents/code-reviewer.md`](.claude/agents/code-reviewer.md), which runs on **Sonnet**. The builder never reviews its own work. If the main session is itself running on Sonnet, stop and tell the plan owner before building: the reviewer must be a different model.

1. **Branch.** One branch per ticket: `ticket/NN-short-name`, cut from an up-to-date `main`. Never build on `main`.
2. **Discuss approach.** Before writing code, say how you plan to build the ticket and wait for the plan owner's OK if there is any choice to make.
3. **Build.** Only what the ticket's Scope says. Commit in small steps.
4. **Self-check.** `npm run typecheck`, `npm test`, `npm run build` must pass. Walk through the ticket's **How to test** where you can.
5. **Review.** Start the `code-reviewer` agent with only the ticket number and the branch name, e.g. *"Review ticket 05 on branch ticket/05-verify-audit, round 1."* Do **not** send your own summary or explanation: the reviewer reads the raw diff and the ticket itself.
6. **Record.** Save the reviewer's report, unedited, in `tickets/reviews/NN-review.md` under a `## Round N` heading, and commit it on the ticket branch.
7. **Fix.** For every blocking and should-fix finding: fix it, or write under the finding in the review file why it is not a problem. Minor findings: fix or note.
8. **Review again.** Repeat steps 5–7 (round 2, 3 …) until the reviewer returns **CLEAN**. After 3 rounds that are not clean, stop and ask the plan owner.
9. **Report to the plan owner.** In plain language: what was built, how to test it (from the ticket), the review rounds and what was fixed. Then push the branch.
10. **Merge only on the plan owner's OK.** Then fast-forward `main` to the branch and push. Every push to `main` deploys.

## Other rules
- Database changes: `drizzle-kit generate`, commit the SQL, apply to the Neon `dev` branch first. Never `drizzle-kit push`.
- Run the AI review (Claude) only on public or dummy plan text.
- Commit messages end with the attribution lines the session asks for.
