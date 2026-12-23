# Roadmap

- Build a hosted project and task workspace with persistent AI conversations and a verified-operator access gate; visitors remain read-only.
- Keep repository dispatch pending until a dedicated target repository is provided and connected; later work must use isolated branches and pull requests only, never main, and skip Lovable-managed files.
- Connect the task workspace to the separate Omega/Tirion runner through GitHub Actions telemetry without moving runner execution into the web dashboard.
- Finish secure public run-status/history reads, operator task actions, and end-to-end verification with real runner confirmations.
