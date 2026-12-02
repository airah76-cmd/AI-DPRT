# Code reviews

One file per ticket, `NN-review.md`, holding every review round for that ticket, unedited, as the `code-reviewer` agent (Sonnet) returned it.

Under each finding the builder writes what it did: **Fixed** (with the commit), or **Not changed**, with the reason.

A ticket can be merged only when its last round says **CLEAN** and the plan owner has said OK. See the ticket loop in [`CLAUDE.md`](../../CLAUDE.md).
