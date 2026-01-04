import fs from 'fs';
import path from 'path';
import os from 'os';

export interface Project {
  name: string;
  path: string;
  lastAccessed: Date;
}

interface CursorStorageJson {
  windowsState?: {
    lastActiveWindow?: {
      folder?: string;
    };
    openedWindows?: Array<{
      folderUri?: string;
    }>;
  };
}

/**
 * Get recency data from Cursor's storage.json
 */
function getCursorRecencyMap(): Map<string, Date> {
  const recencyMap = new Map<string, Date>();

  try {
    const cursorStoragePath = path.join(
      os.homedir(),
      'Library/Application Support/Cursor/User/globalStorage/storage.json',
    );

    if (!fs.existsSync(cursorStoragePath)) {
      return recencyMap;
    }

    const storageData = JSON.parse(fs.readFileSync(cursorStoragePath, 'utf-8')) as CursorStorageJson;

    // Extract folder paths from Cursor's recent workspaces
    const windows = storageData.windowsState?.openedWindows || [];
    const now = new Date();

    // Most recent windows are at the end, so we assign decreasing recency
    windows.forEach((window, index) => {
      if (window.folderUri) {
        // folderUri is like "file:///Users/danny/dev/project"
        const folderPath = window.folderUri.replace('file://', '');
        // More recent = higher index = more recent date
        const daysAgo = windows.length - index;
        const recency = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
        recencyMap.set(folderPath, recency);
      }
    });

    // Also check last active window
    if (storageData.windowsState?.lastActiveWindow?.folder) {
      const lastActive = storageData.windowsState.lastActiveWindow.folder.replace('file://', '');
      recencyMap.set(lastActive, now);
    }
  } catch {
    // Silently fail if we can't read Cursor storage
  }

  return recencyMap;
}

/**
 * Get the modification time of .git/logs/HEAD as a proxy for recent git activity
 */
function getGitActivityDate(projectPath: string): Date | null {
  try {
    const gitLogsHead = path.join(projectPath, '.git', 'logs', 'HEAD');
    if (fs.existsSync(gitLogsHead)) {
      const stats = fs.statSync(gitLogsHead);
      return stats.mtime;
    }
  } catch {
    // Silently fail
  }
  return null;
}

/**
 * Discover all git projects in the dev directory and sort by recency
 */
export function discoverProjects(devDirectory: string): Project[] {
  const cursorRecency = getCursorRecencyMap();

  try {
    const entries = fs.readdirSync(devDirectory, { withFileTypes: true });

    const projects = entries
      .filter((entry) => {
        if (!entry.isDirectory()) return false;
        const gitPath = path.join(devDirectory, entry.name, '.git');
        return fs.existsSync(gitPath);
      })
      .map((entry) => {
        const projectPath = path.join(devDirectory, entry.name);

        // Determine last accessed date from multiple sources
        const cursorDate = cursorRecency.get(projectPath);
        const gitDate = getGitActivityDate(projectPath);

        // Use the most recent date from available sources
        let lastAccessed = new Date(0); // Default to epoch
        if (cursorDate && cursorDate > lastAccessed) {
          lastAccessed = cursorDate;
        }
        if (gitDate && gitDate > lastAccessed) {
          lastAccessed = gitDate;
        }

        return {
          name: entry.name,
          path: projectPath,
          lastAccessed,
        };
      });

    // Sort by last accessed (most recent first)
    projects.sort((a, b) => b.lastAccessed.getTime() - a.lastAccessed.getTime());

    return projects;
  } catch {
    return [];
  }
}

/**
 * Format a date as a relative time string
 */
export function formatRelativeDate(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));

  if (diffDays === 0) {
    return 'Today';
  } else if (diffDays === 1) {
    return 'Yesterday';
  } else if (diffDays < 7) {
    return `${diffDays} days ago`;
  } else if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return `${weeks} week${weeks > 1 ? 's' : ''} ago`;
  } else if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return `${months} month${months > 1 ? 's' : ''} ago`;
  } else {
    const years = Math.floor(diffDays / 365);
    return `${years} year${years > 1 ? 's' : ''} ago`;
  }
}
