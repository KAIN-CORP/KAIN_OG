# Tenant for Windows

Launch **Start Tenant.cmd** from the prepared project or use the separate Tenant installer. The tray menu opens Studio and quits the overlay. The apartment occupies the bottom-right of the main display. Click **Talk** or press Ctrl+Shift+Space to type. Escape dismisses the chat. Ctrl+Alt+Space starts voice input when allowed and supported by the system. Ctrl+Shift+X cancels pending browser movement.

## Living in the apartment

Open **Studio → Look**. Choose Sage, Rose or Dusk. To change the furniture layout, drag the chair by the backrest. Its position is saved locally. Try these commands in sequence.

1. “Go home” brings the resident into the apartment.
2. “Move chair right” moves the chair onto the rug. “Sit down” follows its new position.
3. “Work at desk” brings the chair back to the keyboard.
4. “Go to bed” pulls the quilt up. “Wake up” returns to standing.
5. “Come out”, “walk around”, “follow me”, “run”, “dance”, “wave”, “stretch” and “stay still” work on the desktop.

The optional daily routine starts after five minutes without a command. It changes the resident’s activity only. It never controls Windows. Desk work and the apartment computer are visual activities.

## Importing a resident

Use **Studio → Look → Import a self-contained GLB**. Keep the binary glTF under 32 MB with embedded buffers and textures. Orient the person upright (+Y), facing +Z, with feet at the origin. Include in-place animations named Idle, Walk, Sit, Wave, Point and Sleep. The loader normalizes overall height. Models without matching animations remain in their rest or idle pose for those actions. Choose **Built-in resident** for procedural movement. Imports replace the previous file in local IndexedDB.

## Browser controls

Enable **Mouse & click control** and **Window management** in Studio → Permissions. Bring the browser to the front on the main display, open chat with Ctrl+Shift+Space and type “point at the tab close button”. To execute the action, use “close tab”. Other commands include “new tab”, “refresh”, “go back” and “go forward”. English Windows UI Automation controls must be exposed. The app invokes a named control rather than clicking blindly. Commands cancel when the target becomes unavailable or ambiguous. Use an unimportant test tab first.

## Development

Use Node 24, npm ci, then npm start. Run npm test for the desktop, Studio and disposable Windows tab tests. After building, node_modules\\.bin\\electron.cmd . --smoke --tabs-only --edge-test runs an isolated Edge test with two local pages. Test profiles and screenshots stay under dist. npm run dist:win creates the unsigned installer under tenant-release. The Android companion is a separate project.
