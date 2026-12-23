# Tenant for Windows

Read the [Tenant guide](TENANT.md) for the 3D apartment, GLB import, browser commands and keyboard shortcuts. Launch **Start Tenant.cmd** or use the installer in **tenant-release**. The earlier release folder contains the older build.

## Original ScreenPet project notes


A living AI creature for Windows (Electron + TypeScript + React) with a companion Kotlin Android app.

## Quick start (Windows)
- Double-click **Start Tenant.cmd**, or in PowerShell run:
  ```powershell
  cd ScreenPet
  npm.cmd start
  ```
- Run the build & automated smoke test:
  ```powershell
  npm.cmd test
  ```
- Build the Windows `.exe` installer:
  ```powershell
  npm.cmd run dist:win
  ```

## What's included
- **Overlay pet (`src/renderer/pet.tsx`)**: Transparent always-on-top click-through window, physics drag/toss, outfits, photo-to-pet puppet or 4x2 sprite sheet, visible "I am watching" badge with one-click pause, quick chat & push-to-talk mic, confirmation card for risky actions, typing fix card (`Tab` apply / `Esc` dismiss), on-screen circle/arrow annotations, and **the Door** animation.
- **5-Tab Dashboard / Pet Room (`src/renderer/dashboard.tsx`)**:
  1. **Look** — photo upload, puppet mode, AI sprite sheet generator, size slider, outfits.
  2. **Personality** — name, species, presets, instruction box, test chat, and **Voice panel** (upload voice sample, consent check, ElevenLabs / OpenAI / System / Local XTTS / OpenVoice profiles, speed/pitch/emotion, preview, delete, pet bark/meow reaction clips).
  3. **Brains** — encrypted API keys (OpenAI, Anthropic, Gemini, OpenRouter, Ollama, ElevenLabs) via Windows DPAPI (`safeStorage`), Auto mode routing, automatic fallback, daily cost tracker & spending cap.
  4. **Permissions** — switches for screen, mic, keyboard, terminal, files; correction level (`off`/`gentle`/`strict`); blocklist; live typing checker; and **Phone & Door** QR pairing.
  5. **Memory** — SQLite (`node:sqlite`) memories, saved routines ("start study mode"), and action log with undo.
- **Global stop hotkey**: `Ctrl+Shift+X`
- **Local Windows UIA helper**: `src/main/windows.ps1`
- **Android companion app**: `android/` (Kotlin + Gradle project, QR pairing, AES-256-GCM encrypted WebSocket, official Android permissions, torch/open-app/alarm/notification listener).

## What Android blocks
- Silent SMS sending and silent phone calls are blocked without explicit user confirmation or default dialer/SMS role.
- Background camera/mic capture is blocked on Android 11+.
- Reading notifications requires manually enabling **Notification Access** in Android Settings.
