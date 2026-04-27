#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerFileOperationTools } from './tools/file-operations.js';
import { registerCodeAnalysisTools } from './tools/code-analysis.js';
import { registerGitOperationTools } from './tools/git-operations.js';

/**
 * Bob Demo MCP Server
 * 
 * This server demonstrates Bob's capabilities through 9 specialized tools:
 * 
 * File Operations:
 * - list_directory: Browse project structure
 * - read_file_content: Read files with line numbers
 * - search_in_files: Search across files with regex
 * 
 * Code Analysis:
 * - analyze_project_structure: Get project insights
 * - find_code_definitions: Find functions, classes, methods
 * - analyze_code_complexity: Measure code metrics
 * 
 * Git Operations:
 * - get_git_diff: View changes and diffs
 * - get_repository_info: Get repository status
 * - analyze_commit_history: Analyze commit patterns
 */

// Create the MCP server
const server = new McpServer({
  name: 'bob-demo-server',
  version: '1.0.0'
});

// Register all tool categories
console.error('Registering file operation tools...');
registerFileOperationTools(server);

console.error('Registering code analysis tools...');
registerCodeAnalysisTools(server);

console.error('Registering git operation tools...');
registerGitOperationTools(server);

// Start the server with stdio transport
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  console.error('Bob Demo MCP Server running on stdio');
  console.error('Available tools:');
  console.error('  File Operations: list_directory, read_file_content, search_in_files');
  console.error('  Code Analysis: analyze_project_structure, find_code_definitions, analyze_code_complexity');
  console.error('  Git Operations: get_git_diff, get_repository_info, analyze_commit_history');
}

main().catch((error) => {
  console.error('Fatal error starting server:', error);
  process.exit(1);
});

// Made with Bob
