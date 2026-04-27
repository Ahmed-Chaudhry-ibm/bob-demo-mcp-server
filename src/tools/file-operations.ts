import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { listDirectory, readFileWithLines, searchInFiles } from '../utils/file-utils.js';

export function registerFileOperationTools(server: McpServer) {
  // Tool 1: list_directory
  server.tool(
    'list_directory',
    {
      path: z.string().describe('Directory path to list'),
      recursive: z.boolean().optional().describe('List files recursively (default: false)')
    },
    async ({ path, recursive = false }) => {
      try {
        const files = await listDirectory(path, recursive);
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  files,
                  total_count: files.length,
                  path
                },
                null,
                2
              )
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error listing directory: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );

  // Tool 2: read_file_content
  server.tool(
    'read_file_content',
    {
      path: z.string().describe('File path to read'),
      start_line: z.number().optional().describe('Starting line number (1-based)'),
      end_line: z.number().optional().describe('Ending line number (1-based)')
    },
    async ({ path, start_line, end_line }) => {
      try {
        const result = await readFileWithLines(path, start_line, end_line);
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  content: result.content,
                  total_lines: result.totalLines,
                  lines_returned: result.linesReturned,
                  file_path: path
                },
                null,
                2
              )
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error reading file: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );

  // Tool 3: search_in_files
  server.tool(
    'search_in_files',
    {
      directory: z.string().describe('Directory to search in'),
      pattern: z.string().describe('Regex pattern to search for'),
      file_extension: z.string().optional().describe('Filter by file extension (e.g., ".ts")'),
      max_results: z.number().optional().describe('Maximum number of results (default: 50)')
    },
    async ({ directory, pattern, file_extension, max_results = 50 }) => {
      try {
        const { matches, filesSearched } = await searchInFiles(
          directory,
          pattern,
          file_extension,
          max_results
        );
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  matches,
                  total_matches: matches.length,
                  files_searched: filesSearched,
                  pattern,
                  directory
                },
                null,
                2
              )
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error searching files: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );
}

// Made with Bob
