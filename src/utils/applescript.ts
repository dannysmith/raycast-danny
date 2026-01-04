import { runAppleScript } from '@raycast/utils';

/**
 * Open Ghostty terminal in the project directory with Claude running in left pane,
 * a shell in the right pane, then fullscreen it.
 */
export async function openGhosttyWithClaudeAndFullscreen(projectPath: string): Promise<void> {
  // Extract the directory name for window title matching
  const dirName = projectPath.split('/').pop() || projectPath;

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
        -- Find the window whose title contains our project directory
        set targetWindow to missing value
        repeat with w in windows
          if name of w contains "${dirName}" then
            set targetWindow to w
            exit repeat
          end if
        end repeat

        -- If we found the right window, focus it
        if targetWindow is not missing value then
          perform action "AXRaise" of targetWindow
          set frontmost to true
          delay 0.2
        end if

        -- Type claude command (runs in left/only pane)
        keystroke "claude"
        delay 0.1
        keystroke return

        -- Wait for claude to start
        delay 1.0

        -- Create split (Cmd+D) - new pane on right gets focus
        keystroke "d" using {command down}

        delay 0.5

        -- Now fullscreen this window
        click menu item "Toggle Full Screen" of menu "Window" of menu bar 1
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
 * Open URL in a new Chrome window
 */
export async function openChromeWithUrl(url: string): Promise<void> {
  const script = `
    tell application "Google Chrome"
      make new window
      set URL of active tab of front window to "${url}"
      activate
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Fullscreen Ghostty on main monitor
 */
export async function fullscreenGhostty(projectPath: string): Promise<void> {
  const dirName = projectPath.split('/').pop() || projectPath;

  const script = `
    -- First, make absolutely sure Ghostty is frontmost
    tell application "Ghostty"
      activate
    end tell
    delay 0.5

    tell application "System Events"
      tell process "Ghostty"
        -- Find the window whose title contains our project directory
        set targetWindow to missing value
        repeat with w in windows
          if name of w contains "${dirName}" then
            set targetWindow to w
            exit repeat
          end if
        end repeat

        -- Fallback to window 1 if we couldn't find by title
        if targetWindow is missing value and (count of windows) > 0 then
          set targetWindow to window 1
        end if

        if targetWindow is not missing value then
          perform action "AXRaise" of targetWindow
          set frontmost to true
        end if
      end tell
    end tell

    -- Re-activate and wait before menu click
    tell application "Ghostty"
      activate
    end tell
    delay 0.5

    tell application "System Events"
      tell process "Ghostty"
        set frontmost to true
        delay 0.2
        click menu item "Toggle Full Screen" of menu "Window" of menu bar 1
      end tell
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Fullscreen Cursor on main monitor
 */
export async function fullscreenCursor(projectPath: string): Promise<void> {
  const dirName = projectPath.split('/').pop() || projectPath;

  const script = `
    tell application "Cursor"
      activate
    end tell
    delay 0.3
    tell application "System Events"
      tell process "Cursor"
        -- Find the window whose title contains our project directory
        set targetWindow to missing value
        repeat with w in windows
          if name of w contains "${dirName}" then
            set targetWindow to w
            exit repeat
          end if
        end repeat

        -- Fallback to window 1 if we couldn't find by title
        if targetWindow is missing value and (count of windows) > 0 then
          set targetWindow to window 1
        end if

        if targetWindow is not missing value then
          perform action "AXRaise" of targetWindow
          set frontmost to true
          delay 0.2
          try
            set value of attribute "AXFullScreen" of targetWindow to true
          on error
            -- Fallback: use menu bar
            try
              click menu item "Enter Full Screen" of menu "View" of menu bar 1
            end try
          end try
        end if
      end tell
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Check if a secondary monitor exists and move Chrome to it before fullscreening
 */
export async function moveChromeToSecondaryAndFullscreen(githubIssuesUrl: string): Promise<void> {
  // Extract repo name from URL for window matching (e.g., "owner/repo" from "https://github.com/owner/repo/issues")
  const repoMatch = githubIssuesUrl.match(/github\.com\/([^/]+\/[^/]+)/);
  const repoName = repoMatch ? repoMatch[1] : 'github.com';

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
          -- Find the window whose title contains our repo name
          set targetWindow to missing value
          repeat with w in windows
            if name of w contains "${repoName}" then
              set targetWindow to w
              exit repeat
            end if
          end repeat

          -- Fallback to window 1 if we couldn't find by title
          if targetWindow is missing value and (count of windows) > 0 then
            set targetWindow to window 1
          end if

          if targetWindow is not missing value then
            perform action "AXRaise" of targetWindow
            set frontmost to true
            delay 0.2
            -- Move window to secondary monitor
            set position of targetWindow to {primaryWidth + 100, 100}
            delay 0.3
            try
              set value of attribute "AXFullScreen" of targetWindow to true
            on error
              -- Fallback: use menu bar
              try
                click menu item "Enter Full Screen" of menu "View" of menu bar 1
              end try
            end try
          end if
        end tell
      end tell
    end if
  `;

  await runAppleScript(script);
}

/**
 * Complete workspace setup: open all apps and arrange windows
 * Each app is fully set up before moving to the next
 */
export async function setupWorkspace(projectPath: string, githubIssuesUrl: string | null): Promise<void> {
  // 1. Ghostty: open, set up claude + split, then fullscreen (all in one)
  await openGhosttyWithClaudeAndFullscreen(projectPath);

  // 2. Cursor: open then fullscreen
  await new Promise((resolve) => setTimeout(resolve, 500));
  await openCursor(projectPath);
  await new Promise((resolve) => setTimeout(resolve, 500));
  await fullscreenCursor(projectPath);

  // 3. Chrome: open then move to secondary monitor (if applicable)
  if (githubIssuesUrl) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await openChromeWithUrl(githubIssuesUrl);
    await new Promise((resolve) => setTimeout(resolve, 500));
    await moveChromeToSecondaryAndFullscreen(githubIssuesUrl);
  }
}
