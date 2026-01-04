import { runAppleScript } from '@raycast/utils';

/**
 * Open Ghostty terminal in the project directory with Claude running in left pane
 * and a shell in the right pane
 */
export async function openGhosttyWithClaude(projectPath: string): Promise<void> {
  const script = `
    -- Open Ghostty in project directory (macOS requires open command)
    do shell script "open -na Ghostty.app --args --working-directory=" & quoted form of "${projectPath}"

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
  `;

  await runAppleScript(script);
}

/**
 * Open Cursor editor in the project directory
 */
export async function openCursor(projectPath: string): Promise<void> {
  const script = `
    do shell script "/usr/local/bin/cursor " & quoted form of "${projectPath}"
    delay 1.0
    tell application "Cursor"
      activate
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Open URL in Chrome and optionally move to secondary monitor
 */
export async function openChromeWithUrl(url: string): Promise<void> {
  const script = `
    tell application "Google Chrome"
      open location "${url}"
      activate
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Fullscreen Ghostty on main monitor
 */
export async function fullscreenGhostty(): Promise<void> {
  const script = `
    tell application "Ghostty"
      activate
    end tell
    delay 0.3
    tell application "System Events"
      tell process "Ghostty"
        try
          set value of attribute "AXFullScreen" of window 1 to true
        on error
          -- Fallback: use keyboard shortcut
          keystroke "f" using {command down, control down}
        end try
      end tell
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Fullscreen Cursor on main monitor
 */
export async function fullscreenCursor(): Promise<void> {
  const script = `
    tell application "Cursor"
      activate
    end tell
    delay 0.3
    tell application "System Events"
      tell process "Cursor"
        try
          set value of attribute "AXFullScreen" of window 1 to true
        on error
          -- Fallback: use keyboard shortcut
          keystroke "f" using {command down, control down}
        end try
      end tell
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Check if a secondary monitor exists and move Chrome to it before fullscreening
 */
export async function moveChromToSecondaryAndFullscreen(): Promise<void> {
  const script = `
    -- Get the primary display bounds
    tell application "Finder"
      set displayBounds to bounds of window of desktop
      -- displayBounds is {0, 0, totalWidth, height} across all monitors
    end tell

    set primaryWidth to 1920 -- Assume standard width, will be overridden

    -- Try to get actual primary display width from system
    try
      set primaryWidth to (do shell script "system_profiler SPDisplaysDataType | grep Resolution | head -1 | awk '{print $2}'") as integer
    on error
      set primaryWidth to 1920
    end try

    set totalWidth to item 3 of displayBounds

    -- Check if there's a secondary monitor (total width > primary width)
    if totalWidth > primaryWidth then
      tell application "Google Chrome"
        activate
      end tell
      delay 0.3
      tell application "System Events"
        tell process "Google Chrome"
          -- Move window to secondary monitor
          set position of window 1 to {primaryWidth + 100, 100}
          delay 0.3
          try
            set value of attribute "AXFullScreen" of window 1 to true
          on error
            keystroke "f" using {command down, control down}
          end try
        end tell
      end tell
    end if
  `;

  await runAppleScript(script);
}

/**
 * Complete workspace setup: open all apps and arrange windows
 */
export async function setupWorkspace(projectPath: string, githubIssuesUrl: string | null): Promise<void> {
  // Open Ghostty with Claude first
  await openGhosttyWithClaude(projectPath);

  // Open Cursor
  await openCursor(projectPath);

  // Open Chrome with GitHub issues if applicable
  if (githubIssuesUrl) {
    await openChromeWithUrl(githubIssuesUrl);
  }

  // Add a small delay before fullscreening
  await new Promise((resolve) => setTimeout(resolve, 500));

  // Fullscreen apps in order (they'll be in adjacent Spaces)
  await fullscreenGhostty();
  await new Promise((resolve) => setTimeout(resolve, 300));
  await fullscreenCursor();

  // If Chrome was opened, try to move to secondary monitor and fullscreen
  if (githubIssuesUrl) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await moveChromToSecondaryAndFullscreen();
  }
}
