const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

let buildBannerModel,comparePresentationItems,deriveResourceBindings,projectResourcePresentation;
test.before(async()=>{
 const [model,view]=await Promise.all([
  import(pathToFileURL(path.resolve('src/banner-model.js')).href),
  import(pathToFileURL(path.resolve('src/banner-model-view.js')).href)
 ]);
 buildBannerModel=model.buildBannerModel;
 comparePresentationItems=view.comparePresentationItems;
 deriveResourceBindings=view.deriveResourceBindings;
 projectResourcePresentation=view.projectResourcePresentation;
});

function binding(text,sourceKind){return deriveResourceBindings(buildBannerModel(text)).find(item=>item.sourceKind===sourceKind)}
function assertRange(text,range,expected){assert.ok(range&&Number.isInteger(range.start)&&Number.isInteger(range.end));assert.equal(text.slice(range.start,range.end),expected)}
function assertCardBase(item,type,sourceKind){assert.equal(item.type,type);assert.equal(item.sourceKind,sourceKind);assert.equal(typeof item.path,'string');assert.ok(Array.isArray(item.pathParts));assert.ok(Array.isArray(item.errors));assert.ok(item.range);assert.equal(typeof item.stableId,'string');assert.equal(typeof item.contentFingerprint,'string')}

test('dybg binding keeps image parameters and edit ranges',()=>{
 const text='[comment // $image][style dybg 1;2;3;4;5;./image.webp]'; const item=binding(text,'dybg');
 assertCardBase(item,'image','dybg'); assert.equal(item.url,'./image.webp'); assert.equal(item.value,'./image.webp'); assertRange(text,item.urlRange,'./image.webp');
 assert.equal(item.params.length,5); ['1','2','3','4','5'].forEach((value,index)=>assertRange(text,item.params[index].field.range,value));
 assert.equal(item.urlRange.start,item.modelSource.resource.urlRange.start);
});

test('img binding keeps resource urlRange without source override',()=>{
 const text='[comment // $image][img]image.png[/img]'; const item=binding(text,'img');
 assertCardBase(item,'image','img'); assert.equal(item.url,'image.png'); assertRange(text,item.urlRange,'image.png'); assertRange(text,item.valueRange,'image.png');
 assert.notStrictEqual(item,item.modelSource.resource); assert.strictEqual(item.urlRange,item.modelSource.resource.urlRange);
});

test('src binding keeps only the src value as urlRange',()=>{
 const text='[comment // $image][style width 10.7 height 3.2 src ./portrait.png]'; const item=binding(text,'src');
 assertCardBase(item,'image','src'); assert.equal(item.url,'./portrait.png'); assertRange(text,item.urlRange,'./portrait.png'); assertRange(text,item.valueRange,'./portrait.png');
 assert.strictEqual(item.urlRange,item.modelSource.resource.urlRange);
});

test('empty src binding stays an image slot with a zero-width urlRange',()=>{
 const text='[comment // $image][style width 10.7 height 3.2 src ]'; const item=binding(text,'src');
 assertCardBase(item,'image','src'); assert.equal(item.url,''); assert.equal(item.urlRange.start,item.urlRange.end);
 assert.equal(text.slice(0,item.urlRange.start)+'./restored.png'+text.slice(item.urlRange.end),'[comment // $image][style width 10.7 height 3.2 src ./restored.png]');
});

test('url binding keeps link value and editable range',()=>{
 const text='[comment // $link][url=https://example.test/a]'; const item=binding(text,'url');
 assertCardBase(item,'url','url'); assert.equal(item.value,'https://example.test/a'); assertRange(text,item.valueRange,'https://example.test/a');
});

test('text binding keeps body and style field ranges',()=>{
 const text='[style color #112233 font 1.5][comment // $text!\u6587\u672c]body[/style]'; const item=binding(text,'\u6587\u672c');
 assertCardBase(item,'text','\u6587\u672c'); assert.equal(item.value,'body'); assertRange(text,item.valueRange,'body'); assert.equal(item.textStyles.length,2);
 assertRange(text,item.textStyles[0].range,'#112233'); assert.equal(item.textStyles[0].kind,'color'); assertRange(text,item.textStyles[1].range,'1.5');
});

test('StyleBlock binding keeps attr value, fields and ranges',()=>{
 const text='[comment // $style!\u5c5e\u6027][style background #112233 width 80]'; const item=binding(text,'\u5c5e\u6027');
 assertCardBase(item,'attr','\u5c5e\u6027'); assert.deepEqual(item.logicalPath,['style']); assert.equal(item.modelKind,'StyleBlock'); assertRange(text,item.valueRange,'style background #112233 width 80');
 assert.equal(item.value,'style background #112233 width 80'); assert.equal(item.fields.length,2); assertRange(text,item.fields[0].range,'#112233');
 assert.equal(item.fields[0].kind,'color'); assertRange(text,item.fields[1].range,'80');
});

test('duplicate conflict derives a complete card from conflict source resource',()=>{
 const text='[comment // $A][img]one.png[/img]\n[comment // $A][img]two.png[/img]'; const items=deriveResourceBindings(buildBannerModel(text));
 assert.equal(items.length,2); const conflict=items.find(item=>item.isConflict); assertCardBase(conflict,'image','img'); assert.equal(conflict.url,'two.png');
 assertRange(text,conflict.urlRange,'two.png'); assert.match(conflict.stableId,/:conflict:1$/); assert.equal(conflict.modelSource.resource.url,'two.png');
});

test('ordinary colors use six digits while drop shadows preserve alpha',()=>{const text='[comment // $style!属性][style color #a0ccff filter-drop-shadow #000000DD;1;2;3]';const item=binding(text,'属性');const color=item.fields.find(field=>field.label==='文字颜色'),shadow=item.fields.find(field=>field.label==='阴影颜色');assert.equal(color.kind,'color');assertRange(text,color.range,'#a0ccff');assert.equal(shadow.kind,'color-alpha');assertRange(text,shadow.range,'#000000DD')});

test('bindings expose Slot and StyleBlock valueState',()=>{const slot=binding('[comment // $A][img][/img]','img'),style=binding('[comment // $style!属性][style color red]','属性');assert.equal(slot.valueState,'disabled');assert.equal(style.valueState,'manual');});


function project(text) {
 const model=buildBannerModel(text),bindings=deriveResourceBindings(model);
 return {model,bindings,...projectResourcePresentation(model,bindings)};
}
function projectedBySource(text,sourceKind) {
 const result=project(text);
 return Array.from(result.resourceByStableId.values()).find(item=>item.sourceKind===sourceKind);
}

test('suffix projection makes model names authoritative over raw resource names',()=>{
 const text='[comment // $悬停效果++][comment // $icon-01][style dybg 1;2;3;4;5;value][comment // $悬停效果--]';
 const item=projectedBySource(text,'dybg');
 assert.equal(item.name,'icon-01');
 assert.equal(item.leafName,'悬停效果');
 assert.equal(item.parentName,'icon-01');
 assert.deepEqual(item.logicalPath,['icon-01','悬停效果']);
 assert.deepEqual(item.ancestorNames,['icon-01']);
 assert.equal(item.leafRenameDescriptor.kind,'Slot');
 assert.equal(item.leafRenameDescriptor.tokenIds.length,2);
 assert.equal(item.parentRenameDescriptor.kind,'Block');
 assert.equal(item.parentRenameDescriptor.tokenIds.length,1);
 assert.equal(item.parentIsSystemUncategorized,false);
 assert.equal(item.value,'value');
 assertRange(text,item.urlRange,'value');
});

test('nested suffix projection exposes immediate parent and final leaf',()=>{
 const text='[comment // $外层++][comment // $内层++][comment // $raw-name][url=value][comment // $内层--][comment // $外层--]';
 const item=projectedBySource(text,'url');
 assert.equal(item.name,'raw-name');
 assert.equal(item.leafName,'外层');
 assert.equal(item.parentName,'内层');
 assert.deepEqual(item.logicalPath,['raw-name','内层','外层']);
 assert.deepEqual(item.ancestorNames,['raw-name','内层']);
 assert.deepEqual(item.parentRenameDescriptor.logicalPath,['raw-name','内层']);
});

test('StyleBlock projection keeps its leaf and suffix parent descriptors distinct',()=>{
 const text='[comment // $++组][comment // $尾++][comment // $全局!属性][style color #ffffff][comment // $尾--][comment // $--组]';
 const item=projectedBySource(text,'属性');
 assert.equal(item.modelKind,'StyleBlock');
 assert.equal(item.leafName,'全局');
 assert.equal(item.parentName,'尾');
 assert.deepEqual(item.logicalPath,['组','尾','全局']);
 assert.equal(item.leafRenameDescriptor.kind,'StyleBlock');
 assert.equal(item.parentRenameDescriptor.kind,'Block');
 assertRange(text,item.fields[0].range,'#ffffff');
});

test('duplicate conflicts remain individually indexed with identical presentation',()=>{
 const text='[comment // $A][img]one.png[/img]\n[comment // $A][img]two.png[/img]';
 const result=project(text),items=Array.from(result.resourceByStableId.values());
 assert.equal(items.length,2);
 assert.equal(new Set(items.map(item=>item.stableId)).size,2);
 assert.deepEqual(items.map(item=>item.leafName),['A','A']);
 assert.deepEqual(items.map(item=>item.parentName),['','']);
 assert.deepEqual(items.map(item=>item.url),['one.png','two.png']);
 assert.deepEqual(items.map(item=>item.firstSourceOffset),[0,text.indexOf('\n')+1]);
 assert.ok(items.every(item=>item.firstSourceOffset < item.range.start));
 assert.deepEqual(items.map(item=>item.sourceOrder),[0,1]);
 assert.strictEqual(result.resourceByStableId.get(items[1].stableId),items[1]);
});

test('default presentation order mixes sibling node kinds by first source appearance',()=>{
 const text=[
  '[comment // $first][img]a[/img]',
  '[comment // $++group][comment // $inside][url=u][comment // $--group]',
  '[comment // $text!文本]hello',
  '[comment // $attrs!属性][style color red]'
 ].join('\n');
 const result=project(text),children=result.tree.children;
 assert.deepEqual(children.map(item=>item.name),['first','group','text','attrs','未分类']);
 assert.deepEqual(children.slice(0,-1).map(item=>item.isLeaf ? item.renameDescriptor.kind : 'Block'),['Slot','Block','Slot','StyleBlock']);
 assert.deepEqual(children.slice(0,-1).map(item=>item.firstSourceOffset),[0,32,102,129]);
 assert.equal(children.at(-1).isSystemUncategorized,true);
 assert.equal(children.at(-1).firstSourceOffset,123,'the uncategorized group keeps its real descendant position even though it is pinned last');
});

test('default presentation order is local to each parent',()=>{
 const text=[
  '[comment // $++parent]',
  '[comment // $image][img]a[/img]',
  '[comment // $++nested][comment // $link][url=u][comment // $--nested]',
  '[comment // $attrs!属性][style color red]',
  '[comment // $--parent]'
 ].join('\n');
 const parent=project(text).tree.children[0];
 assert.equal(parent.name,'parent');
 assert.deepEqual(parent.children.map(item=>item.name),['image','nested','attrs']);
 assert.deepEqual(parent.children.map(item=>item.isLeaf ? item.renameDescriptor.kind : 'Block'),['Slot','Block','StyleBlock']);
 assert.deepEqual(parent.children.map(item=>item.firstSourceOffset),[23,55,125]);
 assert.deepEqual(parent.children[1].children.map(item=>item.name),['link']);
});

test('repeated blocks use their first declaration as source order',()=>{
 const text='[comment // $++repeat][comment // $one][img]1[/img][comment // $--repeat]\n[comment // $other][img]o[/img]\n[comment // $++repeat][comment // $two][img]2[/img][comment // $--repeat]';
 const children=project(text).tree.children;
 assert.deepEqual(children.map(item=>item.name),['repeat','other']);
 assert.equal(children[0].firstSourceOffset,0);
});

test('presentation comparators pin uncategorized last in every sort mode',()=>{
 const items=[
  {key:'z',name:'Z10',firstSourceOffset:0,sourceOrder:0},
  {key:'a',name:'A2',firstSourceOffset:10,sourceOrder:1},
  {key:'uncategorized',name:'未分类',firstSourceOffset:5,sourceOrder:2,isSystemUncategorized:true}
 ];
 assert.deepEqual(items.slice().sort((a,b)=>comparePresentationItems(a,b,'default')).map(item=>item.key),['z','a','uncategorized']);
 assert.deepEqual(items.slice().sort((a,b)=>comparePresentationItems(a,b,'name-asc')).map(item=>item.key),['a','z','uncategorized']);
 assert.deepEqual(items.slice().sort((a,b)=>comparePresentationItems(a,b,'name-desc')).map(item=>item.key),['z','a','uncategorized']);
 const internal=items.slice(0,2);
 assert.deepEqual(internal.slice().sort((a,b)=>comparePresentationItems(a,b,'default')).map(item=>item.key),['z','a']);
 assert.deepEqual(internal.slice().sort((a,b)=>comparePresentationItems(a,b,'name-asc')).map(item=>item.key),['a','z']);
 const resources=[
  {stableId:'raw-a',name:'A',leafName:'Z',firstSourceOffset:0,sourceOrder:0},
  {stableId:'raw-z',name:'Z',leafName:'A',firstSourceOffset:1,sourceOrder:1}
 ];
 assert.deepEqual(resources.sort((a,b)=>comparePresentationItems(a,b,'name-asc')).map(item=>item.stableId),['raw-z','raw-a']);
});

test('uncategorized projection is explicit and unrenameable',()=>{
 const item=projectedBySource('[img]x[/img]','img');
 assert.equal(item.leafName,'图片');
 assert.equal(item.parentName,'图片');
 assert.equal(item.parentIsSystemUncategorized,true);
 assert.equal(item.parentRenameDescriptor,null);
 assert.deepEqual(item.leafRenameDescriptor.tokenIds,[]);
 assert.deepEqual(item.logicalPath,['未分类','图片','图片']);
});

test('uncategorized ordinary comments become display names without rename tokens',()=>{
 const image=projectedBySource('[comment // 图标][img]x[/img]','img');
 assert.equal(image.leafName,'图标');
 assert.equal(image.parentName,'图标');
 assert.equal(image.parentRenameDescriptor,null);
 assert.deepEqual(image.leafRenameDescriptor.tokenIds,[]);
 assert.deepEqual(image.logicalPath,['未分类','图标','图标']);
 const result=project('[url=https://example.test][comment // 入口]进入[/url]');
 const url=Array.from(result.resourceByStableId.values()).find(item=>item.type==='url');
 assert.equal(url.parentName,'入口');
 assert.equal(url.leafName,'链接');
 assert.deepEqual(url.logicalPath,['未分类','入口','链接']);
 assert.equal(url.parentRenameDescriptor,null);
});

test('uncategorized url wrap projects as an unrenameable child block',()=>{
 const result=project('[url=https://example.test][img]icon.png[/img]进入[/url]');
 const items=Array.from(result.resourceByStableId.values());
 const url=items.find(item=>item.type==='url');
 const image=items.find(item=>item.type==='image');
 const text=items.find(item=>item.type==='text');
 assert.equal(url.parentName,'进入'); assert.equal(url.leafName,'链接');
 assert.equal(image.parentName,'进入'); assert.equal(image.leafName,'图片');
 assert.equal(text.parentName,'进入'); assert.equal(text.leafName,'进入');
 assert.equal(url.parentIsSystemUncategorized,true);
 assert.equal(url.parentRenameDescriptor,null);
 assert.deepEqual(url.logicalPath,['未分类','进入','链接']);
});

test('named blocks project TX-01 and icon-01 suffix resources correctly',()=>{
 const text='[comment // $++菜单][comment // $++icon-01][comment // $悬停效果][img]icon.webp[/img][comment // $--icon-01][comment // $++TX-01][comment // $悬停效果][img]tx.webp[/img][comment // $--TX-01][comment // $--菜单]';
 const result=project(text),items=Array.from(result.resourceByStableId.values());
 const icon=items.find(item=>item.type==='image'&&item.parentName==='icon-01'&&item.leafName==='悬停效果');
 const tx=items.find(item=>item.type==='image'&&item.parentName==='TX-01'&&item.leafName==='悬停效果');
 assert.ok(icon,'missing icon-01 projected image');
 assert.ok(tx,'missing TX-01 projected image');
 assert.deepEqual(icon.logicalPath.slice(-2),['icon-01','悬停效果']);
 assert.deepEqual(tx.logicalPath.slice(-2),['TX-01','悬停效果']);
});
