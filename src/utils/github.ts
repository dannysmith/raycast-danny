import fs from 'fs';
import path from 'path';

/**
 * Extract GitHub issues URL from a project's git config
 * Returns null if the project doesn't have a GitHub remote
 */
export function getGitHubIssuesUrl(projectPath: string): string | null {
  try {
    const gitConfigPath = path.join(projectPath, '.git', 'config');

    if (!fs.existsSync(gitConfigPath)) {
      return null;
    }

    const gitConfig = fs.readFileSync(gitConfigPath, 'utf-8');

    // Match GitHub remote URLs in various formats:
    // - git@github.com:owner/repo.git
    // - https://github.com/owner/repo.git
    // - https://github.com/owner/repo
    const sshMatch = gitConfig.match(/url = git@github\.com:(.+?)(?:\.git)?$/m);
    const httpsMatch = gitConfig.match(/url = https:\/\/github\.com\/(.+?)(?:\.git)?$/m);

    const match = sshMatch || httpsMatch;

    if (match) {
      // Clean up the repo path (remove trailing .git if present)
      const repoPath = match[1].replace(/\.git$/, '');
      return `https://github.com/${repoPath}/issues`;
    }

    return null;
  } catch {
    return null;
  }
}
