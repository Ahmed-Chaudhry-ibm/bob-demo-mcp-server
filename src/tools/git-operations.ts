import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getGitDiff, getRepositoryInfo, analyzeCommitHistory } from '../utils/git-utils.js';

export function registerGitOperationTools(server: McpServer) {
  // Tool 7: get_git_diff
  server.tool(
    'get_git_diff',
    {
      repository_path: z.string().describe('Repository path'),
      file_path: z.string().optional().describe('Specific file to diff'),
      branch: z.string().optional().describe('Branch to compare against'),
      staged: z.boolean().optional().describe('Show only staged changes')
    },
    async ({ repository_path, file_path, branch, staged = false }) => {
      try {
        const diffResult = await getGitDiff(repository_path, file_path, branch, staged);
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(diffResult, null, 2)
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error getting git diff: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );

  // Tool 8: get_repository_info
  server.tool(
    'get_repository_info',
    {
      path: z.string().describe('Repository path')
    },
    async ({ path }) => {
      try {
        const repoInfo = await getRepositoryInfo(path);
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(repoInfo, null, 2)
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error getting repository info: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );

  // Tool 9: analyze_commit_history
  server.tool(
    'analyze_commit_history',
    {
      repository_path: z.string().describe('Repository path'),
      count: z.number().optional().describe('Number of commits to analyze (default: 10)'),
      author: z.string().optional().describe('Filter by author name')
    },
    async ({ repository_path, count = 10, author }) => {
      try {
        const history = await analyzeCommitHistory(repository_path, count, author);
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(history, null, 2)
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error analyzing commit history: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );
}

// Made with Bob
