import { ActionPanel, Action, List, getPreferenceValues, showToast, Toast, Icon } from '@raycast/api';
import { useMemo, useState } from 'react';
import { discoverProjects, formatRelativeDate, Project } from './utils/projects';
import { getGitHubIssuesUrl } from './utils/github';
import { setupWorkspace } from './utils/applescript';

interface Preferences {
  devDirectory: string;
}

export default function Command() {
  const { devDirectory } = getPreferenceValues<Preferences>();
  const [isLoading, setIsLoading] = useState(false);

  const projects = useMemo(() => {
    return discoverProjects(devDirectory);
  }, [devDirectory]);

  async function handleOpenProject(project: Project) {
    setIsLoading(true);

    try {
      await showToast({
        style: Toast.Style.Animated,
        title: `Opening ${project.name}...`,
      });

      const githubIssuesUrl = getGitHubIssuesUrl(project.path);
      await setupWorkspace(project.path, githubIssuesUrl);

      await showToast({
        style: Toast.Style.Success,
        title: `Opened ${project.name}`,
        message: githubIssuesUrl ? 'With GitHub issues' : undefined,
      });
    } catch (error) {
      await showToast({
        style: Toast.Style.Failure,
        title: 'Failed to open project',
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search projects...">
      {projects.length === 0 ? (
        <List.EmptyView
          icon={Icon.Folder}
          title="No projects found"
          description={`No git repositories found in ${devDirectory}`}
        />
      ) : (
        projects.map((project) => (
          <List.Item
            key={project.path}
            icon={Icon.Folder}
            title={project.name}
            subtitle={project.path}
            accessories={[
              {
                text: formatRelativeDate(project.lastAccessed),
                tooltip: `Last accessed: ${project.lastAccessed.toLocaleDateString()}`,
              },
            ]}
            actions={
              <ActionPanel>
                <Action title="Open Project" icon={Icon.Terminal} onAction={() => handleOpenProject(project)} />
                <Action.ShowInFinder path={project.path} />
                <Action.CopyToClipboard
                  title="Copy Path"
                  content={project.path}
                  shortcut={{ modifiers: ['cmd', 'shift'], key: 'c' }}
                />
              </ActionPanel>
            }
          />
        ))
      )}
    </List>
  );
}
