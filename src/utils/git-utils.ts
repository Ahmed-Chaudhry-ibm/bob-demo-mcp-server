import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface GitDiffResult {
  diff: string;
  files_changed: number;
  insertions: number;
  deletions: number;
  files: Array<{
    path: string;
    status: 'modified' | 'added' | 'deleted';
    changes: number;
  }>;
}

export interface GitRepositoryInfo {
  current_branch: string;
  remote_url: string;
  is_clean: boolean;
  untracked_files: number;
  modified_files: number;
  staged_files: number;
  ahead_commits: number;
  behind_commits: number;
  last_commit: {
    hash: string;
    author: string;
    date: string;
    message: string;
  };
}

export interface GitCommit {
  hash: string;
  author: string;
  date: string;
  message: string;
  files_changed: number;
  insertions: number;
  deletions: number;
}

export async function getGitDiff(
  repoPath: string,
  filePath?: string,
  branch?: string,
  staged: boolean = false
): Promise<GitDiffResult> {
  let command = 'git diff';
  
  if (staged) {
    command += ' --staged';
  }
  
  if (branch) {
    command += ` ${branch}`;
  }
  
  if (filePath) {
    command += ` -- ${filePath}`;
  }
  
  command += ' --numstat';
  
  const { stdout } = await execAsync(command, { cwd: repoPath });
  
  // Parse numstat output
  const files: GitDiffResult['files'] = [];
  let totalInsertions = 0;
  let totalDeletions = 0;
  
  const lines = stdout.trim().split('\n').filter(line => line);
  for (const line of lines) {
    const parts = line.split('\t');
    if (parts.length >= 3) {
      const insertions = parseInt(parts[0]) || 0;
      const deletions = parseInt(parts[1]) || 0;
      const path = parts[2];
      
      totalInsertions += insertions;
      totalDeletions += deletions;
      
      let status: 'modified' | 'added' | 'deleted' = 'modified';
      if (insertions > 0 && deletions === 0) status = 'added';
      if (insertions === 0 && deletions > 0) status = 'deleted';
      
      files.push({
        path,
        status,
        changes: insertions + deletions
      });
    }
  }
  
  // Get full diff
  let diffCommand = 'git diff';
  if (staged) diffCommand += ' --staged';
  if (branch) diffCommand += ` ${branch}`;
  if (filePath) diffCommand += ` -- ${filePath}`;
  
  const { stdout: diffOutput } = await execAsync(diffCommand, { cwd: repoPath });
  
  return {
    diff: diffOutput,
    files_changed: files.length,
    insertions: totalInsertions,
    deletions: totalDeletions,
    files
  };
}

export async function getRepositoryInfo(repoPath: string): Promise<GitRepositoryInfo> {
  // Get current branch
  const { stdout: branch } = await execAsync('git branch --show-current', { cwd: repoPath });
  
  // Get remote URL
  let remoteUrl = '';
  try {
    const { stdout: remote } = await execAsync('git remote get-url origin', { cwd: repoPath });
    remoteUrl = remote.trim();
  } catch {
    remoteUrl = 'No remote configured';
  }
  
  // Get status
  const { stdout: status } = await execAsync('git status --porcelain', { cwd: repoPath });
  const statusLines = status.trim().split('\n').filter(line => line);
  
  let untrackedFiles = 0;
  let modifiedFiles = 0;
  let stagedFiles = 0;
  
  for (const line of statusLines) {
    const code = line.substring(0, 2);
    if (code.includes('?')) untrackedFiles++;
    if (code.includes('M') && code[0] === ' ') modifiedFiles++;
    if (code[0] !== ' ' && code[0] !== '?') stagedFiles++;
  }
  
  // Get ahead/behind commits
  let aheadCommits = 0;
  let behindCommits = 0;
  try {
    const { stdout: ahead } = await execAsync('git rev-list --count @{u}..HEAD', { cwd: repoPath });
    aheadCommits = parseInt(ahead.trim()) || 0;
    
    const { stdout: behind } = await execAsync('git rev-list --count HEAD..@{u}', { cwd: repoPath });
    behindCommits = parseInt(behind.trim()) || 0;
  } catch {
    // No upstream branch
  }
  
  // Get last commit
  const { stdout: lastCommit } = await execAsync(
    'git log -1 --format="%H%n%an%n%ai%n%s"',
    { cwd: repoPath }
  );
  const commitParts = lastCommit.trim().split('\n');
  
  return {
    current_branch: branch.trim(),
    remote_url: remoteUrl,
    is_clean: statusLines.length === 0,
    untracked_files: untrackedFiles,
    modified_files: modifiedFiles,
    staged_files: stagedFiles,
    ahead_commits: aheadCommits,
    behind_commits: behindCommits,
    last_commit: {
      hash: commitParts[0] || '',
      author: commitParts[1] || '',
      date: commitParts[2] || '',
      message: commitParts[3] || ''
    }
  };
}

export async function analyzeCommitHistory(
  repoPath: string,
  count: number = 10,
  author?: string
): Promise<{
  commits: GitCommit[];
  total_commits: number;
  authors: Record<string, number>;
  most_active_author: string;
  date_range: { from: string; to: string };
}> {
  let command = `git log -${count} --format="%H%n%an%n%ai%n%s%n---" --numstat`;
  if (author) {
    command += ` --author="${author}"`;
  }
  
  const { stdout } = await execAsync(command, { cwd: repoPath });
  
  const commits: GitCommit[] = [];
  const authors: Record<string, number> = {};
  
  const commitBlocks = stdout.split('---\n').filter(block => block.trim());
  
  for (const block of commitBlocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 4) continue;
    
    const hash = lines[0];
    const authorName = lines[1];
    const date = lines[2];
    const message = lines[3];
    
    // Count author commits
    authors[authorName] = (authors[authorName] || 0) + 1;
    
    // Parse file changes
    let filesChanged = 0;
    let insertions = 0;
    let deletions = 0;
    
    for (let i = 4; i < lines.length; i++) {
      const parts = lines[i].split('\t');
      if (parts.length >= 2) {
        filesChanged++;
        insertions += parseInt(parts[0]) || 0;
        deletions += parseInt(parts[1]) || 0;
      }
    }
    
    commits.push({
      hash,
      author: authorName,
      date,
      message,
      files_changed: filesChanged,
      insertions,
      deletions
    });
  }
  
  // Find most active author
  let mostActiveAuthor = '';
  let maxCommits = 0;
  for (const [author, commitCount] of Object.entries(authors)) {
    if (commitCount > maxCommits) {
      maxCommits = commitCount;
      mostActiveAuthor = author;
    }
  }
  
  // Get date range
  const dates = commits.map(c => c.date).filter(d => d);
  const dateRange = {
    from: dates[dates.length - 1] || '',
    to: dates[0] || ''
  };
  
  return {
    commits,
    total_commits: commits.length,
    authors,
    most_active_author: mostActiveAuthor,
    date_range: dateRange
  };
}

// Made with Bob
