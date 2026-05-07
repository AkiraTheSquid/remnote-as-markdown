export type RemKind = 'concept' | 'document' | 'bullet' | 'source';

export interface IncomingRem {
  id: string;
  title: string;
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
  references?: string[];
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
