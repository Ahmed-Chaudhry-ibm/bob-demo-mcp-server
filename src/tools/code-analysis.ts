import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { stat } from 'fs/promises';
import { join, extname } from 'path';
import { listDirectory } from '../utils/file-utils.js';
import { findCodeDefinitions, analyzeCodeComplexity, detectTechnologies } from '../utils/parser-utils.js';

export function registerCodeAnalysisTools(server: McpServer) {
  // Tool 4: analyze_project_structure
  server.tool(
    'analyze_project_structure',
    {
      path: z.string().describe('Project root path')
    },
    async ({ path }) => {
      try {
        const files = await listDirectory(path, true);
        
        // Count file types
        const fileTypes: Record<string, number> = {};
        const allFilePaths: string[] = [];
        
        for (const file of files) {
          if (file.type === 'file' && file.extension) {
            fileTypes[file.extension] = (fileTypes[file.extension] || 0) + 1;
            allFilePaths.push(join(path, file.path));
          }
        }
        
        // Find largest files
        const filesWithSize = files
          .filter(f => f.type === 'file' && f.size)
          .sort((a, b) => (b.size || 0) - (a.size || 0))
          .slice(0, 10);
        
        const largestFiles = filesWithSize.map(f => ({
          path: f.path,
          size: f.size || 0
        }));
        
        // Count directories
        const directories = files.filter(f => f.type === 'directory');
        const directoryStructure = directories.slice(0, 20).map(d => ({
          name: d.name,
          file_count: files.filter(f => f.path.startsWith(d.path + '/')).length
        }));
        
        // Detect technologies
        const technologies = detectTechnologies(allFilePaths);
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  project_path: path,
                  total_files: files.filter(f => f.type === 'file').length,
                  total_directories: directories.length,
                  file_types: fileTypes,
                  largest_files: largestFiles,
                  directory_structure: directoryStructure,
                  detected_technologies: technologies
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
              text: `Error analyzing project structure: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );

  // Tool 5: find_code_definitions
  server.tool(
    'find_code_definitions',
    {
      path: z.string().describe('File or directory path'),
      definition_type: z.enum(['function', 'class', 'method', 'all']).optional().describe('Type of definition to find'),
      language: z.string().optional().describe('Programming language (typescript, javascript, java, python)')
    },
    async ({ path, definition_type = 'all', language }) => {
      try {
        const pathStat = await stat(path);
        let allDefinitions: any[] = [];
        let filesAnalyzed = 0;
        
        if (pathStat.isFile()) {
          // Single file
          const definitions = await findCodeDefinitions(path, definition_type, language);
          allDefinitions = definitions;
          filesAnalyzed = 1;
        } else if (pathStat.isDirectory()) {
          // Directory - analyze all code files
          const files = await listDirectory(path, true);
          const codeFiles = files.filter(f => 
            f.type === 'file' && 
            (f.extension === '.ts' || f.extension === '.js' || 
             f.extension === '.java' || f.extension === '.py' ||
             f.extension === '.tsx' || f.extension === '.jsx')
          );
          
          for (const file of codeFiles.slice(0, 50)) { // Limit to 50 files
            const filePath = join(path, file.path);
            const definitions = await findCodeDefinitions(filePath, definition_type, language);
            allDefinitions.push(...definitions);
            filesAnalyzed++;
          }
        }
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  definitions: allDefinitions,
                  total_definitions: allDefinitions.length,
                  files_analyzed: filesAnalyzed,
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
              text: `Error finding code definitions: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );

  // Tool 6: analyze_code_complexity
  server.tool(
    'analyze_code_complexity',
    {
      file_path: z.string().describe('File path to analyze')
    },
    async ({ file_path }) => {
      try {
        const complexity = await analyzeCodeComplexity(file_path);
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(complexity, null, 2)
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error analyzing code complexity: ${error instanceof Error ? error.message : String(error)}`
            }
          ],
          isError: true
        };
      }
    }
  );
}

// Made with Bob
