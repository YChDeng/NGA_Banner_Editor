const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

let model,guards,createTextHistory;
test.before(async()=>{
 [model,guards,{createTextHistory}]=await Promise.all([
  import(pathToFileURL(path.resolve('src/banner-model.js')).href),
  import(pathToFileURL(path.resolve('src/catalog-guards.js')).href),
  import(pathToFileURL(path.resolve('src/editor-transaction.js')).href)
 ]);
});

function harness(text){
 const history=createTextHistory(text);
 return {history,get text(){return history.text},dispatch(replacements,generation){
  const checked=guards.validateReplacements(history.text,generation,replacements);
  assert.equal(checked.ok,true,checked.reason);
  history.execute(checked.replacements);
  return checked;
 }};
}
function renameReplacement(token,value){return {start:token.nameRange.start,end:token.nameRange.end,value,expected:token.name}}
function blockAt(m,pathParts){return m.blocks.find(block=>JSON.stringify(block.logicalPath)===JSON.stringify(pathParts))}

test('Block 多来源名称真实批量写回并单步 undo',()=>{
 const original='[comment // $++组][comment // $A][img]one[/img][comment // $--组]\n[comment // $++组][comment // $B][url=two][comment // $--组]';
 const initial=model.buildBannerModel(original); const block=blockAt(initial,['组']);
 assert.equal(block.sourceOccurrences.length,2);
 const tokenIds=new Set();
 block.sourceOccurrences.forEach(source=>{tokenIds.add(source.tokenId);tokenIds.add(source.pairedTokenId)});
 const replacements=Array.from(tokenIds,id=>renameReplacement(initial.tokensById[id],'新组'));
 const editor=harness(original); const checked=editor.dispatch(replacements,initial.generation);
 assert.ok(checked.replacements.every((item,index,list)=>index===0||list[index-1].start>=item.start),'guard 保持降序 changes');
 const renamed=model.buildBannerModel(editor.text); const renamedBlock=blockAt(renamed,['新组']);
 assert.equal(renamedBlock.sourceOccurrences.length,2);
 assert.equal(renamed.blocks.some(item=>item.name==='组'),false);
 assert.ok(editor.text.includes('$++'+renamedBlock.name)); assert.equal(editor.text.includes('++'+renamedBlock.name) && !editor.text.includes('$++'+renamedBlock.name),false);
 assert.equal(editor.history.undo(),true); assert.equal(editor.text,original);
 const restored=model.buildBannerModel(editor.text); assert.equal(blockAt(restored,['组']).sourceOccurrences.length,2);
});

test('suffix Slot open/close token 原子重命名并保持路径',()=>{
 const original='[comment // $++甲][comment // $乙++][comment // $图][img]x[/img][comment // $乙--][comment // $--甲]';
 const initial=model.buildBannerModel(original); const slot=initial.slots[0];
 const ids=[slot.source.nameTokenId,slot.source.pairedNameTokenId];
 const replacements=ids.map(id=>renameReplacement(initial.tokensById[id],'新乙'));
 const editor=harness(original); editor.dispatch(replacements,initial.generation);
 const renamed=model.buildBannerModel(editor.text);
 assert.deepEqual(renamed.blocks.map(item=>item.logicalPath),[['甲'],['甲','图']]);
 assert.deepEqual(renamed.slots[0].logicalPath,['甲','图','新乙']);
 assert.equal(renamed.slots[0].source.nameToken.name,'新乙');
 assert.equal(renamed.slots[0].source.pairedNameToken.name,'新乙');
 assert.equal(editor.history.undo(),true); assert.equal(editor.text,original);
});

test('StyleBlock 名称通过当前 token 原子写回',()=>{
 const original='[comment // $++组][comment // $样式!属性][style color red][comment // $--组]';
 const initial=model.buildBannerModel(original); const style=initial.styleBlocks[0];
 assert.deepEqual(style.logicalPath,['组','样式']);
 const editor=harness(original); editor.dispatch([style.source.nameTokenId,style.source.pairedNameTokenId].filter(Boolean).map(id=>renameReplacement(initial.tokensById[id],'新样式')),initial.generation);
 const renamed=model.buildBannerModel(editor.text); assert.deepEqual(renamed.styleBlocks[0].logicalPath,['组','新样式']); assert.equal(renamed.styleBlocks[0].source.nameToken.name,'新样式');
});

test('style src 只替换 urlRange，保留其余 style 属性',()=>{
 const original='[comment // $立绘][style width 10.7 height 3.2 src ./old.png]';
 const initial=model.buildBannerModel(original); const slot=initial.slots[0];
 assert.equal(slot.source.sourceKind,'src');
 const editor=harness(original);
 editor.dispatch([{start:slot.source.urlRange.start,end:slot.source.urlRange.end,value:'./new.png',expected:'./old.png'}],initial.generation);
 assert.equal(editor.text,'[comment // $立绘][style width 10.7 height 3.2 src ./new.png]');
 const updated=model.buildBannerModel(editor.text);
 assert.equal(updated.slots[0].source.value,'./new.png');
 assert.equal(updated.slots[0].source.sourceKind,'src');
});

test('清空 style src 后插槽仍在，写回只填 src 值',()=>{
 const original='[comment // $立绘][style width 10.7 height 3.2 src ./old.png]';
 const initial=model.buildBannerModel(original); const slot=initial.slots[0];
 const editor=harness(original);
 editor.dispatch([{start:slot.source.urlRange.start,end:slot.source.urlRange.end,value:'',expected:'./old.png'}],initial.generation);
 assert.equal(editor.text,'[comment // $立绘][style width 10.7 height 3.2 src ]');
 const cleared=model.buildBannerModel(editor.text);
 assert.equal(cleared.slots.length,1);
 assert.equal(cleared.slots[0].source.sourceKind,'src');
 assert.equal(cleared.slots[0].source.value,'');
 assert.equal(cleared.slots[0].source.urlRange.start,cleared.slots[0].source.urlRange.end);
 editor.dispatch([{start:cleared.slots[0].source.urlRange.start,end:cleared.slots[0].source.urlRange.end,value:'./new.png',expected:''}],cleared.generation);
 assert.equal(editor.text,'[comment // $立绘][style width 10.7 height 3.2 src ./new.png]');
});

test('清空位于属性中间的 style src 后仍可填回',()=>{
 const original='[comment // $立绘][style src ./old.png width 10 height 3]';
 const initial=model.buildBannerModel(original);
 const editor=harness(original);
 editor.dispatch([{start:initial.slots[0].source.urlRange.start,end:initial.slots[0].source.urlRange.end,value:'',expected:'./old.png'}],initial.generation);
 assert.equal(editor.text,'[comment // $立绘][style src  width 10 height 3]');
 const cleared=model.buildBannerModel(editor.text);
 assert.equal(cleared.slots[0].source.value,'');
 editor.dispatch([{start:cleared.slots[0].source.urlRange.start,end:cleared.slots[0].source.urlRange.end,value:'./new.png',expected:''}],cleared.generation);
 assert.equal(editor.text,'[comment // $立绘][style src ./new.png width 10 height 3]');
});

test('图片 Slot clear/default 使用真实 valueRange 并支持 undo redo',()=>{
 const defaultUrl='./default.webp';
 const original='[comment // $#图!图片 = '+defaultUrl+']\n[comment // $图][img]manual.webp[/img]';
 const initial=model.buildBannerModel(original); const slot=initial.slots[0]; const range=slot.source.valueRange;
 assert.equal(model.sliceModelRange(initial,range),'manual.webp'); assert.equal(slot.valueState,'manual');
 const editor=harness(original);
 editor.dispatch([{start:range.start,end:range.end,value:'',expected:'manual.webp'}],initial.generation);
 const cleared=model.buildBannerModel(editor.text); assert.equal(cleared.slots[0].source.value,''); assert.equal(cleared.slots[0].valueState,'disabled');
 assert.equal(editor.history.undo(),true); assert.equal(editor.text,original);
 const restored=model.buildBannerModel(editor.text); assert.equal(restored.slots[0].valueState,'manual');
 const restoredRange=restored.slots[0].source.valueRange;
 editor.dispatch([{start:restoredRange.start,end:restoredRange.end,value:defaultUrl,expected:'manual.webp'}],restored.generation);
 const defaulted=model.buildBannerModel(editor.text); assert.equal(defaulted.slots[0].source.value,defaultUrl); assert.equal(defaulted.slots[0].valueState,'default');
 assert.equal(editor.history.undo(),true); assert.equal(editor.text,original);
 assert.equal(editor.history.redo(),true); assert.equal(model.buildBannerModel(editor.text).slots[0].valueState,'default');
});
