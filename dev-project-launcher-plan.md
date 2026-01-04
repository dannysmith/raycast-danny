# Dev Project Launcher - Implementation Plan

## Overview

A Raycast extension that opens development projects with a complete workspace setup:

- Ghostty terminal with a split pane (claude in left, shell in right)
- Cursor editor
- GitHub issues in browser (if applicable)
- All windows fullscreened and arranged across monitors

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Raycast Extension (TypeScript)                                 │
│                                                                 │
│  1. Project Discovery                                           │
│     ├─ Scan dev directory for git repositories                 │
│     ├─ Read Cursor storage.json for recency data               │
│     ├─ Check .git/logs/HEAD mtime for git activity             │
│     └─ Sort by combined recency score                          │
│                                                                 │
│  2. UI                                                          │
│     ├─ Raycast List component (built-in fuzzy search)          │
│     └─ Show project name, path, last accessed date             │
│                                                                 │
│  3. On Selection → AppleScript Automation                       │
│     ├─ Open Ghostty in project directory                       │
│     ├─ Type "claude" + Enter (runs in left pane)               │
│     ├─ Send Cmd+D to create split (cursor moves to right)      │
│     ├─ Open Cursor in project directory                        │
│     ├─ Check for GitHub remote, open issues URL if exists      │
│     ├─ Fullscreen Ghostty on main monitor                      │
│     ├─ Fullscreen Cursor on main monitor                       │
│     └─ Fullscreen Chrome on secondary monitor (if exists)      │
└─────────────────────────────────────────────────────────────────┘
```

## Dependencies

- **Raycast** (user already has)
- **No external tools required** (no Hammerspoon, yabai, or tmux)
- Uses AppleScript via `@raycast/utils` package

### Package Versions (verified January 2026)

- `@raycast/api`: 1.104.1
- `@raycast/utils`: 2.2.2

## Extension Preferences

The extension will have one configurable preference:

```json
{
  "preferences": [
    {
      "name": "devDirectory",
      "title": "Dev Directory",
      "description": "The directory containing your development projects",
      "type": "directory",
      "required": true,
      "default": "~/dev"
    }
  ]
}
```

Access in code:

```typescript
import { getPreferenceValues } from '@raycast/api'

interface Preferences {
  devDirectory: string
}

const { devDirectory } = getPreferenceValues<Preferences>()
```

## Implementation Details

### 1. Project Discovery

**Sources for recency:**

- `~/Library/Application Support/Cursor/User/globalStorage/storage.json` - Cursor's recent workspaces
- `.git/logs/HEAD` modification time - recent git activity

**Scanning:**

```typescript
// Scan dev directory for directories containing .git
const entries = fs.readdirSync(devDirectory, { withFileTypes: true })
const projects = entries
  .filter(
    (e) => e.isDirectory() && fs.existsSync(path.join(devDirectory, e.name, '.git'))
  )
  .map((e) => ({ name: e.name, path: path.join(devDirectory, e.name) }))
```

### 2. Ghostty Setup Sequence

The order matters here to get `claude` in the left pane:

1. Open Ghostty with `--working-directory`
2. Wait for window to be ready
3. Type `claude` + Enter (runs in the single pane)
4. Wait for claude to start loading
5. Send `Cmd+D` to create split (new pane on right gets focus)
6. Right pane is now active with shell, left pane has claude running

**Important:** On macOS, Ghostty must be launched via `open` command, not the binary directly.

```applescript
-- Open Ghostty in project directory (macOS requires open command)
do shell script "open -na Ghostty.app --args --working-directory=" & quoted form of projectPath

-- Wait for window to be ready
delay 1.0

tell application "Ghostty"
    activate
end tell

delay 0.3

tell application "System Events"
    tell process "Ghostty"
        -- Type claude command (runs in left/only pane)
        keystroke "claude"
        delay 0.1
        keystroke return

        -- Wait for claude to start
        delay 1.0

        -- Create split (Cmd+D) - new pane on right gets focus
        keystroke "d" using {command down}
    end tell
end tell
```

### 3. Opening Cursor

Cursor has a CLI at `/usr/local/bin/cursor`:

```applescript
do shell script "/usr/local/bin/cursor " & quoted form of projectPath
delay 1.0
tell application "Cursor"
    activate
end tell
```

### 4. GitHub Issues Detection

```typescript
// Read .git/config to find remote URL
const gitConfig = fs.readFileSync(
  path.join(projectPath, '.git', 'config'),
  'utf-8'
)
const remoteMatch = gitConfig.match(/url = .*github\.com[:/](.+?)(?:\.git)?$/m)
if (remoteMatch) {
  const repoPath = remoteMatch[1]
  const issuesUrl = `https://github.com/${repoPath}/issues`
  // Open in default browser
  await open(issuesUrl)
}
```

### 5. Window Management (AppleScript)

**Fullscreen via AXFullScreen attribute:**

```applescript
tell application "System Events"
    tell process "Ghostty"
        set value of attribute "AXFullScreen" of window 1 to true
    end tell
end tell
```

**Fallback if AXFullScreen fails:**

```applescript
-- Use keyboard shortcut as fallback
tell application "System Events"
    keystroke "f" using {command down, control down}
end tell
```

**Move to secondary monitor (if exists) before fullscreen:**

```applescript
-- If secondary monitor exists (x > primary width), move Chrome there
tell application "System Events"
    tell process "Google Chrome"
        set position of window 1 to {secondaryMonitorX, 0}
    end tell
end tell
```

**Detecting secondary monitor:**

```applescript
tell application "Finder"
    set displayBounds to bounds of window of desktop
    -- Returns {0, 0, totalWidth, height} across all monitors
end tell
```

### 6. Window Targeting

To ensure we target the correct windows (not pre-existing ones):

1. Open Ghostty → immediately activate and get reference to its frontmost window
2. Open Cursor → immediately activate and get reference to its frontmost window
3. Open Chrome with URL → target by most recent window

The `window 1` in AppleScript refers to the frontmost window of that app, so we process each app immediately after opening.

## File Structure

```
dev-project-launcher/
├── src/
│   ├── open-project.tsx      # Main command - project list UI
│   ├── utils/
│   │   ├── projects.ts       # Project discovery & recency scoring
│   │   ├── applescript.ts    # AppleScript automation functions
│   │   └── github.ts         # GitHub remote detection
├── assets/
│   └── icon.png              # Extension icon
├── package.json
├── tsconfig.json
└── README.md
```

## Limitations & Notes

1. **Split ratio is 50/50** - Ghostty doesn't support specifying split ratios programmatically
2. **AppleScript keystroke timing** - Delays needed between actions for reliability (GPU-accelerated apps like Ghostty may need longer delays)
3. **Secondary monitor detection** - Relies on coordinate-based positioning
4. **Fullscreen creates own Space** - Each fullscreened app gets its own macOS Space automatically
5. **Process names are case-sensitive** - Use "Ghostty" (capital G) and "Cursor" (capital C)

## Permissions Required

- **Accessibility** - For AppleScript System Events (window manipulation, keystrokes)
- Raycast will prompt for these on first use
- Grant access in: System Settings > Privacy & Security > Accessibility

---

## Installation Instructions

### For Development

1. **Clone or create the extension:**

   ```bash
   # If starting fresh:
   npx create-raycast-extension@latest

   # Or clone the repo:
   git clone <repo-url> dev-project-launcher
   cd dev-project-launcher
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Start development mode:**

   ```bash
   npm run dev
   ```

   This will:

   - Build the extension
   - Register it with Raycast
   - Hot-reload on file changes
   - Make the command available in Raycast immediately

4. **Configure the extension:**
   - Open Raycast
   - Search for "Open Dev Project" (or whatever we name the command)
   - Press `Cmd+,` to open preferences
   - Set your dev directory path

### For Regular Use (After Development)

1. **Build the extension:**

   ```bash
   npm run build
   ```

2. **Import into Raycast:**
   - Open Raycast
   - Search for "Import Extension"
   - Select the extension folder

### Installing from Git Repository

If sharing with others or reinstalling:

```bash
git clone <repo-url> dev-project-launcher
cd dev-project-launcher
npm install
npm run dev
```

The extension will be available in Raycast immediately after `npm run dev`.

### First Run

On first run, macOS will prompt for Accessibility permissions. Grant access to allow the extension to:

- Send keystrokes to Ghostty
- Manipulate window positions and fullscreen state

---

## Context for Implementation

Key insights from research that a new session should know:

### AppleScript Approach

- Use `runAppleScript()` from `@raycast/utils` - this is the standard way to run AppleScript in Raycast extensions
- Ghostty is GPU-accelerated which can cause timing issues with keystrokes - use generous delays (0.3-1.0s)
- Always call `activate` on an app before sending it keystrokes
- `window 1` in AppleScript means "frontmost window of this app" - process each app immediately after opening to target the right window

### Ghostty Specifics

- On macOS, Ghostty cannot be launched directly via its binary - must use `open -na Ghostty.app --args`
- The `--working-directory` flag works as a CLI arg passed via `--args`
- Default split keybind is `Cmd+D` (creates split to the right)
- After split, focus moves to the NEW (right) pane - so type `claude` BEFORE splitting to run it in the left pane

### Cursor Specifics

- CLI is at `/usr/local/bin/cursor` (verified on this system)
- Can also use `open -a Cursor /path` but CLI is more reliable

### Chrome/Browser Behavior

- Only attempt to move Chrome to secondary monitor if one exists
- If no secondary monitor, leave Chrome window wherever it opened (don't fullscreen it)
- Use position coordinates to detect/target secondary monitor

### Fullscreen Behavior

- When you fullscreen an app on macOS, it automatically creates its own Space
- Spaces are ordered by the order you fullscreen apps
- So fullscreen Ghostty first, then Cursor - they'll be adjacent Spaces
- The AXFullScreen accessibility attribute is the most reliable way to trigger fullscreen

### Recency Scoring

- Primary source: Cursor's `storage.json` at `~/Library/Application Support/Cursor/User/globalStorage/storage.json`
- Secondary source: `.git/logs/HEAD` modification time in each project
- Combine both for best results - Cursor knows what you've opened, git knows what you've worked on

---

## package.json Template

```json
{
  "$schema": "https://www.raycast.com/schemas/extension.json",
  "name": "dev-project-launcher",
  "title": "Dev Project Launcher",
  "description": "Open development projects with Ghostty, Cursor, and GitHub issues",
  "icon": "icon.png",
  "author": "dannysmith",
  "categories": ["Developer Tools"],
  "license": "MIT",
  "commands": [
    {
      "name": "open-project",
      "title": "Open Dev Project",
      "subtitle": "Dev Project Launcher",
      "description": "Select and open a development project with full workspace setup",
      "mode": "view"
    }
  ],
  "preferences": [
    {
      "name": "devDirectory",
      "title": "Dev Directory",
      "description": "The directory containing your development projects (e.g., ~/dev)",
      "type": "directory",
      "required": true,
      "default": "~/dev"
    }
  ],
  "dependencies": {
    "@raycast/api": "^1.104.1",
    "@raycast/utils": "^2.2.2"
  },
  "devDependencies": {
    "@raycast/eslint-config": "^1.0.11",
    "@types/node": "22.x",
    "@types/react": "18.x",
    "eslint": "^8.57.0",
    "prettier": "^3.4.2",
    "typescript": "^5.7.2"
  },
  "scripts": {
    "build": "ray build --skip-types -e dist -o dist",
    "dev": "ray develop",
    "fix-lint": "ray lint --fix",
    "lint": "ray lint",
    "prepublishOnly": "echo \"\\n\\nIt seems like you are trying to publish the Raycast extension to npm.\\n\\nIf you did intend to publish it to npm, remove the \\`prepublishOnly\\` script and rerun \\`npm publish\\` again.\\nIf you wanted to publish it to the Raycast Store instead, use \\`npm run publish\\` instead.\\n\\n\" && exit 1",
    "publish": "npx @raycast/api@latest publish"
  }
}
```
