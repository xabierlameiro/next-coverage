import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * The root of the repository holding a project, or the project itself outside one. GitHub reads the
 * path of an alert or an annotation from there, and an app of a monorepo sits below it. Existence is
 * enough: `.git` is a file in a worktree or a submodule.
 */
export function repositoryRootOf(projectRoot: string): string {
  let directory = projectRoot;
  while (!existsSync(join(directory, ".git"))) {
    const parent = dirname(directory);
    if (parent === directory) return projectRoot;
    directory = parent;
  }
  return directory;
}
