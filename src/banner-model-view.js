import {SYSTEM_UNCATEGORIZED_KEY, UNCATEGORIZED} from './banner-model.js';

const presentationNameCollator = new Intl.Collator('zh-Hans-CN',{numeric:true});

function bindingFromEntry(entry, index, occurrence) {
  const source = entry.source;
  const resource = source && source.resource;
  if (!resource) throw new TypeError('BannerModel source.resource is missing');
  return Object.assign({}, resource, {
    id: 'r' + index,
    logicalId: entry.node.logicalId,
    modelId: entry.node.logicalId,
    modelKind: entry.node.kind,
    logicalPath: entry.node.logicalPath.slice(),
    stableId: entry.node.logicalId + (occurrence ? ':conflict:' + occurrence : ''),
    sourceId: source.id,
    sourceKind: source.sourceKind || resource.sourceKind,
    range: source.range,
    line: source.line,
    nameTokenId: source.nameTokenId,
    pairedNameTokenId: source.pairedNameTokenId,
    nameToken: source.nameToken,
    pairedNameToken: source.pairedNameToken,
    contentFingerprint: source.contentFingerprint,
    isConflict: entry.isConflict,
    hiddenInSimpleMode: Boolean(entry.node.hiddenInSimpleMode),
    valueState: entry.node.valueState,
    firstSourceOffset: sourceFirstOffset(source),
    sourceOrder: index,
    modelSource: source
  });
}

export function deriveResourceBindings(model) {
  const entries = [];
  model.slots.forEach(function (slot) {
    entries.push({ node: slot, source: slot.source, isConflict: false });
    slot.conflicts.forEach(function (conflict) {
      entries.push({ node: slot, source: conflict.source, isConflict: true });
    });
  });
  model.styleBlocks.forEach(function (styleBlock) {
    entries.push({ node: styleBlock, source: styleBlock.source, isConflict: false });
  });
  entries.sort(function (a, b) {
    return a.source.range.start - b.source.range.start || a.source.range.end - b.source.range.end;
  });
  const occurrenceByNode = new Map();
  return entries.map(function (entry, index) {
    const occurrence = occurrenceByNode.get(entry.node.logicalId) || 0;
    occurrenceByNode.set(entry.node.logicalId, occurrence + 1);
    return bindingFromEntry(entry, index, occurrence);
  });
}


function renameDescriptor(node) {
  const tokenIds = new Set();
  if (node.kind === 'Block') {
    node.sourceOccurrences.forEach(function (source) {
      if (source.tokenId) tokenIds.add(source.tokenId);
      if (source.pairedTokenId) tokenIds.add(source.pairedTokenId);
    });
  } else {
    if (node.source.nameTokenId) tokenIds.add(node.source.nameTokenId);
    if (node.source.pairedNameTokenId) tokenIds.add(node.source.pairedNameTokenId);
  }
  return {kind: node.kind, logicalPath: node.logicalPath.slice(), tokenIds: Array.from(tokenIds)};
}

function firstRangeStart(ranges) {
  let first = Number.POSITIVE_INFINITY;
  ranges.forEach(function (range) {
    if (range && Number.isFinite(range.start)) first = Math.min(first, range.start);
  });
  return first;
}

function sourceFirstOffset(source) {
  return firstRangeStart([
    source && source.range,
    source && source.nameToken && source.nameToken.range,
    source && source.pairedNameToken && source.pairedNameToken.range
  ]);
}

export function comparePresentationSourceOrder(a, b) {
  if (Boolean(a.isSystemUncategorized) !== Boolean(b.isSystemUncategorized)) {
    return a.isSystemUncategorized ? 1 : -1;
  }
  const aOffset = a.firstSourceOffset ?? Number.POSITIVE_INFINITY;
  const bOffset = b.firstSourceOffset ?? Number.POSITIVE_INFINITY;
  if (aOffset !== bOffset) return aOffset < bOffset ? -1 : 1;
  const orderDifference = (a.sourceOrder ?? Number.MAX_SAFE_INTEGER) - (b.sourceOrder ?? Number.MAX_SAFE_INTEGER);
  if (Number.isFinite(orderDifference) && orderDifference) return orderDifference;
  const aKey = String(a.key || a.stableId || '');
  const bKey = String(b.key || b.stableId || '');
  return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
}

export function comparePresentationItems(a, b, sortMode = 'default') {
  if (Boolean(a.isSystemUncategorized) !== Boolean(b.isSystemUncategorized)) return a.isSystemUncategorized ? 1 : -1;
  if (sortMode === 'default') return comparePresentationSourceOrder(a,b);
  const compared = presentationNameCollator.compare(a.leafName ?? a.name ?? '',b.leafName ?? b.name ?? '');
  return (sortMode === 'name-desc' ? -compared : compared) || comparePresentationSourceOrder(a,b);
}

/**
 * Projects model nodes and raw resource bindings into the authoritative UI presentation.
 * Every occurrence, including duplicate conflicts, receives its own projected object.
 */
export function projectResourcePresentation(model, resources) {
  const modelRoot = model.rootBlock;
  const root = {key: '', name: '', children: [], resources: [], tokenIds: new Set(), errors: model.diagnostics.slice(), firstSourceOffset: 0, sourceOrder: -1};
  const resourceByModelId = new Map();
  const resourceByStableId = new Map();
  resources.forEach(function (resource) {
    if (!resourceByModelId.has(resource.modelId)) resourceByModelId.set(resource.modelId, []);
    resourceByModelId.get(resource.modelId).push(resource);
  });

  function projectLeaf(item, parentKey, sourceOrder, ancestors, parent) {
    const kindKey = item.kind === 'StyleBlock' ? 'style' : 'slot:' + item.type;
    const key = (parentKey ? parentKey + '/' : '') + kindKey + ':' + item.logicalId;
    const leafRenameDescriptor = renameDescriptor(item);
    const parentIsSystemUncategorized = Boolean(parent && (parent.virtual || parent.logicalPath[0] === UNCATEGORIZED));
    const parentRenameDescriptor = parent && !parentIsSystemUncategorized ? renameDescriptor(parent) : null;
    const projectedResources = (resourceByModelId.get(item.logicalId) || []).map(function (resource) {
      const projected = Object.assign({}, resource, {
        ancestorNames: ancestors.slice(),
        leafName: item.name,
        parentName: parent ? parent.name : '',
        logicalPath: item.logicalPath.slice(),
        leafRenameDescriptor,
        parentRenameDescriptor,
        parentIsSystemUncategorized,
        // Compatibility for existing simple-mode/writeback consumers.
        slotName: item.name,
        renameDescriptor: leafRenameDescriptor
      });
      resourceByStableId.set(projected.stableId, projected);
      return projected;
    });
    const firstSourceOffset = projectedResources.reduce((first,resource)=>Math.min(first,resource.firstSourceOffset),sourceFirstOffset(item.source));
    return {key, name: item.name, logicalId: item.logicalId, logicalPath: item.logicalPath.slice(), children: [], resources: projectedResources, tokenIds: new Set(leafRenameDescriptor.tokenIds), renameDescriptor: leafRenameDescriptor, errors: [], firstSourceOffset, sourceOrder, isSystemUncategorized: false, ancestors: ancestors.slice(), isLeaf: true};
  }

  function projectBlock(block, parentKey, sourceOrder, ancestors = []) {
    const key = block.virtual ? SYSTEM_UNCATEGORIZED_KEY : (parentKey ? parentKey + '/' : '') + 'block:' + block.logicalId;
    const descriptor = block.virtual || !block.sourceOccurrences.length ? null : renameDescriptor(block);
    const firstSourceOffset = firstRangeStart(block.sourceOccurrences.map(source => source.range));
    const node = {key, name: block.name, logicalId: block.logicalId, logicalPath: block.logicalPath.slice(), children: [], resources: [], tokenIds: new Set(descriptor ? descriptor.tokenIds : []), renameDescriptor: descriptor, errors: [], firstSourceOffset, sourceOrder, isSystemUncategorized: block.virtual, hiddenInSimpleMode: Boolean(block.sourceOccurrences.some(source => source.hiddenInSimpleMode))};
    const childAncestors = block.virtual ? ancestors : ancestors.concat(block.name);
    block.blocks.forEach(function (child, index) { node.children.push(projectBlock(child, key, index, childAncestors)); });
    block.slots.forEach(function (slot, index) { node.children.push(projectLeaf(slot, key, block.blocks.length + index, childAncestors, block)); });
    block.styleBlocks.forEach(function (style, index) { node.children.push(projectLeaf(style, key, block.blocks.length + block.slots.length + index, childAncestors, block)); });
    node.children.sort(comparePresentationSourceOrder);
    if (!Number.isFinite(node.firstSourceOffset)) node.firstSourceOffset = firstRangeStart(node.children.map(child => ({start: child.firstSourceOffset})));
    return node;
  }

  modelRoot.blocks.forEach(function (block, index) { root.children.push(projectBlock(block, '', index)); });
  modelRoot.slots.forEach(function (slot, index) { root.children.push(projectLeaf(slot, '', modelRoot.blocks.length + index, [], null)); });
  modelRoot.styleBlocks.forEach(function (style, index) { root.children.push(projectLeaf(style, '', modelRoot.blocks.length + modelRoot.slots.length + index, [], null)); });
  root.children.sort(comparePresentationSourceOrder);
  return {tree: root, resourceByStableId};
}
