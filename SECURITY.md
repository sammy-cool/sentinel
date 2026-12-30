# Security policy

Sentinel is a pre-release, single-operator workspace. Use non-sensitive data for evaluation. The operator password grants access to the workspace and project ingestion keys. Team role labels do not provide separate user accounts.

## Deployment

- Use a unique operator password and password-protected database credentials. Serve remote traffic over HTTPS.
- Keep project keys outside source control. A browser integration exposes its project ingestion key to visitors. Use server-side collection for private keys.
- Review which fields your collectors send. Sentinel masks common sensitive patterns, but redaction cannot guarantee that every secret or personal identifier is removed.
- Configure allowed browser origins and keep demo seeding and private network probes disabled in production. Rate limits are in memory and apply separately to each running instance.

## Report a security issue

Use the repository’s [Security tab](https://github.com/sammy-cool/sentinel/security) to submit a private vulnerability report if private reporting is enabled. Otherwise, contact the repository maintainer privately. Include the affected version, component, expected behavior and observed impact. Remove secrets, personal data and internal URLs from attachments.
