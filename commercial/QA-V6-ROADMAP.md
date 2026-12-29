# QA.AI V6 — local hybrid retrieval and ranking evaluation

The repository knowledge panel now uses BM25 term ranking plus cosine similarity
on local sparse term/character features, bounded domain synonym expansion and
reciprocal-rank fusion. It retains precise source lines and deterministic content
references, project authorization, explicit model-transmission consent, and
conservative regression selection. No source content is sent for retrieval.
Project switches reset source and consent state to avoid displaying stale excerpts.

Review query/path pairs against the exact snapshot revision and compare lexical
baseline with hybrid path recall@k and mean reciprocal rank. Evaluation rejects
unknown paths, stale snapshot revisions and duplicates. Results are exploratory;
they are not semantic answer correctness, a production-quality benchmark or a
guarantee that retrieval will improve for every query. The local sparse vectors
are not neural embeddings.

The bounded snapshot (100 files, 240 KB) remains in the existing SQLite store.
No new service, provider, credential or migration is required. Larger deployments
need an authorized repository connector, incremental indexing, versioned neural
embeddings and an evaluated vector database with tenant isolation, access control
and data-retention policy. Do not grant repository or provider scopes until the
specific connector, authorized project and data policy are reviewed.
