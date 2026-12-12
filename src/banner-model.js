import {hashText} from './catalog-guards.js';
import {buildLineIndex,lineNumberAt,mergeIntervals,overlapsIntervals} from './catalog-helpers.js';
import {isBbcodeTagName,isStyleAttributeName} from './tokenizer.js';
import {findTextContainerEnd,stripTextComments} from './text-slot-content.js';
import postListDomain from './post-list-domain.js';

export const UNCATEGORIZED = '未分类';
export const SYSTEM_UNCATEGORIZED_KEY = '__system_uncategorized__';
 function parseLegacyCatalog(bbcode) {
   const resources = [];
   const errors = [];
   const tokensById = Object.create(null);
   const consumed = [];
   const prefixStack = [];
   const suffixStack = [];
   const lineStarts=buildLineIndex(bbcode);
   const lines = splitLinesWithOffsets(bbcode).map((x,index)=>({...x,line:index+1}));
   const imageDefaults = [];
   const mediaPostDeclarations = [];
   let tokenSeq = 0;
   let resourceSeq = 0;

   lines.forEach(function (lineInfo) {
     const events = [];
     const line = lineInfo.text;
     const commentRegex = /(\[comment\s+\/\/\s*)([^\]]*)(\])/gi;
     let match;

     while ((match = commentRegex.exec(line))) {
       const token = parseCommentToken(match, lineInfo.offset, tokenSeq, lineInfo.line);
       if (token.kind !== 'extension') continue;
       tokenSeq += 1;
       tokensById[token.id] = token;
       if (token.mode === 'imageDefault') imageDefaults.push(token);
       if (token.mode === 'imageSourcePost') mediaPostDeclarations.push(token);
       events.push({ kind: 'comment', index: match.index, token });
     }

     collectDybgEvents(line, lineInfo, events, bbcode);
     collectUrlEvents(line, lineInfo, events, bbcode);
     collectImgEvents(line, lineInfo, events, bbcode);
     collectSrcEvents(line, lineInfo, events);
     events.sort(function (a, b) {
       if (a.index !== b.index) return a.index - b.index;
       return a.kind === 'comment' ? -1 : 1;
     });

     let currentNameToken = null;
     events.forEach(function (event) {
       if (event.kind === 'comment') {
         const token = event.token;
         if (token.mode === 'imageDefault' || token.mode === 'imageSourcePost' || token.mode === 'postList') {
           return;
         } else if (token.mode === 'prefixOpen') {
           prefixStack.push(token);
         } else if (token.mode === 'prefixClose') {
           closeStack(prefixStack, token, '前缀目录', errors);
         } else if (token.mode === 'suffixOpen') {
           suffixStack.push(token);
         } else if (token.mode === 'suffixClose') {
           closeStack(suffixStack, token, '后缀目录', errors);
         } else if (token.feature === 'text') {
           currentNameToken = token;
           const item = extractTextResource(bbcode, token, prefixStack, suffixStack, resourceSeq++);
           resources.push(item);
           consumed.push(item.range);
         } else if (token.feature === 'attr') {
           currentNameToken = token;
           const item = extractAttributeResource(line, lineInfo, token, prefixStack, suffixStack, resourceSeq++);
           resources.push(item);
           if (item.range) consumed.push(item.range);
         } else {
           currentNameToken = token;
         }
         return;
       }

       if (event.kind === 'dybg') {
         if (!currentNameToken) return;
         const item = createImageResource(event, currentNameToken, prefixStack, suffixStack, resourceSeq++);
         resources.push(item);
         consumed.push(item.range);
       } else if (event.kind === 'img') {
         if (!currentNameToken) return;
         const item = createSimpleResource('image', 'img', event, currentNameToken, prefixStack, suffixStack, resourceSeq++);
         resources.push(item);
         consumed.push(item.range);
       } else if (event.kind === 'src') {
         if (!currentNameToken || currentNameToken.feature === 'attr') return;
         const item = createSimpleResource('image', 'src', event, currentNameToken, prefixStack, suffixStack, resourceSeq++);
         resources.push(item);
         consumed.push(item.range);
       } else if (event.kind === 'url') {
         if (!currentNameToken) return;
         const item = createSimpleResource('url', 'url', event, currentNameToken, prefixStack, suffixStack, resourceSeq++);
         resources.push(item);
         consumed.push(item.range);
       }
     });
   });

   prefixStack.slice().reverse().forEach(function (token) {
     errors.push(makeError('前缀目录未闭合：' + token.name, token));
   });
   suffixStack.slice().reverse().forEach(function (token) {
     errors.push(makeError('后缀目录未闭合：' + token.name, token));
   });

   collectUncategorized(bbcode, consumed, resources, resourceSeq, lineStarts);
   applyImageDefaults(imageDefaults, resources, errors);
   const generation = hashText(bbcode); const stableCounts=Object.create(null); resources.forEach(function(item){const base=stableResourceId(item,bbcode);const occurrence=stableCounts[base]||0;stableCounts[base]=occurrence+1;item.stableId=base+':'+occurrence}); const defaultMediaPostUrl=mediaPostDeclarations.reduce(function(url,token){return token.postUrl||url},''); return { resources, errors, tokensById, generation, snapshot: bbcode, defaultDeclarations: imageDefaults, mediaPostDeclarations, defaultMediaPostUrl };
 }

 function stableResourceId(item, text) { const core=text.slice(item.range.start,item.range.end); return item.type+':'+item.sourceKind+':'+hashText(core)+':'+hashText(item.name||''); }

 function splitLinesWithOffsets(text) {
   const result = [];
   const regex = /.*(?:\r?\n|$)/g;
   let match;
   while ((match = regex.exec(text))) {
     if (!match[0] && match.index === text.length) break;
     const raw = match[0];
     result.push({ text: raw.replace(/\r?\n$/, ''), offset: match.index });
   }
   return result;
 }

 function parseCommentToken(match, lineOffset, seq, lineNumber) {
   const raw = match[2];
   const rawStart = lineOffset + match.index + match[1].length;
   const leading = raw.match(/^\s*/)[0].length;
   const trailing = raw.match(/\s*$/)[0].length;
   const trimmed = raw.slice(leading, raw.length - trailing);
   const trimmedStart = rawStart + leading;
   if (!trimmed.startsWith('$')) return { kind: 'ordinary' };
   const extensionRaw = trimmed.slice(1);
   const extensionLeading = extensionRaw.match(/^\s*/)[0].length;
   const extensionTrailing = extensionRaw.match(/\s*$/)[0].length;
   const content = extensionRaw.slice(extensionLeading, extensionRaw.length - extensionTrailing);
   const contentStart = trimmedStart + 1 + extensionLeading;
   let mode = 'name';
   let markerStart = '';
   let markerEnd = '';
   let feature = '';
   let nameStartRel = 0;
   let nameEndRel = content.length;

   const mediaPostMatch = /^#图片素材库\s*=\s*(.*)$/.exec(content);
   const imageDefaultMatch = /^#([^!\]=]+)!图片\s*=\s*(.*)$/.exec(content);
   let defaultValue = '';
   let postUrl = '';
   if (/^#(?:list|title_in_list|new_in_list)\s*=/i.test(content)) {
     mode = 'postList';
   } else if (mediaPostMatch) {
     mode = 'imageSourcePost';
     nameStartRel = 1;
     nameEndRel = 1 + '图片素材库'.length;
     postUrl = mediaPostMatch[1].trim();
   } else if (imageDefaultMatch) {
     mode = 'imageDefault';
     nameStartRel = content.indexOf(imageDefaultMatch[1]);
     nameEndRel = nameStartRel + imageDefaultMatch[1].length;
     defaultValue = imageDefaultMatch[2];
   } else if (content.startsWith('++')) {
     mode = 'prefixOpen';
     markerStart = '++';
     nameStartRel = 2;
   } else if (content.startsWith('--')) {
     mode = 'prefixClose';
     markerStart = '--';
     nameStartRel = 2;
   } else if (content.endsWith('++')) {
     mode = 'suffixOpen';
     markerEnd = '++';
     nameEndRel = content.length - 2;
   } else if (content.endsWith('--')) {
     mode = 'suffixClose';
     markerEnd = '--';
     nameEndRel = content.length - 2;
   }

   const featureIndex = content.indexOf('!', nameStartRel);
   if (featureIndex !== -1 && featureIndex < nameEndRel) {
     const featureName = content.slice(featureIndex + 1, nameEndRel).trim();
     if (featureName === '\u6587\u672c') feature = 'text';
     if (featureName === '\u5c5e\u6027') feature = 'attr';
     if (feature) nameEndRel = featureIndex;
   }

   while (nameStartRel < nameEndRel && /\s/.test(content[nameStartRel])) nameStartRel += 1;
   while (nameEndRel > nameStartRel && /\s/.test(content[nameEndRel - 1])) nameEndRel -= 1;

   const rawName = content.slice(nameStartRel, nameEndRel);
  const hiddenInSimpleMode = rawName.startsWith('^');
  const name = hiddenInSimpleMode ? rawName.slice(1).trimStart() : rawName;
  if (hiddenInSimpleMode) nameStartRel += rawName.indexOf('^') + 1;
  return {
     kind: 'extension',
     id: 'c' + seq,
     mode,
     markerStart,
     markerEnd,
     feature,
     name,
    hiddenInSimpleMode,
     defaultValue,
     postUrl,
     raw,
     line: lineNumber,
     range: { start: lineOffset + match.index, end: lineOffset + match.index + match[0].length },
     nameRange: { start: contentStart + nameStartRel, end: contentStart + nameEndRel }
   };
 }
 function closeStack(stack, closeToken, label, errors) {
   if (!stack.length) {
     errors.push(makeError(label + '关闭没有对应开始：' + closeToken.name, closeToken));
     return;
   }
   const top = stack[stack.length - 1];
   if (top.name === closeToken.name) {
     stack.pop();
     pairTokens(top, closeToken);
     return;
   }
   const foundIndex = stack.map(function (token) { return token.name; }).lastIndexOf(closeToken.name);
   if (foundIndex === -1) {
     errors.push(makeError(label + '关闭名称不匹配：' + closeToken.name + '，当前为 ' + top.name, closeToken));
     return;
   }
   errors.push(makeError(label + '交叉关闭：' + closeToken.name + '，当前为 ' + top.name, closeToken));
   const openToken = stack.splice(foundIndex, 1)[0];
   pairTokens(openToken, closeToken);
 }

 function pairTokens(openToken, closeToken) {
   openToken.pairedTokenId = closeToken.id;
   closeToken.pairedTokenId = openToken.id;
 }

 function collectDybgEvents(line, lineInfo, events, bbcode) {
   const regex = /dybg\s+([^;\]]*);([^;\]]*);([^;\]]*);([^;\]]*);([^;\]]*);([^\]\s]*)/gi;
   let match;
   while ((match = regex.exec(line))) {
     const fields = [];
     let searchAt = match.index + match[0].indexOf(match[1]);
     for (let i = 1; i <= 6; i += 1) {
       const value = match[i];
       const relStart = line.indexOf(value, searchAt);
       const relEnd = relStart + value.length;
       fields.push({ value, range: { start: lineInfo.offset + relStart, end: lineInfo.offset + relEnd } });
       searchAt = relEnd + 1;
     }
     events.push({
       kind: 'dybg',
       index: match.index,
       range: { start: lineInfo.offset + match.index, end: lineInfo.offset + match.index + match[0].length },
       fields,
       line: lineInfo.line
     });
   }
 }

 function collectUrlEvents(line, lineInfo, events, bbcode) {
   const regex = /\[url=([^\]]*)\]/gi;
   let match;
   while ((match = regex.exec(line))) {
     const valueStart = lineInfo.offset + match.index + 5;
     events.push({
       kind: 'url',
       index: match.index,
       value: match[1],
       valueRange: { start: valueStart, end: valueStart + match[1].length },
       range: { start: lineInfo.offset + match.index, end: lineInfo.offset + match.index + match[0].length },
       line: lineInfo.line
     });
   }
 }

 function collectImgEvents(line, lineInfo, events, bbcode) {
   const regex = /\[img[^\]]*\]([\s\S]*?)\[\/img\]/gi;
   let match;
   while ((match = regex.exec(line))) {
     const openEnd = match[0].indexOf(']') + 1;
     const valueStart = lineInfo.offset + match.index + openEnd;
     events.push({
       kind: 'img',
       index: match.index,
       value: match[1],
       valueRange: { start: valueStart, end: valueStart + match[1].length },
       range: { start: lineInfo.offset + match.index, end: lineInfo.offset + match.index + match[0].length },
       line: lineInfo.line
     });
   }
 }

 function collectSrcEvents(line, lineInfo, events) {
   eachStyleSrc(line, function (item) {
     events.push({
       kind: 'src',
       index: item.start,
       value: item.value,
       valueRange: { start: lineInfo.offset + item.valueStart, end: lineInfo.offset + item.valueEnd },
       range: { start: lineInfo.offset + item.start, end: lineInfo.offset + item.end },
       line: lineInfo.line
     });
   });
 }

 function eachStyleSrc(text, visit) {
   const tagRe = /\[(style|fixsize)\s+([^\]]*)\]/gi;
   let tagMatch;
   while ((tagMatch = tagRe.exec(text))) {
     const content = tagMatch[2];
     const contentStart = tagMatch.index + tagMatch[0].indexOf(content);
     const srcRe = /(?:^|\s)src(?=\s|$)/gi;
     let srcMatch;
     while ((srcMatch = srcRe.exec(content))) {
       const relKeyword = srcMatch.index + srcMatch[0].search(/src/i);
       const afterSrc = relKeyword + 3;
       let cursor = afterSrc;
       while (cursor < content.length && /\s/.test(content[cursor])) cursor += 1;
       let valueStart = cursor;
       let valueEnd = cursor;
       if (cursor < content.length) {
         const next = content.slice(cursor).match(/^[^\s\]]+/);
         if (next && !isStyleAttributeName(next[0])) {
           valueEnd = cursor + next[0].length;
         } else if (cursor > afterSrc) {
           // Empty src before the next attribute: keep a space on both sides
           // so filling the URL does not glue onto `src` or `width`.
           valueStart = cursor - 1;
           valueEnd = cursor - 1;
         }
       }
       const value = content.slice(valueStart, valueEnd);
       visit({
         value,
         start: contentStart + relKeyword,
         end: contentStart + Math.max(valueEnd, relKeyword + 3),
         valueStart: contentStart + valueStart,
         valueEnd: contentStart + valueEnd
       });
       srcRe.lastIndex = Math.max(srcRe.lastIndex, valueEnd);
     }
   }
 }

 function extractTextResource(bbcode, token, prefixStack, suffixStack, seq) {
   // Scan the full document so multiline values and the innermost wrapping
   // formatting tag retain their correct boundary. Styles still supply fields.
   const openStyles = collectOpenStyleTags(bbcode.slice(0, token.range.start), 0);
   const valueStart = token.range.end;
   const valueEnd = findTextContainerEnd(bbcode, token.range.start, valueStart);
   const item = createBaseResource('text', '\u6587\u672c', token, prefixStack, suffixStack, seq);
   item.valueSource = valueEnd < 0 ? '' : bbcode.slice(valueStart, valueEnd);
   item.value = stripTextComments(item.valueSource);
   item.valueRange = { start: valueStart, end: valueEnd };
   item.range = { start: token.range.start, end: valueEnd };
   item.textStyles = extractTextStyleFields(openStyles);
   if (valueEnd === -1) {
     item.value = '';
     item.valueRange = { start: valueStart, end: valueStart };
     item.range = { start: token.range.start, end: valueStart };
     item.errors.push('未找到包裹文本的闭合标签');
   }
   return item;
 }

 function collectOpenStyleTags(prefix, lineOffset) {
   const stack = [];
   const regex = /\[(\/?)style(?:\s+([^\]]*))?\]/gi;
   let match;
   while ((match = regex.exec(prefix))) {
     if (match[1]) stack.pop();
     else stack.push({ content: match[2] || '', contentStart: lineOffset + match.index + match[0].indexOf(match[2] || '') });
   }
   return stack;
 }

 function extractTextStyleFields(openStyles) {
   const fields = [];
   openStyles.forEach(function (style) {
     const tokens = tokenizeTagContent(style.content, style.contentStart);
     for (let index = 0; index < tokens.length; index += 1) {
       const key = tokens[index].value.toLowerCase();
       const value = tokens[index + 1];
       if (key === 'color' && value && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(value.value)) {
         const field = { key: 'color', label: '\u6587\u5b57\u989c\u8272', value: value.value, range: value.range, kind: 'color' };
         const previous = fields.findIndex(function (item) { return item.key === field.key; });
         if (previous >= 0) fields[previous] = field;
         else fields.push(field);
         index += 1;
       } else if (key === 'font' && value && /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.value) && Number(value.value) > 0) {
         const field = { key: 'font', label: '\u5b57\u53f7 (em)', value: value.value, range: value.range, kind: 'number' };
         const previous = fields.findIndex(function (item) { return item.key === field.key; });
         if (previous >= 0) fields[previous] = field;
         else fields.push(field);
         index += 1;
       }
     }
   });
   return fields;
 }

 function extractAttributeResource(line, lineInfo, token, prefixStack, suffixStack, seq) {
   const localStart = token.range.end - lineInfo.offset;
   const rest = line.slice(localStart);
   const match = /\[(?!\/)(?!comment\b)([^\]]*)\]/i.exec(rest);
   const item = createBaseResource('attr', '属性', token, prefixStack, suffixStack, seq);
   if (!match) {
     item.value = '';
     item.valueRange = { start: token.range.end, end: token.range.end };
     item.range = { start: token.range.start, end: token.range.end };
     item.errors.push('未找到 !属性 后面的属性标签');
     return item;
   }

   const tagStart = token.range.end + match.index;
   const contentStart = tagStart + 1;
   const contentEnd = contentStart + match[1].length;
   const parts = match[1].trim().split(/\s+/);
   item.tagName = parts.shift() || '';
   item.value = match[1];
   item.valueRange = { start: contentStart, end: contentEnd };
   item.range = { start: tagStart, end: tagStart + match[0].length };
   item.fields = parseKnownAttributes(match[1], contentStart);
   item.attributes = item.fields.map(field=>({key:field.key,value:field.value,label:field.label,range:field.range}));
   item.colors = findColorRanges(match[1], contentStart);
   return item;
 }

 function parseAttributes(content, contentStart) {
   const fields = parseKnownAttributes(content, contentStart);
   return fields.map(function (field) {
     return { key: field.key, value: field.value, label: field.label, range: field.range };
   });
 }

 function parseKnownAttributes(content, contentStart) {
   const tokens = tokenizeTagContent(content, contentStart);
   if (!tokens.length) return [];
   const tagName = tokens[0].value.toLowerCase();
   const fields = [];
   let index = 1;

   function addField(key, label, token, kind) {
     if (!token) return;
     fields.push({ key, label, value: token.value, range: token.range, kind: kind || 'text' });
   }

   function addSequence(key, labels, kind) {
     labels.forEach(function (label) {
       addField(key, label, tokens[index++], kind);
     });
   }

   while (index < tokens.length) {
     const keyToken = tokens[index++];
     const key = keyToken.value.toLowerCase();
     if (tagName === 'fixsize') {
       if (key === 'width') addSequence(key, ['宽度下限', '宽度上限']);
       else if (key === 'height') addSequence(key, ['高度']);
       else if (key === 'background') addSequence(key, ['外背景色', '内背景色'], 'color');
       else addField(key, keyToken.value, tokens[index++]);
       continue;
     }

     if (key === 'filter-drop-shadow') {
       const valueToken = tokens[index++];
       if (valueToken) {
         const parts = valueToken.value.split(';');
         let cursor = valueToken.range.start;
         const color = /#[0-9a-f]{6}(?:[0-9a-f]{2})?/i.exec(parts[0] || '');
         if (color) {
           const start = valueToken.range.start + color.index;
           fields.push({ key, label: '阴影颜色', value: color[0], range: { start, end: start + color[0].length }, kind: 'color-alpha' });
         }
         ['阴影X', '阴影Y', '阴影模糊'].forEach(function (label, labelIndex) {
           const partIndex = labelIndex + 1;
           if (parts[partIndex] == null) return;
           cursor = valueToken.range.start + parts.slice(0, partIndex).join(';').length + 1;
           const part = parts[partIndex];
           fields.push({ key, label, value: part, range: { start: cursor, end: cursor + part.length }, kind: 'text' });
         });
       }
     } else if (key === 'dybg') {
       const valueToken = tokens[index++];
       if (valueToken) {
         const parts = valueToken.value.split(';');
         const labels = ['缩放', '位置X', '位置Y', '活动量X', '活动量Y', '图片链接'];
         let cursor = valueToken.range.start;
         parts.forEach(function (part, partIndex) {
           fields.push({ key, label: labels[partIndex] || ('dybg-' + partIndex), value: part, range: { start: cursor, end: cursor + part.length }, kind: partIndex === 5 ? 'url' : 'text' });
           cursor += part.length + 1;
         });
       }
     } else if (key === 'src') {
       addField(key, '图片链接', tokens[index++], 'url');
     } else if (key === 'background' || key === 'color') {
       addField(key, key === 'background' ? '背景色' : '文字颜色', tokens[index++], 'color');
     } else if (key === 'width' || key === 'height' || key === 'border-radius' || key === 'line-height' || key === 'left' || key === 'right' || key === 'top' || key === 'bottom' || key === 'rotate' || key === 'font' || key === 'align') {
       addField(key, keyToken.value, tokens[index++]);
     } else {
       addField(key, keyToken.value, tokens[index++]);
     }
   }
   return fields;
 }

 function tokenizeTagContent(content, contentStart) {
   const tokens = [];
   const regex = /\S+/g;
   let match;
   while ((match = regex.exec(content))) {
     tokens.push({ value: match[0], range: { start: contentStart + match.index, end: contentStart + match.index + match[0].length } });
   }
   return tokens;
 }

 function findColorRanges(content, contentStart) {
   const colors = [];
   const regex = /#([0-9a-f]{6})([0-9a-f]{2})?/gi;
   let match;
   while ((match = regex.exec(content))) {
     colors.push({
       value: '#' + match[1],
       alpha: match[2] || '',
       range: { start: contentStart + match.index, end: contentStart + match.index + match[0].length }
     });
   }
   return colors;
 }

 function createImageResource(event, nameToken, prefixStack, suffixStack, seq) {
   const item = createBaseResource('image', 'dybg', nameToken, prefixStack, suffixStack, seq);
   item.params = [
     { label: '缩放', field: event.fields[0] },
     { label: '位置X', field: event.fields[1] },
     { label: '位置Y', field: event.fields[2] },
     { label: '活动量X', field: event.fields[3] },
     { label: '活动量Y', field: event.fields[4] }
   ];
   item.url = event.fields[5].value;
   item.urlRange = event.fields[5].range;
   item.value = item.url;
   item.range = event.range;
   item.line = event.line;
   return item;
 }

 function createSimpleResource(type, sourceKind, event, nameToken, prefixStack, suffixStack, seq) {
   const item = createBaseResource(type, sourceKind, nameToken, prefixStack, suffixStack, seq);
   item.value = event.value;
   item.url = event.value;
   item.valueRange = event.valueRange;
   item.urlRange = event.valueRange;
   item.range = event.range;
   item.line = event.line;
   return item;
 }

 function createBaseResource(type, sourceKind, nameToken, prefixStack, suffixStack, seq) {
   const segmentTokens = [];
   const prefixParts = prefixStack.map(function (token) {
     segmentTokens.push(token.id);
     return token.name;
   });
   const suffixTokens = suffixStack.slice().reverse();
   const suffixParts = suffixTokens.map(function (token) {
     segmentTokens.push(token.id);
     return token.name;
   });
   const hasName = Boolean(nameToken && nameToken.name);
   const name = hasName ? nameToken.name : UNCATEGORIZED;
   const parts = hasName ? prefixParts.concat([name], suffixParts) : [UNCATEGORIZED];
   const pathTokenIds = hasName ? prefixStack.map(function (token) { return token.id; }).concat([nameToken.id], suffixTokens.map(function (token) { return token.id; })) : [];
   return {
     id: 'r' + seq,
     type,
     sourceKind,
     name,
     nameTokenId: nameToken ? nameToken.id : '',
     pathParts: parts,
     pathTokenIds,
     pathKeys: hasName ? pathTokenIds.map(function (id, index) { return id || ('name:' + parts[index]); }) : [SYSTEM_UNCATEGORIZED_KEY],
     path: '\\' + parts.join('\\'),
     line: nameToken ? nameToken.line : 0,
     errors: []
   };
 }

 function uncategorizedPath(parts, keys) {
   return {
     pathParts: parts,
     pathTokenIds: [],
     pathKeys: keys || parts.map(function (part, index) { return index === 0 && part === UNCATEGORIZED ? SYSTEM_UNCATEGORIZED_KEY : 'name:' + part; }),
     path: '\\' + parts.join('\\')
   };
 }

 function nameFromText(value) {
   return String(value || '').replace(/\s+/g, ' ').trim();
 }

 function collectOrdinaryComments(bbcode) {
   const comments = [];
   const regex = /(\[comment\s+\/\/\s*)([^\]]*)(\])/gi;
   let match;
   while ((match = regex.exec(bbcode))) {
     const name = String(match[2] || '').trim();
     if (!name || name.startsWith('$')) continue;
     comments.push({ start: match.index, end: match.index + match[0].length, name });
   }
   return comments;
 }

 function lineRangeAt(lineStarts, pos, textLength) {
   const line = lineNumberAt(lineStarts, pos);
   const start = lineStarts[line - 1] || 0;
   const end = line < lineStarts.length ? lineStarts[line] : textLength;
   return { start, end };
 }

 function ordinaryCommentOnLine(comments, lineStart, lineEnd, beforePos) {
   let preceding = null;
   let firstOnLine = null;
   for (let i = 0; i < comments.length; i += 1) {
     const comment = comments[i];
     if (comment.start < lineStart || comment.start >= lineEnd) continue;
     if (!firstOnLine) firstOnLine = comment;
     if (comment.end <= beforePos) preceding = comment;
   }
   return (preceding || firstOnLine)?.name || '';
 }

 function ordinaryCommentInside(comments, innerStart, innerEnd) {
   for (let i = 0; i < comments.length; i += 1) {
     const comment = comments[i];
     if (comment.start >= innerStart && comment.end <= innerEnd) return comment.name;
   }
   return '';
 }

 function canonicalBbTagName(raw) {
   let name = String(raw || '').toLowerCase();
   if (/^img-?\d+$/.test(name)) return 'img';
   if (/^t[dh]\d+$/.test(name)) return name.slice(0, 2);
   return name;
 }

 function parseBbTagAt(bbcode, index) {
   if (bbcode[index] !== '[') return null;
   const close = bbcode.indexOf(']', index + 1);
   if (close < 0) return null;
   const nameMatch = /^(\/?)([a-zA-Z0-9_-]*)/.exec(bbcode.slice(index + 1, close));
   if (!nameMatch || !isBbcodeTagName(nameMatch[2])) return null;
   const closing = Boolean(nameMatch[1]);
   const name = canonicalBbTagName(nameMatch[2]);
   let skipTo = close + 1;
   if (!closing && (name === 'img' || name === 'code')) {
     const closeTag = '[/' + name + ']';
     const endTag = bbcode.toLowerCase().indexOf(closeTag, close + 1);
     if (endTag >= 0) skipTo = endTag + closeTag.length;
   }
   return { name, closing, skipTo };
 }

 function findUrlPairs(bbcode) {
   const pairs = [];
   const unpairedOpens = [];
   const stack = [];
   const regex = /\[(\/?)url(?:=([^\]]*))?\]/gi;
   let match;
   while ((match = regex.exec(bbcode))) {
     if (match[1]) {
       const open = stack.pop();
       if (!open) continue;
       const href = open[2];
       const hasHref = href != null;
       pairs.push({
         openStart: open.index,
         openEnd: open.index + open[0].length,
         closeStart: match.index,
         closeEnd: match.index + match[0].length,
         innerStart: open.index + open[0].length,
         innerEnd: match.index,
         href: hasHref ? href : null,
         hrefStart: hasHref ? open.index + 5 : -1,
         hrefEnd: hasHref ? open.index + 5 + href.length : -1
       });
     } else {
       stack.push({ index: match.index, 0: match[0], 2: match[2] });
     }
   }
   stack.forEach(function (open) { unpairedOpens.push(open); });
   return { pairs, unpairedOpens };
 }

 function collectFreeTextRuns(bbcode, skipRanges) {
   const runs = [];
   let index = 0;
   let runStart = -1;
   const flush = function (end) {
     if (runStart < 0) return;
     let start = runStart;
     let trimmedEnd = end;
     while (start < trimmedEnd && /\s/.test(bbcode[start])) start += 1;
     while (trimmedEnd > start && /\s/.test(bbcode[trimmedEnd - 1])) trimmedEnd -= 1;
     if (start < trimmedEnd && !overlapsIntervals(skipRanges, start, trimmedEnd)) {
       runs.push({ start, end: trimmedEnd, value: bbcode.slice(start, trimmedEnd) });
     }
     runStart = -1;
   };
   while (index < bbcode.length) {
     const tag = parseBbTagAt(bbcode, index);
     if (tag) {
       flush(index);
       index = tag.skipTo;
       continue;
     }
     if (runStart < 0) runStart = index;
     index += 1;
   }
   flush(bbcode.length);
   return runs;
 }

 function collectUncategorized(bbcode, consumed, resources, resourceSeq, lineStarts) {
   const ranges = mergeIntervals(consumed);
   let seq = resourceSeq;
   const ordinaryComments = collectOrdinaryComments(bbcode);
   const containedBy = function (start, end, left, right) { return start >= left && end <= right; };
   const { pairs, unpairedOpens } = findUrlPairs(bbcode);
   pairs.forEach(function (pair) { pair.named = overlapsIntervals(ranges, pair.openStart, pair.openEnd); });
   const uncatPairs = pairs.filter(function (pair) { return !pair.named; });
   uncatPairs.forEach(function (pair, index) {
     pair.blockKey = 'uncat-url:' + pair.openStart;
     pair.blockName = '\u94fe\u63a5' + (index + 1);
   });
   const ownerPair = function (start, end) {
     let best = null;
     uncatPairs.forEach(function (pair) {
       if (!containedBy(start, end, pair.innerStart, pair.innerEnd)) return;
       if (!best || pair.innerEnd - pair.innerStart < best.innerEnd - best.innerStart) best = pair;
     });
     return best;
   };
   const namedInnerSkip = mergeIntervals(pairs.filter(function (pair) { return pair.named; }).map(function (pair) { return { start: pair.innerStart, end: pair.innerEnd }; }));
   const pathFor = function (owner, item) {
     const slotName = item.name;
     if (owner) return { parts: [UNCATEGORIZED, owner.blockName, slotName], keys: [SYSTEM_UNCATEGORIZED_KEY, owner.blockKey, 'name:' + slotName] };
     return { parts: [UNCATEGORIZED, slotName, slotName], keys: [SYSTEM_UNCATEGORIZED_KEY, 'uncat-slot:' + item.start, 'name:' + slotName] };
   };
   const pending = [];
   const queueSlot = function (type, sourceKind, name, owner, start, end, value, valueStart, valueEnd, extra) {
     if (overlapsIntervals(ranges, start, end)) return;
     pending.push({ type, sourceKind, name, owner, start, end, value, valueStart, valueEnd, extra: extra || {} });
   };

   const imageCandidates = [];
   let match;
   const dybgTag = /dybg\s+([^;\]]*);([^;\]]*);([^;\]]*);([^;\]]*);([^;\]]*);([^\]\s]*)/gi;
   while ((match = dybgTag.exec(bbcode))) {
     const start = match.index;
     const end = match.index + match[0].length;
     if (overlapsIntervals(ranges, start, end)) continue;
     const fields = [];
     let searchAt = match.index + match[0].indexOf(match[1]);
     for (let i = 1; i <= 6; i += 1) {
       const value = match[i];
       const relStart = bbcode.indexOf(value, searchAt);
       const relEnd = relStart + value.length;
       fields.push({ value, range: { start: relStart, end: relEnd } });
       searchAt = relEnd + 1;
     }
     imageCandidates.push({
       sourceKind: 'dybg', start, end, value: fields[5].value, valueStart: fields[5].range.start, valueEnd: fields[5].range.end,
       extra: {
         params: [
           { label: '缩放', field: fields[0] },
           { label: '位置X', field: fields[1] },
           { label: '位置Y', field: fields[2] },
           { label: '活动量X', field: fields[3] },
           { label: '活动量Y', field: fields[4] }
         ]
       }
     });
   }
   const imgTag = /\[img[^\]]*\]([\s\S]*?)\[\/img\]/gi;
   while ((match = imgTag.exec(bbcode))) {
     const openEnd = match[0].indexOf(']') + 1;
     const start = match.index;
     const end = match.index + match[0].length;
     if (overlapsIntervals(ranges, start, end)) continue;
     const valueStart = start + openEnd;
     imageCandidates.push({ sourceKind: 'img', start, end, value: match[1], valueStart, valueEnd: valueStart + match[1].length, extra: {} });
   }
   eachStyleSrc(bbcode, function (item) {
     if (overlapsIntervals(ranges, item.start, item.end)) return;
     imageCandidates.push({ sourceKind: 'src', start: item.start, end: item.end, value: item.value, valueStart: item.valueStart, valueEnd: item.valueEnd, extra: {} });
   });

   uncatPairs.forEach(function (pair) {
     const innerHasImage = imageCandidates.some(function (image) { return containedBy(image.start, image.end, pair.innerStart, pair.innerEnd); });
     let value = pair.href;
     let valueStart = pair.hrefStart;
     let valueEnd = pair.hrefEnd;
     if (pair.href == null && !innerHasImage) {
       value = bbcode.slice(pair.innerStart, pair.innerEnd);
       valueStart = pair.innerStart;
       valueEnd = pair.innerEnd;
     } else if (pair.href == null) {
       value = '';
       valueStart = pair.innerStart;
       valueEnd = pair.innerStart;
     }
     queueSlot('url', 'url', '\u94fe\u63a5', pair, pair.openStart, pair.openEnd, value == null ? '' : value, valueStart < 0 ? pair.openStart + 5 : valueStart, valueEnd < 0 ? pair.openStart + 5 : valueEnd);
     pair.urlValueRange = { start: valueStart, end: valueEnd };
   });

   imageCandidates.forEach(function (image) {
     queueSlot('image', image.sourceKind, '\u56fe\u7247', ownerPair(image.start, image.end), image.start, image.end, image.value, image.valueStart, image.valueEnd, image.extra);
   });

   unpairedOpens.forEach(function (open) {
     if (open[2] == null) return;
     const start = open.index;
     const end = start + open[0].length;
     if (overlapsIntervals(ranges, start, end)) return;
     queueSlot('url', 'url', '\u94fe\u63a5', null, start, end, open[2], start + 5, start + 5 + open[2].length);
   });

   collectFreeTextRuns(bbcode, ranges).forEach(function (run) {
     if (overlapsIntervals(namedInnerSkip, run.start, run.end)) return;
     const owner = ownerPair(run.start, run.end);
     if (owner && owner.href == null && owner.urlValueRange && run.start >= owner.urlValueRange.start && run.end <= owner.urlValueRange.end) return;
     queueSlot('text', '\u6587\u672c', '\u6587\u672c', owner, run.start, run.end, run.value, run.start, run.end);
   });

   pending.forEach(function (item) {
     if (item.owner) return;
     const line = lineRangeAt(lineStarts, item.start, bbcode.length);
     const fromComment = ordinaryCommentOnLine(ordinaryComments, line.start, line.end, item.start);
     if (fromComment) {
       item.name = fromComment;
       item.namedFromComment = true;
     }
   });
   pending.filter(function (item) { return item.type === 'text' && !item.namedFromComment; }).forEach(function (item) {
     item.name = nameFromText(item.value) || '\u6587\u672c';
   });
   uncatPairs.forEach(function (pair, index) {
     const fromComment = ordinaryCommentInside(ordinaryComments, pair.innerStart, pair.innerEnd);
     const firstText = pending.filter(function (item) { return item.type === 'text' && item.owner === pair; }).sort(function (a, b) { return a.start - b.start; })[0];
     const fromText = firstText && nameFromText(firstText.value);
     pair.blockName = fromComment || fromText || ('\u94fe\u63a5' + (index + 1));
   });

   pending.sort(function (a, b) { return a.start - b.start || a.end - b.end; });
   pending.forEach(function (item) {
     if (overlapsIntervals(ranges, item.start, item.end)) return;
     const path = pathFor(item.owner, item);
     const resource = {
       id: 'r' + seq++,
       type: item.type,
       sourceKind: item.sourceKind,
       name: item.name,
       pathParts: path.parts,
       line: lineNumberAt(lineStarts, item.start),
       value: item.value,
       url: item.type === 'image' || item.type === 'url' ? item.value : undefined,
       valueRange: { start: item.valueStart, end: item.valueEnd },
       urlRange: item.type === 'image' || item.type === 'url' ? { start: item.valueStart, end: item.valueEnd } : undefined,
       range: { start: item.start, end: item.end },
       errors: [],
       ...item.extra
     };
     Object.assign(resource, uncategorizedPath(path.parts, path.keys));
     resources.push(resource);
     ranges.splice(0, ranges.length, ...mergeIntervals(ranges.concat(resource.range)));
   });
 }

 function applyImageDefaults(declarations, resources, errors) {
  const byName = Object.create(null);
  declarations.forEach(function (declaration) {
    const previous = byName[declaration.name];
    if (previous) {
      previous.shadowedByTokenId = declaration.id;
      declaration.shadowsTokenId = previous.id;
      const diagnostic = makeError('图片默认声明被后续声明覆盖：' + declaration.name, previous);
      diagnostic.severity = 'warning';
      diagnostic.code = 'shadowed-default';
      errors.push(diagnostic);
    }
    byName[declaration.name] = declaration;
  });
  resources.forEach(function(item){
    if(item.type!=='image') return;
    const name=item.pathParts[item.pathParts.length-1];
    const declaration=byName[name];
    if(declaration){item.defaultUrl=declaration.defaultValue;item.defaultDeclarationTokenId=declaration.id}
  });
 } function makeError(message, token) {
   return {
     id: 'e' + token.id,
     message,
     line: token.line,
     pathParts: [UNCATEGORIZED],
     path: '\\' + UNCATEGORIZED,
     from: (token.fullRange || token.nameRange || token.range).start,
     to: (token.fullRange || token.nameRange || token.range).end,
     severity: 'error'
   };
 }


function logicalHash(value) { return hashText(String(value)).split(':')[0]; }
function rangeCopy(range) { return range ? {start: range.start, end: range.end} : null; }
function sourceFromResource(resource, snapshot, nameTokenId, tokensById) {
 const resourceView={...resource};
 const nameToken=nameTokenId&&tokensById[nameTokenId];
 const pairedNameTokenId=nameToken?.pairedTokenId||'';
 const pairedNameToken=pairedNameTokenId&&tokensById[pairedNameTokenId];
 return {
  ...resource,
  resource: resourceView,
  id: resource.id,
  sourceKind: resource.sourceKind,
  range: rangeCopy(resource.range),
  valueRange: rangeCopy(resource.valueRange || resource.urlRange),
  line: resource.line,
  value: resource.value ?? resource.url ?? '',
  nameTokenId: nameToken?.id||'',
  pairedNameTokenId,
  nameToken: nameToken ? {id:nameToken.id, mode:nameToken.mode, name:nameToken.name, hiddenInSimpleMode:Boolean(nameToken.hiddenInSimpleMode), range:rangeCopy(nameToken.range), nameRange:rangeCopy(nameToken.nameRange), line:nameToken.line} : null,
  pairedNameToken: pairedNameToken ? {id:pairedNameToken.id, mode:pairedNameToken.mode, name:pairedNameToken.name, hiddenInSimpleMode:Boolean(pairedNameToken.hiddenInSimpleMode), range:rangeCopy(pairedNameToken.range), nameRange:rangeCopy(pairedNameToken.nameRange), line:pairedNameToken.line} : null,
  contentFingerprint: hashText(snapshot.slice(resource.range.start, resource.range.end))
 };
}
function makeBlock(parent, name, logicalPath, options={}) {
 const logicalId = options.logicalId || (options.virtual ? SYSTEM_UNCATEGORIZED_KEY : 'block:' + logicalHash(logicalPath.join('\u001f')));
 return {kind:'Block', logicalId, stableId:logicalId, name, logicalPath, parentId:parent?.logicalId || null, virtual:Boolean(options.virtual), sourceOccurrences:[], blocks:[], slots:[], styleBlocks:[], childMap:new Map()};
}
function ensureBlock(root, parts, tokenIds, tokensById, pathKeys) {
 let parent=root;
 for(let index=0;index<parts.length;index+=1){
  const name=parts[index]; const virtual=parent===root&&name===UNCATEGORIZED;
  const key=virtual?SYSTEM_UNCATEGORIZED_KEY:(pathKeys&&pathKeys[index]||('name:'+name));
  let block=parent.childMap.get(key);
  if(!block){block=makeBlock(parent,name,parent.logicalPath.concat(name),{virtual,logicalId:!virtual&&pathKeys&&pathKeys[index]&&/^uncat-/.test(String(pathKeys[index]))?'block:'+pathKeys[index]:undefined});parent.childMap.set(key,block);parent.blocks.push(block)}
  const tokenId=tokenIds[index]; const token=tokenId&&tokensById[tokenId];
  if(token&&!block.sourceOccurrences.some(item=>item.tokenId===token.id)) block.sourceOccurrences.push({tokenId:token.id, pairedTokenId:token.pairedTokenId||'', hiddenInSimpleMode:Boolean(token.hiddenInSimpleMode), range:rangeCopy(token.range), nameRange:rangeCopy(token.nameRange), line:token.line});
  parent=block;
 }
 return parent;
}
function deriveValueState(value, defaultValue) {
 if(value===''||value==null) return 'disabled';
 if(defaultValue!==undefined&&value===defaultValue) return 'default';
 return 'manual';
}
function diagnosticForDuplicate(slot, conflict, index) {
 const source=conflict.source;
 return {id:'duplicate-slot:'+logicalHash(slot.logicalId+':'+index+':'+source.range.start),code:'duplicate-slot',message:'重复 Slot：'+slot.path+'（未合并、未覆盖）',line:source.line,pathParts:source.pathParts.slice(),path:source.path,from:source.range.start,to:source.range.end,severity:'error',slotId:slot.logicalId,conflictSource:source};
}
function stripMaps(block){delete block.childMap;block.blocks.forEach(stripMaps)}

export function buildBannerModel(bbcode) {
 const snapshot=String(bbcode??'');
 const legacy=parseLegacyCatalog(snapshot);
 const root=makeBlock(null,'',[]);
 root.logicalId='banner:root'; root.stableId=root.logicalId;
 const slots=[]; const styleBlocks=[]; const diagnostics=legacy.errors.slice(); const slotByKey=new Map();
 try { postListDomain.validateListSettings(snapshot); } catch(error) {
  const token=Object.values(legacy.tokensById).find(token=>token.mode==='postList');
  if(token) diagnostics.push({...makeError(error.message,token),code:'post-list-config'});
 }
 legacy.resources.forEach(resource=>{
  const named=resource.pathKeys?.[0]!==SYSTEM_UNCATEGORIZED_KEY;
  const nameIndex=named?resource.pathTokenIds.indexOf(resource.nameTokenId):-1;
  const isStyle=resource.type==='attr';
  const displayName=named?(isStyle?resource.pathParts[nameIndex]:resource.pathParts.at(-1)):resource.name;
  const parentParts=named?(isStyle?resource.pathParts.filter(function(_,index){return index!==nameIndex}):resource.pathParts.slice(0,-1)):(resource.pathParts.slice(0,-1).length?resource.pathParts.slice(0,-1):[UNCATEGORIZED]);
  const parentTokenIds=named?(isStyle?resource.pathTokenIds.filter(function(_,index){return index!==nameIndex}):resource.pathTokenIds.slice(0,-1)):[];
  const parentKeys=named?null:(resource.pathKeys||[]).slice(0,parentParts.length);
  const block=ensureBlock(root,parentParts,parentTokenIds,legacy.tokensById,parentKeys);
  const sourceNameTokenId=named?(isStyle?resource.nameTokenId:resource.pathTokenIds.at(-1)):'';
  if(isStyle){
   const logicalKey=block.logicalPath.join('\u001f')+'\u001fstyle\u001f'+displayName;
   const styleSource=sourceFromResource(resource,snapshot,sourceNameTokenId,legacy.tokensById); const styleBlock={kind:'StyleBlock',logicalId:'style:'+logicalHash(logicalKey),stableId:'style:'+logicalHash(logicalKey),name:displayName,parentId:block.logicalId,logicalPath:block.logicalPath.concat(displayName),path:resource.path,source:styleSource,hiddenInSimpleMode:Boolean(styleSource.nameToken?.hiddenInSimpleMode || styleSource.pairedNameToken?.hiddenInSimpleMode),attributes:resource.attributes||[],fields:resource.fields||[],valueState:deriveValueState(resource.value)};
   styleBlocks.push(styleBlock);block.styleBlocks.push(styleBlock);resource.modelKind='StyleBlock';resource.modelId=styleBlock.logicalId;return;
  }
  const anonymous=!named;
  const logicalName=anonymous?resource.sourceKind+':'+resource.range.start:displayName;
  const logicalKey=block.logicalPath.join('\u001f')+'\u001f'+resource.type+'\u001f'+logicalName;
  const source=sourceFromResource(resource,snapshot,sourceNameTokenId,legacy.tokensById);
  const hiddenInSimpleMode=Boolean(source.nameToken?.hiddenInSimpleMode || source.pairedNameToken?.hiddenInSimpleMode);
  let slot=slotByKey.get(logicalKey);
  if(!slot){
   const logicalId='slot:'+logicalHash(logicalKey);
   slot={kind:'Slot',logicalId,stableId:logicalId,name:displayName,type:resource.type,parentId:block.logicalId,logicalPath:block.logicalPath.concat(displayName),path:resource.path,source,conflicts:[],hiddenInSimpleMode,defaultValue:resource.defaultUrl,valueState:deriveValueState(resource.value??resource.url,resource.defaultUrl)};
   slotByKey.set(logicalKey,slot);slots.push(slot);block.slots.push(slot);
  } else {
   const conflict={source};slot.conflicts.push(conflict);diagnostics.push(diagnosticForDuplicate(slot,conflict,slot.conflicts.length));
  }
 });
 const defaultDeclarations=legacy.defaultDeclarations||[]; const mediaPostDeclarations=legacy.mediaPostDeclarations||[];
 stripMaps(root);
 return {kind:'BannerModel',logicalId:'banner:root',generation:legacy.generation,snapshot,range:{start:0,end:snapshot.length},rootBlock:root,blocks:collectBlocks(root),slots,styleBlocks,defaultDeclarations,mediaPostDeclarations,defaultMediaPostUrl:legacy.defaultMediaPostUrl||'',diagnostics,tokensById:legacy.tokensById};
}
function collectBlocks(root){const result=[];const visit=block=>{block.blocks.forEach(child=>{result.push(child);visit(child)})};visit(root);return result}

export function sliceModelRange(model,range){if(!model||model.generation!==hashText(model.snapshot))throw new Error('BannerModel generation 已过期');if(!range||!Number.isInteger(range.start)||!Number.isInteger(range.end)||range.start<0||range.start>range.end||range.end>model.snapshot.length)throw new RangeError('无效 range');return model.snapshot.slice(range.start,range.end)}
