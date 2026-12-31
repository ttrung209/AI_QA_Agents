# Saved AI keys and recoverable drafts

Set `QA_AI_VAULT_KEY` to a persistent 32-byte random value encoded as 64 hex characters in the protected runtime environment file. Web and worker must use the same value. Never log or commit this value. Back it up separately with the deployment secrets. Database backups include ciphertext but cannot decrypt saved keys without this value. To change the encryption key, migrate ciphertext first or remove saved credentials and re-enter them.

Migration 008 adds account/provider-scoped encrypted credentials and account/project-scoped draft jobs. Saving an API key is an explicit UI action. Responses expose provider metadata only. Temporary generation keys are encrypted until completion or failure and cleared afterwards. Neither saved nor temporary keys are stored in browser storage.

The worker claims queued jobs transactionally. An active job is returned on duplicate submissions for the same user/project. Requests continue independently of browser navigation. Completed results and gaps can be reopened from Requirements. Failed or interrupted provider calls are never automatically retried. Jobs older than five minutes in the generating/validating state are marked failed. A new generation is an explicit action and may incur provider charges.

Unsaved requirement text and review edits are retained per user/project in sessionStorage for the current browser tab. Closing the browser tab can remove these unsaved edits. Save the requirement/suite to preserve them permanently. API keys are excluded from those browser records.

For deployment, build and verify the new image against an isolated copy of the version 7 database. Quiesce web and worker before the final backup. Deploy both services with migration 008 and the vault environment. Do not start old version 7 code against an upgraded version 8 database. Use the verified pre-upgrade database backup with the prior image if rollback is required before reopening traffic.
