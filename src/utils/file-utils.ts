import { readdir, readFile, stat } from 'fs/promises';
import { join, extname, relative } from 'path';

export interface FileInfo {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size?: number;
  extension?: string;
}

export async function listDirectory(
  dirPath: string,
  recursive: boolean = false
): Promise<FileInfo[]> {
  const files: FileInfo[] = [];
  
  async function traverse(currentPath: string) {
    const entries = await readdir(currentPath, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = join(currentPath, entry.name);
      const relativePath = relative(dirPath, fullPath);
      
      if (entry.isDirectory()) {
        files.push({
          name: entry.name,
          path: relativePath,
          type: 'directory'
        });
        
        if (recursive) {
          await traverse(fullPath);
        }
      } else if (entry.isFile()) {
        const stats = await stat(fullPath);
        files.push({
          name: entry.name,
          path: relativePath,
          type: 'file',
          size: stats.size,
          extension: extname(entry.name)
        });
      }
    }
  }
  
  await traverse(dirPath);
  return files;
}

export async function readFileWithLines(
  filePath: string,
  startLine?: number,
  endLine?: number
): Promise<{ content: string; totalLines: number; linesReturned: number }> {
  const fileContent = await readFile(filePath, 'utf-8');
  const lines = fileContent.split('\n');
  const totalLines = lines.length;
  
  let selectedLines: string[];
  if (startLine !== undefined || endLine !== undefined) {
    const start = (startLine || 1) - 1; // Convert to 0-based
    const end = endLine || totalLines;
    selectedLines = lines.slice(start, end);
  } else {
    selectedLines = lines;
  }
  
  // Add line numbers
  const numberedLines = selectedLines.map((line, idx) => {
    const lineNum = (startLine || 1) + idx;
    return `${lineNum} | ${line}`;
  });
  
  return {
    content: numberedLines.join('\n'),
    totalLines,
    linesReturned: selectedLines.length
  };
}

export interface SearchMatch {
  file: string;
  line_number: number;
  line_content: string;
  match: string;
  context_before: string[];
  context_after: string[];
}

export async function searchInFiles(
  directory: string,
  pattern: string,
  fileExtension?: string,
  maxResults: number = 50
): Promise<{ matches: SearchMatch[]; filesSearched: number }> {
  const matches: SearchMatch[] = [];
  let filesSearched = 0;
  const regex = new RegExp(pattern, 'gi');
  
  async function searchFile(filePath: string) {
    try {
      const content = await readFile(filePath, 'utf-8');
      const lines = content.split('\n');
      
      lines.forEach((line, idx) => {
        if (matches.length >= maxResults) return;
        
        const match = line.match(regex);
        if (match) {
          const contextBefore = lines.slice(Math.max(0, idx - 2), idx);
          const contextAfter = lines.slice(idx + 1, Math.min(lines.length, idx + 3));
          
          matches.push({
            file: filePath,
            line_number: idx + 1,
            line_content: line,
            match: match[0],
            context_before: contextBefore,
            context_after: contextAfter
          });
        }
      });
    } catch (error) {
      // Skip files that can't be read as text
    }
  }
  
  async function traverse(currentPath: string) {
    if (matches.length >= maxResults) return;
    
    const entries = await readdir(currentPath, { withFileTypes: true });
    
    for (const entry of entries) {
      if (matches.length >= maxResults) break;
      
      const fullPath = join(currentPath, entry.name);
      
      if (entry.isDirectory()) {
        // Skip common directories
        if (!['node_modules', '.git', 'build', 'dist'].includes(entry.name)) {
          await traverse(fullPath);
        }
      } else if (entry.isFile()) {
        if (!fileExtension || entry.name.endsWith(fileExtension)) {
          filesSearched++;
          await searchFile(fullPath);
        }
      }
    }
  }
  
  await traverse(directory);
  return { matches, filesSearched };
}

// Made with Bob
