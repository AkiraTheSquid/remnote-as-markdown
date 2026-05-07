export type RemKind = 'concept' | 'document' | 'bullet' | 'source';

export interface IncomingRem {
  id: string;
  title: string;
  /** Classification used by the bridge serializer to choose rendering: page-Rem concept vs document vs plain bullet vs source. */
  kind?: RemKind;
  isConcept?: boolean;
  isDocument?: boolean;
  powerups?: string[];
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
  parentId?: string | null;
  /** Page-Rem ancestor titles, root → direct parent (excludes self). Used to build the folder path. */
  pathTitles?: string[];
  references?: string[];
  slots?: Record<string, string>;
  text?: string;
  /** Full subtree under this Rem. Always populated (concepts AND documents), so the bridge can render either mode. */
  children?: IncomingRem[];
}
