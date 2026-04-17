/**
 * Debug utility: dump AST node types for sample code.
 */
import Parser from 'tree-sitter';
import Python from 'tree-sitter-python';
import Ruby from 'tree-sitter-ruby';
import TypeScriptLang from 'tree-sitter-typescript';

const { typescript: TS } = TypeScriptLang as { typescript: unknown };

const PY = `
class Database:
    def connect(self):
        pass

def load_config(path):
    return {}
`.trim();

const RB = `
module Auth
  class SessionManager
    def create_session(user)
      @store.set(user.id)
    end
  end
end
`.trim();

const TS_CODE = `
export class JWTAuthService {
  async login(email: string): Promise<void> {}
}

export function hashPassword(p: string): string { return p; }
`.trim();

function dumpTree(label: string, grammar: unknown, code: string) {
  console.log('\n' + '═'.repeat(60));
  console.log(label);
  console.log('═'.repeat(60));
  const parser = new Parser();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  parser.setLanguage(grammar as any);
  const tree = parser.parse(code);

  function walk(node: Parser.SyntaxNode, depth: number) {
    const indent = '  '.repeat(depth);
    const name = node.childForFieldName?.('name')?.text;
    const preview = node.text.split('\n')[0].slice(0, 40);
    console.log(`${indent}[${node.type}] name="${name ?? '—'}" :: ${preview}`);
    if (depth < 4) {
      for (const child of node.namedChildren) walk(child, depth + 1);
    }
  }

  walk(tree.rootNode, 0);
}

dumpTree('Python AST', Python, PY);
dumpTree('Ruby AST', Ruby, RB);
dumpTree('TypeScript AST', TS, TS_CODE);
