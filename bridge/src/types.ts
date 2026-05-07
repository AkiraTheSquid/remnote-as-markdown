export type RemKind = 'concept' | 'document' | 'bullet' | 'source';

export interface IncomingRem {
  id: string;
  /** Plain text. Used for filenames, folder paths, and wikilink targets. */
  title: string;
  /**
   * Wikilink-decorated rendering of this Rem's text (`[[Other]]` for each reference).
   * When present, used for bullet body rendering; never for filenames.
   */
  richTitle?: string;
  /** Classification: 'concept' | 'document' | 'bullet' | 'source'. Drives serializer rendering. */
  kind?: RemKind;
  isConcept?: boolean;
  isDocument?: boolean;
  powerups?: string[];
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
  parentId?: string | null;
  /** Sanitized titles of all page-Rem ancestors, root → direct parent. Drives the folder path. */
  pathTitles?: string[];
  /**
   * Wikilink-ready references collected from this Rem's body and rendered descendants.
   * Each entry's `title` is rendered into the frontmatter as `[[title]]` for Obsidian compatibility.
   */
  references?: Array<{ id: string; title: string }>;
  slots?: Record<string, string>;
  /** Full text of the Rem — flat string. */
  text?: string;
  /** Full subtree (concepts + documents + bullets), so the bridge can render either expansion mode. */
  children?: IncomingRem[];
}

export interface UpsertRequest {
  rems: IncomingRem[];
}

export interface UpsertResultEntry {
  remId: string;
  filepath: string;
  contentHash: string;
  skipped: boolean;
}

export interface UpsertResponse {
  written: UpsertResultEntry[];
  syncedAt: string;
}

export interface IndexEntry {
  filepath: string;
  title: string;
  isConcept: boolean;
  isDocument: boolean;
  lastSyncedAt: string;
  contentHash: string;
}

export interface MirrorIndex {
  version: 1;
  schemaVersion: string;
  rems: Record<string, IndexEntry>;
}

export interface ExecRequest {
  /** Args passed to `claude`. e.g. ['--version'] or ['--print', 'Hello']. */
  args: string[];
  /** Optional stdin to pipe in. */
  stdin?: string;
  /** Optional override for cwd. Defaults to the request's mirrorRoot. */
  cwd?: string;
  /** Hard timeout in milliseconds. Default 60_000. */
  timeoutMs?: number;
}

export interface ExecResponse {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  cwd: string;
  args: string[];
  timedOut?: boolean;
}
