export type RemKind = 'concept' | 'document' | 'bullet' | 'source';

export interface IncomingRem {
  id: string;
  /** Plain text — safe for filenames, folder paths, and `[[wikilink]]` targets. */
  title: string;
  /**
   * Wikilink-decorated rendering of this Rem's text — `[[Other]]` substituted for
   * each reference node. Populated only when it differs from `title`. The bridge
   * uses this for inline body rendering (bullet titles); never for filenames.
   */
  richTitle?: string;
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
  /**
   * Rems referenced anywhere in this Rem or its rendered descendants.
   * Used by the bridge to render a wikilink-style frontmatter list.
   */
  references?: Array<{ id: string; title: string }>;
  slots?: Record<string, string>;
  text?: string;
  /** Full subtree under this Rem. Always populated (concepts AND documents), so the bridge can render either mode. */
  children?: IncomingRem[];
}
