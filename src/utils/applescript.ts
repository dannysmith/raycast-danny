import { runAppleScript } from '@raycast/utils';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

function escapeForShell(str: string): string {
  return str.replace(/'/g, "'\\''");
}

function escapeAppleScript(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Fullscreen Cursor window for the given project.
 */
async function fullscreenCursor(projectPath: string): Promise<void> {
  const dirName = escapeAppleScript(projectPath.split('/').pop() || projectPath);

  const script = `
    tell application "Cursor"
      activate
    end tell
    delay 0.2

    tell application "System Events"
      tell process "Cursor"
        set targetWindow to missing value
        repeat with w in windows
          if name of w contains "${dirName}" then
            set targetWindow to w
            exit repeat
          end if
        end repeat

        if targetWindow is missing value and (count of windows) > 0 then
          set targetWindow to window 1
        end if

        if targetWindow is not missing value then
          try
            set value of attribute "AXFullScreen" of targetWindow to true
          end try
        end if
      end tell
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Complete workspace setup: Ghostty (fullscreen), Cursor (fullscreen), browser with GitHub issues.
 */
export async function setupWorkspace(projectPath: string, githubIssuesUrl: string | null): Promise<void> {
  const safePath = escapeForShell(projectPath);

  // Launch all three in parallel
  const promises: Promise<unknown>[] = [
    execAsync(`open -na Ghostty.app --args --fullscreen --working-directory='${safePath}'`),
    execAsync(`cursor -n '${safePath}'`),
  ];

  if (githubIssuesUrl) {
    promises.push(execAsync(`open '${escapeForShell(githubIssuesUrl)}'`));
  }

  await Promise.all(promises);

  // Fullscreen Cursor after it's had time to open
  await new Promise((resolve) => setTimeout(resolve, 500));
  await fullscreenCursor(projectPath);
}
