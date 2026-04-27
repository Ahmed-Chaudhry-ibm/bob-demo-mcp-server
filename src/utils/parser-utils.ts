import { readFile } from 'fs/promises';

export interface CodeDefinition {
  name: string;
  type: 'function' | 'class' | 'method' | 'interface' | 'type';
  file: string;
  line_number: number;
  signature: string;
  language: string;
}

export interface CodeComplexity {
  file_path: string;
  total_lines: number;
  code_lines: number;
  comment_lines: number;
  blank_lines: number;
  functions: number;
  classes: number;
  average_function_length: number;
  longest_function: {
    name: string;
    lines: number;
  };
}

// Language-specific regex patterns
const PATTERNS = {
  typescript: {
    function: /(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\([^)]*\)/g,
    class: /(?:export\s+)?class\s+(\w+)/g,
    method: /(?:public|private|protected)?\s*(?:async\s+)?(\w+)\s*\([^)]*\)\s*[:{]/g,
    interface: /(?:export\s+)?interface\s+(\w+)/g,
    type: /(?:export\s+)?type\s+(\w+)/g,
    comment: /\/\/.*$|\/\*[\s\S]*?\*\//gm
  },
  javascript: {
    function: /(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\([^)]*\)/g,
    class: /(?:export\s+)?class\s+(\w+)/g,
    method: /(\w+)\s*\([^)]*\)\s*{/g,
    comment: /\/\/.*$|\/\*[\s\S]*?\*\//gm
  },
  java: {
    function: /(?:public|private|protected)?\s+(?:static\s+)?(?:\w+\s+)+(\w+)\s*\([^)]*\)\s*{/g,
    class: /(?:public|private|protected)?\s+class\s+(\w+)/g,
    method: /(?:public|private|protected)?\s+(?:static\s+)?(?:\w+\s+)+(\w+)\s*\([^)]*\)\s*{/g,
    interface: /(?:public|private|protected)?\s+interface\s+(\w+)/g,
    comment: /\/\/.*$|\/\*[\s\S]*?\*\//gm
  },
  python: {
    function: /def\s+(\w+)\s*\(/g,
    class: /class\s+(\w+)/g,
    method: /def\s+(\w+)\s*\(/g,
    comment: /#.*$|'''[\s\S]*?'''|"""[\s\S]*?"""/gm
  }
};

export async function findCodeDefinitions(
  filePath: string,
  definitionType?: string,
  language?: string
): Promise<CodeDefinition[]> {
  const content = await readFile(filePath, 'utf-8');
  const lines = content.split('\n');
  
  // Detect language from file extension if not provided
  if (!language) {
    if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) language = 'typescript';
    else if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) language = 'javascript';
    else if (filePath.endsWith('.java')) language = 'java';
    else if (filePath.endsWith('.py')) language = 'python';
    else language = 'typescript'; // default
  }
  
  const patterns = PATTERNS[language as keyof typeof PATTERNS] || PATTERNS.typescript;
  const definitions: CodeDefinition[] = [];
  
  // Helper to find line number for a match
  function findLineNumber(matchIndex: number): number {
    let currentIndex = 0;
    for (let i = 0; i < lines.length; i++) {
      currentIndex += lines[i].length + 1; // +1 for newline
      if (currentIndex > matchIndex) {
        return i + 1;
      }
    }
    return 1;
  }
  
  // Extract definitions based on type filter
  const typesToExtract = definitionType === 'all' || !definitionType
    ? ['function', 'class', 'method', 'interface', 'type']
    : [definitionType];
  
  for (const type of typesToExtract) {
    const pattern = patterns[type as keyof typeof patterns];
    if (!pattern) continue;
    
    let match;
    const regex = new RegExp(pattern.source, pattern.flags);
    
    while ((match = regex.exec(content)) !== null) {
      const name = match[1];
      if (!name) continue;
      
      const lineNumber = findLineNumber(match.index);
      const lineContent = lines[lineNumber - 1] || '';
      
      definitions.push({
        name,
        type: type as CodeDefinition['type'],
        file: filePath,
        line_number: lineNumber,
        signature: lineContent.trim(),
        language
      });
    }
  }
  
  return definitions;
}

export async function analyzeCodeComplexity(filePath: string): Promise<CodeComplexity> {
  const content = await readFile(filePath, 'utf-8');
  const lines = content.split('\n');
  
  let codeLines = 0;
  let commentLines = 0;
  let blankLines = 0;
  
  // Detect language
  let language = 'typescript';
  if (filePath.endsWith('.java')) language = 'java';
  else if (filePath.endsWith('.py')) language = 'python';
  else if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) language = 'javascript';
  
  const patterns = PATTERNS[language as keyof typeof PATTERNS] || PATTERNS.typescript;
  
  // Count line types
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '') {
      blankLines++;
    } else if (trimmed.startsWith('//') || trimmed.startsWith('#') || 
               trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      commentLines++;
    } else {
      codeLines++;
    }
  }
  
  // Count functions and classes
  const functionMatches = content.match(patterns.function) || [];
  const classMatches = content.match(patterns.class) || [];
  
  const functions = functionMatches.length;
  const classes = classMatches.length;
  
  // Find longest function (simplified - counts lines between function declaration and next function)
  let longestFunction = { name: 'N/A', lines: 0 };
  
  if (functions > 0) {
    const functionPattern = new RegExp(patterns.function.source, patterns.function.flags);
    const matches = [...content.matchAll(functionPattern)];
    
    for (let i = 0; i < matches.length; i++) {
      const match = matches[i];
      const name = match[1];
      const startIndex = match.index || 0;
      const endIndex = i < matches.length - 1 ? (matches[i + 1].index || content.length) : content.length;
      
      const functionContent = content.substring(startIndex, endIndex);
      const functionLines = functionContent.split('\n').length;
      
      if (functionLines > longestFunction.lines) {
        longestFunction = { name, lines: functionLines };
      }
    }
  }
  
  const averageFunctionLength = functions > 0 ? Math.round(codeLines / functions) : 0;
  
  return {
    file_path: filePath,
    total_lines: lines.length,
    code_lines: codeLines,
    comment_lines: commentLines,
    blank_lines: blankLines,
    functions,
    classes,
    average_function_length: averageFunctionLength,
    longest_function: longestFunction
  };
}

export function detectTechnologies(files: string[]): string[] {
  const technologies = new Set<string>();
  
  for (const file of files) {
    if (file.endsWith('.ts') || file.endsWith('.tsx')) technologies.add('TypeScript');
    if (file.endsWith('.js') || file.endsWith('.jsx')) technologies.add('JavaScript');
    if (file.endsWith('.java')) technologies.add('Java');
    if (file.endsWith('.py')) technologies.add('Python');
    if (file.endsWith('.go')) technologies.add('Go');
    if (file.endsWith('.rs')) technologies.add('Rust');
    if (file.endsWith('.cpp') || file.endsWith('.cc') || file.endsWith('.h')) technologies.add('C++');
    if (file.endsWith('.c')) technologies.add('C');
    if (file.endsWith('.rb')) technologies.add('Ruby');
    if (file.endsWith('.php')) technologies.add('PHP');
    if (file.endsWith('.swift')) technologies.add('Swift');
    if (file.endsWith('.kt')) technologies.add('Kotlin');
    
    // Framework/tool detection
    if (file.includes('package.json')) technologies.add('Node.js');
    if (file.includes('pom.xml') || file.includes('build.gradle')) technologies.add('Maven/Gradle');
    if (file.includes('requirements.txt') || file.includes('setup.py')) technologies.add('Python Package');
    if (file.includes('Cargo.toml')) technologies.add('Cargo');
    if (file.includes('go.mod')) technologies.add('Go Modules');
    if (file.includes('Gemfile')) technologies.add('Bundler');
    if (file.includes('composer.json')) technologies.add('Composer');
  }
  
  return Array.from(technologies);
}

// Made with Bob
