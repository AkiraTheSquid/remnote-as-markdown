export interface IncomingRem {
  id: string;
  title: string;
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
  children?: IncomingRem[];
}
