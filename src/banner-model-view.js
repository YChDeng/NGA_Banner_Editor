import {SYSTEM_UNCATEGORIZED_KEY, UNCATEGORIZED} from './banner-model.js';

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

/**
 * Projects model nodes and raw resource bindings into the authoritative UI presentation.
 * Every occurrence, including duplicate conflicts, receives its own projected object.
 */
export function projectResourcePresentation(model, resources) {
  const modelRoot = model.rootBlock;
  const root = {key: '', name: '', children: [], resources: [], tokenIds: new Set(), errors: model.diagnostics.slice(), sourceOrder: -1};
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
    return {key, name: item.name, logicalId: item.logicalId, logicalPath: item.logicalPath.slice(), children: [], resources: projectedResources, tokenIds: new Set(leafRenameDescriptor.tokenIds), renameDescriptor: leafRenameDescriptor, errors: [], sourceOrder, isSystemUncategorized: false, ancestors: ancestors.slice(), isLeaf: true};
  }

  function projectBlock(block, parentKey, sourceOrder, ancestors = []) {
    const key = block.virtual ? SYSTEM_UNCATEGORIZED_KEY : (parentKey ? parentKey + '/' : '') + 'block:' + block.logicalId;
    const descriptor = block.virtual || !block.sourceOccurrences.length ? null : renameDescriptor(block);
    const node = {key, name: block.name, logicalId: block.logicalId, logicalPath: block.logicalPath.slice(), children: [], resources: [], tokenIds: new Set(descriptor ? descriptor.tokenIds : []), renameDescriptor: descriptor, errors: [], sourceOrder, isSystemUncategorized: block.virtual, hiddenInSimpleMode: Boolean(block.sourceOccurrences.some(source => source.hiddenInSimpleMode))};
    const childAncestors = block.virtual ? ancestors : ancestors.concat(block.name);
    block.blocks.forEach(function (child, index) { node.children.push(projectBlock(child, key, index, childAncestors)); });
    block.slots.forEach(function (slot, index) { node.children.push(projectLeaf(slot, key, block.blocks.length + index, childAncestors, block)); });
    block.styleBlocks.forEach(function (style, index) { node.children.push(projectLeaf(style, key, block.blocks.length + block.slots.length + index, childAncestors, block)); });
    return node;
  }

  modelRoot.blocks.forEach(function (block, index) { root.children.push(projectBlock(block, '', index)); });
  modelRoot.slots.forEach(function (slot, index) { root.children.push(projectLeaf(slot, '', modelRoot.blocks.length + index, [], null)); });
  modelRoot.styleBlocks.forEach(function (style, index) { root.children.push(projectLeaf(style, '', modelRoot.blocks.length + modelRoot.slots.length + index, [], null)); });
  return {tree: root, resourceByStableId};
}
