#!/usr/bin/env node
import { runWhere } from './commands/where.js';
import { runFind } from './commands/find.js';
import { runRead } from './commands/read.js';
import { runRefs } from './commands/refs.js';
import { runBacklinks } from './commands/backlinks.js';
import { runGraph } from './commands/graph.js';
import { runTree } from './commands/tree.js';

const HELP = `iz — read-only CLI over the remnote-as-markdown mirror

Usage:
  iz where                         Print the active mirror root + index summary
  iz find <query> [--json] [--limit N]
                                   Substring search across page-Rem titles
  iz read <path|title> [--body|--frontmatter|--expanded|--json]
                                   Print a note's contents (full / body / fm / expanded)
  iz refs <path|title> [--json]    Outgoing wikilinks (frontmatter + body)
  iz backlinks <path|title> [--json]
                                   Pages that wikilink to this one
  iz graph <path|title> [--json]   refs + backlinks together
  iz tree [path|title] [--depth N] [--json]
                                   Folder hierarchy under a page-Rem (default: mirror root)

Targets resolve as: absolute path | relative path | rem id | exact title | substring title.
Set RNASMD_MIRROR_ROOT to override the mirror root (default: ~/Notes or ~/Notes/mirror).
`;

interface ParsedArgs {
  positional: string[];
  flags: Record<string, string | true>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else {
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else flags[key] = true;
      }
    } else positional.push(a);
  }
  return { positional, flags };
}

function intFlag(v: string | true | undefined): number | undefined {
  if (typeof v !== 'string') return undefined;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : undefined;
}

function main(): void {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const cmd = positional[0];
  const arg = positional[1];

  if (!cmd || flags.help || cmd === 'help') {
    process.stdout.write(HELP);
    return;
  }

  try {
    switch (cmd) {
      case 'where':
        runWhere();
        break;
      case 'find':
        runFind(arg ?? '', { json: !!flags.json, limit: intFlag(flags.limit) });
        break;
      case 'read':
        runRead(arg ?? '', {
          expanded: !!flags.expanded,
          body: !!flags.body,
          frontmatter: !!flags.frontmatter,
          json: !!flags.json,
        });
        break;
      case 'refs':
        runRefs(arg ?? '', { json: !!flags.json });
        break;
      case 'backlinks':
        runBacklinks(arg ?? '', { json: !!flags.json });
        break;
      case 'graph':
        runGraph(arg ?? '', { json: !!flags.json });
        break;
      case 'tree':
        runTree(arg, { json: !!flags.json, depth: intFlag(flags.depth) });
        break;
      default:
        console.error(`unknown command: ${cmd}\n`);
        process.stdout.write(HELP);
        process.exit(2);
    }
  } catch (err) {
    console.error(`error: ${(err as Error).message}`);
    process.exit(1);
  }
}

main();
