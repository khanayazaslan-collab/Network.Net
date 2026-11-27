# NETWORK
- Managed Expo Mobile repository, canonical Manus main; do not recreate scaffold or switch canonical to GitHub.
- plan.md/TODO.md hold accepted decisions; preserve pending SMTP, anonymous-age, native APK gaps.
- Username Docka owner is unique privileged bootstrap, never rotate password on startup or turn first visitor into admin.
- Web/PWA shares account/backend with native; PWA not APK. Preserve app IDs/scheme.
- Product app source map: `mem:frontend/core`; REST auth/data/media: `mem:backend/core`.
- Toolchain pins: `mem:tech_stack`; style/API conventions: `mem:conventions`; running services: `mem:suggested_commands`; delivery checks: `mem:task_completion`.
- DB dev/production shared: no fixture seeds/destructive migrations in managed database. Secrets must not enter source/logs/memories.