/** The shape of parsed BattleScribe data: which containers each element has. Browser-safe. */

/**
 * Container element -> the element type it holds. The parser flattens each container into an
 * array named after the container (e.g. `profiles: Profile[]`).
 */
export const CONTAINERS: Record<string, string> = {
  publications: 'publication',
  costTypes: 'costType',
  profileTypes: 'profileType',
  characteristicTypes: 'characteristicType',
  attributeTypes: 'attributeType',
  categoryEntries: 'categoryEntry',
  forceEntries: 'forceEntry',
  forceEntryLinks: 'forceEntryLink',
  selectionEntries: 'selectionEntry',
  selectionEntryGroups: 'selectionEntryGroup',
  entryLinks: 'entryLink',
  sharedSelectionEntries: 'selectionEntry',
  sharedSelectionEntryGroups: 'selectionEntryGroup',
  sharedProfiles: 'profile',
  sharedRules: 'rule',
  sharedInfoGroups: 'infoGroup',
  infoGroups: 'infoGroup',
  infoLinks: 'infoLink',
  profiles: 'profile',
  rules: 'rule',
  characteristics: 'characteristic',
  attributes: 'attribute',
  costs: 'cost',
  constraints: 'constraint',
  modifiers: 'modifier',
  modifierGroups: 'modifierGroup',
  conditions: 'condition',
  conditionGroups: 'conditionGroup',
  localConditionGroups: 'localConditionGroup',
  repeats: 'repeat',
  categoryLinks: 'categoryLink',
  catalogueLinks: 'catalogueLink',
};

export const ITEM_TAGS = new Set([...Object.values(CONTAINERS), 'alias']);

/** Lists that every node of a given tag should expose (as [] when absent in the XML). */
export const LISTS: Record<string, string[]> = (() => {
  const modifiable = ['modifiers', 'modifierGroups'];
  const conditional = ['conditions', 'conditionGroups', 'localConditionGroups'];
  const entry = [
    'costs',
    'constraints',
    ...modifiable,
    'categoryLinks',
    'profiles',
    'rules',
    'infoLinks',
    'infoGroups',
    'selectionEntries',
    'selectionEntryGroups',
    'entryLinks',
  ];
  const file = [
    'publications',
    'costTypes',
    'profileTypes',
    'categoryEntries',
    'forceEntries',
    'selectionEntries',
    'entryLinks',
    'rules',
    'infoLinks',
    'sharedSelectionEntries',
    'sharedSelectionEntryGroups',
    'sharedProfiles',
    'sharedRules',
    'sharedInfoGroups',
    'catalogueLinks',
  ];
  return {
    gameSystem: file,
    catalogue: file,
    selectionEntry: entry,
    selectionEntryGroup: entry,
    entryLink: entry,
    profile: ['characteristics', 'attributes', ...modifiable],
    rule: ['alias', ...modifiable],
    infoLink: modifiable,
    infoGroup: ['profiles', 'rules', 'infoLinks', 'infoGroups', ...modifiable],
    categoryLink: ['constraints', ...modifiable],
    categoryEntry: ['constraints', ...modifiable, 'profiles', 'rules', 'infoLinks'],
    forceEntry: [
      'categoryLinks',
      'constraints',
      ...modifiable,
      'costs',
      'profiles',
      'rules',
      'infoLinks',
      'forceEntries',
      'forceEntryLinks',
    ],
    forceEntryLink: ['constraints', ...modifiable],
    profileType: ['characteristicTypes', 'attributeTypes'],
    modifier: [...conditional, 'repeats'],
    modifierGroup: [...conditional, 'repeats', ...modifiable],
    conditionGroup: conditional,
    localConditionGroup: ['conditions', 'conditionGroups'],
  };
})();
