/**
 * Typed shape of BattleScribe data (schema v2.03) after `parseBsXml`.
 *
 * Conventions applied by the parser:
 * - Container elements are flattened: `<profiles><profile/>...</profiles>` -> `profiles: Profile[]`.
 *   Missing containers become empty arrays, so consumers never need null checks on lists.
 * - "true"/"false" attributes become booleans.
 * - Numeric attributes (`value` on constraints/conditions/costs/repeats, `sortIndex`, `revision`...)
 *   become numbers. `Modifier.value` stays a string: it can be a number, a boolean or an id.
 * - Text content (`<description>`, `<characteristic>`, `<attribute>`...) becomes a string with
 *   XML entities decoded and non-breaking spaces normalised to plain spaces.
 */

export interface BsBase {
  id: string;
  name: string;
  hidden: boolean;
  comment?: string;
  publicationId?: string;
  page?: string;
}

export type ConditionType =
  | 'lessThan'
  | 'greaterThan'
  | 'equalTo'
  | 'notEqualTo'
  | 'atLeast'
  | 'atMost'
  | 'instanceOf'
  | 'notInstanceOf';

export interface Condition {
  type: ConditionType;
  field: string;
  scope: string;
  value: number;
  childId?: string;
  shared?: boolean;
  includeChildSelections?: boolean;
  includeChildForces?: boolean;
  percentValue?: boolean;
}

export interface LocalConditionGroup {
  type: ConditionType;
  field: string;
  scope: string;
  value: number;
  repeats?: number;
  includeChildSelections?: boolean;
  includeChildForces?: boolean;
  conditions: Condition[];
  conditionGroups: ConditionGroup[];
}

export interface ConditionGroup {
  type: 'and' | 'or';
  conditions: Condition[];
  conditionGroups: ConditionGroup[];
  localConditionGroups: LocalConditionGroup[];
}

export interface Repeat {
  field: string;
  scope: string;
  value: number;
  repeats: number;
  childId?: string;
  shared?: boolean;
  roundUp?: boolean;
  includeChildSelections?: boolean;
  includeChildForces?: boolean;
  percentValue?: boolean;
}

export type ModifierType =
  | 'set'
  | 'increment'
  | 'decrement'
  | 'append'
  | 'prepend'
  | 'add'
  | 'remove'
  | 'set-primary'
  | 'unset-primary'
  | 'replace'
  | 'multiply'
  | 'divide'
  | (string & {});

export interface Modifier {
  type: ModifierType;
  /** A property name ("hidden", "name", "category"...) or the id of a constraint/cost type/characteristic type. */
  field: string;
  value: string;
  scope?: string;
  affects?: string;
  join?: string;
  arg?: string;
  conditions: Condition[];
  conditionGroups: ConditionGroup[];
  localConditionGroups: LocalConditionGroup[];
  repeats: Repeat[];
}

export interface ModifierGroup {
  type?: 'and' | 'or';
  conditions: Condition[];
  conditionGroups: ConditionGroup[];
  localConditionGroups: LocalConditionGroup[];
  repeats: Repeat[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
}

export interface Constraint {
  id: string;
  type: 'min' | 'max' | 'exactly';
  field: string;
  scope: string;
  value: number;
  shared?: boolean;
  includeChildSelections?: boolean;
  includeChildForces?: boolean;
  percentValue?: boolean;
  negative?: boolean;
}

export interface Cost {
  name: string;
  typeId: string;
  value: number;
}

export interface Characteristic {
  name: string;
  typeId: string;
  value: string;
}

export interface Attribute {
  name: string;
  typeId: string;
  value: string;
}

export interface Profile extends BsBase {
  typeId: string;
  typeName: string;
  characteristics: Characteristic[];
  attributes: Attribute[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
}

export interface Rule extends BsBase {
  description: string;
  alias: string[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
}

export interface InfoLink extends BsBase {
  targetId: string;
  type: 'profile' | 'rule' | 'infoGroup' | (string & {});
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
}

export interface InfoGroup extends BsBase {
  profiles: Profile[];
  rules: Rule[];
  infoLinks: InfoLink[];
  infoGroups: InfoGroup[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
}

export interface CategoryLink extends BsBase {
  targetId: string;
  primary: boolean;
  constraints: Constraint[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
}

export interface CategoryEntry extends BsBase {
  constraints: Constraint[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
  profiles: Profile[];
  rules: Rule[];
  infoLinks: InfoLink[];
}

/** Members shared by selection entries, selection entry groups and entry links. */
export interface EntryContainer extends BsBase {
  import?: boolean;
  collective?: boolean;
  sortIndex?: number;
  costs: Cost[];
  constraints: Constraint[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
  categoryLinks: CategoryLink[];
  profiles: Profile[];
  rules: Rule[];
  infoLinks: InfoLink[];
  infoGroups: InfoGroup[];
  selectionEntries: SelectionEntry[];
  selectionEntryGroups: SelectionEntryGroup[];
  entryLinks: EntryLink[];
}

export interface SelectionEntry extends EntryContainer {
  type: 'unit' | 'model' | 'upgrade' | 'crusade' | (string & {});
  defaultAmount?: string;
  exclusive?: boolean;
}

export interface SelectionEntryGroup extends EntryContainer {
  defaultSelectionEntryId?: string;
  collapsible?: boolean;
  flatten?: boolean;
}

export interface EntryLink extends EntryContainer {
  targetId: string;
  type: 'selectionEntry' | 'selectionEntryGroup';
  defaultAmount?: string;
  flatten?: boolean;
}

export interface ForceEntryLink extends BsBase {
  targetId: string;
  type: string;
  constraints: Constraint[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
}

export interface ForceEntry extends BsBase {
  childForcesLabel?: string;
  sortIndex?: number;
  categoryLinks: CategoryLink[];
  constraints: Constraint[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
  costs: Cost[];
  profiles: Profile[];
  rules: Rule[];
  infoLinks: InfoLink[];
  forceEntries: ForceEntry[];
  forceEntryLinks: ForceEntryLink[];
}

export interface Publication extends BsBase {
  shortName?: string;
  publisher?: string;
  publicationDate?: string;
  publisherUrl?: string;
}

export interface CostType extends BsBase {
  defaultCostLimit: number;
}

export interface CharacteristicType {
  id: string;
  name: string;
}

export interface ProfileType extends BsBase {
  sortIndex?: number;
  characteristicTypes: CharacteristicType[];
  attributeTypes: CharacteristicType[];
}

export interface CatalogueLink extends BsBase {
  targetId: string;
  type: string;
  importRootEntries?: boolean;
}

/** Common to `<gameSystem>` and `<catalogue>`. */
export interface BsFile extends BsBase {
  kind: 'gameSystem' | 'catalogue';
  /** File name on disk (not part of the XML). */
  fileName: string;
  revision: number;
  battleScribeVersion: string;
  library: boolean;
  gameSystemId?: string;
  gameSystemRevision?: number;
  publications: Publication[];
  costTypes: CostType[];
  profileTypes: ProfileType[];
  categoryEntries: CategoryEntry[];
  forceEntries: ForceEntry[];
  selectionEntries: SelectionEntry[];
  entryLinks: EntryLink[];
  rules: Rule[];
  infoLinks: InfoLink[];
  sharedSelectionEntries: SelectionEntry[];
  sharedSelectionEntryGroups: SelectionEntryGroup[];
  sharedProfiles: Profile[];
  sharedRules: Rule[];
  sharedInfoGroups: InfoGroup[];
  catalogueLinks: CatalogueLink[];
}

export type GameSystem = BsFile & { kind: 'gameSystem' };
export type Catalogue = BsFile & { kind: 'catalogue' };
