import path from 'path';

export type Language =
  | 'javascript'
  | 'typescript'
  | 'tsx'
  | 'jsx'
  | 'python'
  | 'ruby'
  | 'go'
  | 'java'
  | 'rust'
  | 'php'
  | 'csharp'
  | 'cpp'
  | 'c'
  | 'swift'
  | 'kotlin'
  | 'json'
  | 'yaml'
  | 'toml'
  | 'markdown'
  | 'sql'
  | 'html'
  | 'css'
  | 'shell'
  | 'plaintext';

export type Layer = 'api' | 'data' | 'business' | 'presentation' | 'infrastructure' | 'test' | 'config' | 'unknown';

export type FileType =
  | 'controller'
  | 'model'
  | 'service'
  | 'repository'
  | 'middleware'
  | 'router'
  | 'component'
  | 'view'
  | 'hook'
  | 'util'
  | 'config'
  | 'test'
  | 'spec'
  | 'migration'
  | 'schema'
  | 'doc'
  | 'style'
  | 'script'
  | 'entry'
  | 'other';

const EXT_TO_LANG: Record<string, Language> = {
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'jsx',
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.py': 'python',
  '.rb': 'ruby',
  '.go': 'go',
  '.java': 'java',
  '.rs': 'rust',
  '.php': 'php',
  '.cs': 'csharp',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.c': 'c',
  '.h': 'c',
  '.swift': 'swift',
  '.kt': 'kotlin',
  '.kts': 'kotlin',
  '.json': 'json',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.toml': 'toml',
  '.md': 'markdown',
  '.mdx': 'markdown',
  '.sql': 'sql',
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.scss': 'css',
  '.sass': 'css',
  '.less': 'css',
  '.sh': 'shell',
  '.bash': 'shell',
  '.zsh': 'shell',
};

export function detectLanguage(filePath: string): Language {
  const ext = path.extname(filePath).toLowerCase();
  return EXT_TO_LANG[ext] ?? 'plaintext';
}

/**
 * Detect architectural layer from file path.
 * Matches common frameworks: Rails, Django, Express, Next, Spring, etc.
 */
export function detectLayer(filePath: string): Layer {
  const p = filePath.toLowerCase().replace(/\\/g, '/');

  if (/(^|\/)(tests?|specs?|__tests__|__specs__|e2e)\//.test(p)) return 'test';
  if (/(^|\/)(config|configs|settings|conf)\//.test(p)) return 'config';
  if (/\.(config|conf)\.[jt]sx?$/.test(p)) return 'config';

  if (/(^|\/)(controllers?|routes?|api|handlers?|endpoints?)\//.test(p)) return 'api';
  if (/(^|\/)(middleware|middlewares)\//.test(p)) return 'api';

  if (/(^|\/)(models?|schemas?|entities|repositories|dao|migrations?|migrate)\//.test(p)) return 'data';
  if (/(^|\/)(db|database|prisma|sequelize|mongoose)\//.test(p)) return 'data';

  if (/(^|\/)(services?|usecases?|domain|business|logic|core)\//.test(p)) return 'business';

  if (/(^|\/)(components?|views?|pages?|screens?|ui|layouts?|templates?)\//.test(p)) return 'presentation';
  if (/(^|\/)(hooks?|contexts?|stores?|state|reducers?|actions?)\//.test(p)) return 'presentation';

  if (/(^|\/)(utils?|helpers?|lib|libs|common|shared|infra|infrastructure)\//.test(p)) return 'infrastructure';

  return 'unknown';
}

/**
 * Detect semantic file type from path + filename.
 */
export function detectFileType(filePath: string): FileType {
  const p = filePath.toLowerCase().replace(/\\/g, '/');
  const base = path.basename(p);

  if (/\.(test|spec)\.[jt]sx?$/.test(base) || /_(test|spec)\.(rb|py|go)$/.test(base)) return 'test';
  if (/(^|\/)(tests?|specs?|__tests__)\//.test(p)) return 'test';

  if (/(^|\/)(migrations?|migrate)\//.test(p)) return 'migration';
  if (/^\d{3,}_.+\.(rb|py|js|ts|sql)$/.test(base)) return 'migration';
  if (/^\d{14}_/.test(base)) return 'migration';

  if (/\.(md|mdx|rst|txt)$/.test(base)) return 'doc';
  if (/^readme/i.test(base) || /^changelog/i.test(base) || /^license/i.test(base)) return 'doc';

  if (/package\.json$|tsconfig|\.eslintrc|\.prettierrc|Dockerfile|docker-compose|Makefile|\.env/.test(base))
    return 'config';
  if (/(^|\/)(config|configs)\//.test(p)) return 'config';

  if (/controller/.test(p)) return 'controller';
  if (/middleware/.test(p)) return 'middleware';
  if (/router|routes/.test(p)) return 'router';
  if (/repository|\brepo\b/.test(p)) return 'repository';
  if (/service/.test(p)) return 'service';
  if (/model|schema|entity/.test(p)) return 'model';
  if (/component/.test(p) || /\.(tsx|jsx|vue|svelte)$/.test(base)) return 'component';
  if (/view|page|screen/.test(p)) return 'view';
  if (/hook/.test(p) || /^use[A-Z]/.test(base)) return 'hook';
  if (/util|helper|lib/.test(p)) return 'util';

  if (/\.(css|scss|sass|less)$/.test(base)) return 'style';
  if (/\.(sh|bash|zsh)$/.test(base)) return 'script';
  if (/^(index|main|app|server)\.[jt]sx?$/.test(base)) return 'entry';

  return 'other';
}

export const DEFAULT_IGNORE_PATTERNS = [
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.cache',
  'coverage',
  '.turbo',
  '__pycache__',
  '.pytest_cache',
  'venv',
  '.venv',
  'env',
  'vendor',
  'target',
  '.idea',
  '.vscode',
  '.DS_Store',
  '*.lock',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
];

export const SUPPORTED_EXTENSIONS = new Set([
  ...Object.keys(EXT_TO_LANG),
]);

export function isSupportedFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return SUPPORTED_EXTENSIONS.has(ext);
}

export function isLikelyBinary(buffer: Buffer): boolean {
  // Heuristic: check first 8KB for null bytes
  const len = Math.min(buffer.length, 8192);
  for (let i = 0; i < len; i++) {
    if (buffer[i] === 0) return true;
  }
  return false;
}
