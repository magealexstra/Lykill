/**
 * morph.unread -- the members of an interface or type literal that nothing READS, resolved by the type checker.
 *
 *   npx tsx scripts/morph/morph.unread.ts <TypeName> --file <declaring-file> [--all] [--root <ui-dir>]
 *
 * Each member's references are sorted into writes and reads. A WRITE gives the member a value: an object
 * literal's `name: value` or shorthand `name`, a JSX attribute, or the left side of an assignment. Everything
 * else is a READ, a destructuring included. A member with no read is set or threaded and never used: it and the
 * code that feeds it can leave. Prints the unread members (every member with `--all`) as
 * `name | writes | reads`, widest feed first. Read-only. Exit 0; 1 when the type is not found.
 *
 * A member read only through a spread (`{ ...state }`) or an index (`state[key]`) shows as unread: check those
 * by hand before removing one.
 */
import { parseArgs } from 'node:util';
import { Node, SyntaxKind } from 'ts-morph';
import { DEFAULT_UI_ROOT, getSourceFileOrFail, loadProject, resolveUserPath } from './morph.project.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: 'string' },
    all: { type: 'boolean', default: false },
    root: { type: 'string', default: DEFAULT_UI_ROOT },
  },
});
const typeName = positionals[0];
if (!typeName || !values.file) {
  process.stderr.write('usage: morph.unread.ts <TypeName> --file <declaring-file> [--all]\n');
  process.exit(2);
}

const ctx = loadProject(resolveUserPath(process.cwd(), values.root));
const source = getSourceFileOrFail(ctx, values.file);
const declared = source.getInterface(typeName) ?? source.getTypeAlias(typeName)?.getTypeNode();
const members = declared && (Node.isInterfaceDeclaration(declared) || Node.isTypeLiteral(declared))
  ? declared.getProperties()
  : undefined;
if (!members) {
  process.stdout.write(`unread: no interface or type literal named '${typeName}' in ${values.file}\n`);
  process.exit(1);
}

/** Whether a reference gives the member a value rather than using it. */
function isWrite(ref: Node): boolean {
  const parent = ref.getParent();
  if (!parent) return false;
  if (Node.isPropertyAssignment(parent) || Node.isShorthandPropertyAssignment(parent) || Node.isJsxAttribute(parent)) {
    return parent.getNameNode() === ref;
  }
  const access = Node.isPropertyAccessExpression(parent) && parent.getNameNode() === ref ? parent : undefined;
  const holder = access?.getParent();
  return !!holder && Node.isBinaryExpression(holder) && holder.getLeft() === access
    && holder.getOperatorToken().getKind() === SyntaxKind.EqualsToken;
}

const rows = members.map((member) => {
  const nameNode = member.getNameNode();
  const refs = (Node.isReferenceFindable(nameNode) ? nameNode.findReferencesAsNodes() : [])
    .filter((ref) => !ref.getSourceFile().getFilePath().includes('/node_modules/'));
  const writes = refs.filter(isWrite).length;
  return { name: member.getName(), writes, reads: refs.length - writes };
});
const shown = (values.all ? rows : rows.filter((row) => row.reads === 0)).sort((a, b) => b.writes - a.writes);
for (const row of shown) process.stdout.write(`${row.name} | writes ${row.writes} | reads ${row.reads}\n`);
process.stdout.write(`${typeName}: ${rows.length} members, ${rows.filter((row) => row.reads === 0).length} unread\n`);
