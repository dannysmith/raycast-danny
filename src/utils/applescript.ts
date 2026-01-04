import { spawn } from 'child_process';

function escapeForAppleScript(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function runAppleScript(script: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('osascript', ['-']);
    proc.stdin.write(script);
    proc.stdin.end();

    let stderr = '';
    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`AppleScript failed: ${stderr}`));
      }
    });
  });
}

/**
 * Setup workspace by automating Ghostty with AppleScript keystrokes.
 * Mimics manual workflow: Cmd+N for new window, cd + claude, Cmd+D to split, cursor + open github
 */
export async function setupWorkspace(projectPath: string, githubIssuesUrl: string | null): Promise<void> {
  const safePath = escapeForAppleScript(projectPath);
  const safeGithubUrl = githubIssuesUrl ? escapeForAppleScript(githubIssuesUrl) : '';

  // Build the second pane command: cursor and optionally open GitHub
  // Quotes need to be escaped for AppleScript strings
  const secondPaneCmd = githubIssuesUrl ? `cursor . && open ${safeGithubUrl}` : 'cursor .';

  const script = `tell application "System Events"
	set ghosttyRunning to (name of processes) contains "Ghostty"
end tell

if not ghosttyRunning then
	do shell script "open -na Ghostty.app --args --fullscreen"
	delay 1.5
end if

tell application "Ghostty" to activate
delay 0.3

tell application "System Events"
	keystroke "n" using command down
	delay 0.9
	keystroke "cd ${safePath} && claude\\n"
	delay 0.5
	keystroke "d" using command down
	delay 0.5
	keystroke "${secondPaneCmd}\\n"
end tell`;

  console.log('Script being sent:\n', script);
  await runAppleScript(script);
}
