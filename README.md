# M.L2TP

A sleek, compact **L2TP/IPsec VPN Manager** for Windows built with **Bun**, **Electron**, **SQLite**, **Drizzle ORM**, **Tailwind CSS v4**, **Lucide Icons**, and **Clean Architecture**.

## Features

- **Modern Dark UI**: Compact frameless window (`420x730`) with dotted world map hero, animated squircle power button (sonar rings & dial spinner), live glow states, and circular flag carousel.
- **L2TP/IPsec Profile Management (SQLite + Drizzle ORM)**: Add, edit, delete, search, and favorite profiles. All data stays strictly local in `%APPDATA%\M.L2TP\data\m-l2tp.db`.
- **Native Windows L2TP Integration**: Provisions and connects via PowerShell (`Add-VpnConnection` / `Set-VpnConnection`) and `rasdial.exe` with human-readable error diagnostics (691, 789, 809, 868, etc.).
- **Live Telemetry & Console**: Real-time Download/Upload speed, Ping, Jitter, Packet Loss, public exit IP/country/ISP, and SQLite-backed activity logs.
- **System Tray Ready**: Minimizing or closing hides M.L2TP to the Windows system tray next to the clock, ready to reconnect anytime. Right-click system menu & maximize are disabled for a clean app experience.
- **About & Info Page**: Built-in Info view with developer profile and GitHub links.

## Clean Architecture Structure

```text
src/
├── domain/          # Entities, validation rules, repository & service ports
├── application/     # Use cases & VpnSessionCoordinator
├── infrastructure/  # Drizzle SQLite repos, WindowsL2tpDialer, WindowsNetworkMonitor
├── main/            # Electron main process, DI container, IPC handlers, Tray
├── preload/         # Typed contextBridge API
└── renderer/        # Tailwind CSS v4 + Lucide UI (Home, Servers, Console, Info)
```

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `↑` / `↓` / `←` / `→` or `j` / `k` | Navigate servers |
| `Enter` | Connect / Disconnect selected server |
| `n` | Add new L2TP profile |
| `e` | Edit selected profile |
| `d` | Delete selected profile |
| `p` | Ping selected server |
| `/` | Open Server List & focus search |
| `t` | Toggle Always-on-Top |
| `Esc` | Close modal / return to Home |

## Commands

```bash
# Install dependencies
bun install

# Build & launch M.L2TP
bun run dev

# Build only
bun run build

# Run unit & integration tests
bun test

# Type check
bun run typecheck
```

## Author

- **Mohsen Heydari** — [@thisismohhey-dev](https://github.com/thisismohhey-dev)
