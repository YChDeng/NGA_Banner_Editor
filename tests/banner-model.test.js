const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

let model;
test.before(async()=>{model=await import(pathToFileURL(path.resolve('src/banner-model.js')).href)});
const parse=text=>model.buildBannerModel(text);
const blockAt=(m,logicalPath)=>m.blocks.find(block=>JSON.stringify(block.logicalPath)===JSON.stringify(logicalPath));
const slotSummary=block=>block.slots.map(slot=>slot.type+':'+slot.name).sort();

test('完整 legacy 路径末级为 Slot，之前所有段为 Block',()=>{
 const m=parse('[comment // $++甲][comment // $乙++][comment // $图][img]x[/img][comment // $乙--][comment // $--甲]');
 assert.deepEqual(m.blocks.map(x=>x.logicalPath),[['甲'],['甲','图']]);
 assert.deepEqual(m.slots[0].logicalPath,['甲','图','乙']);
 assert.equal(m.slots[0].name,'乙');
});

test('同父同名 Block 合并多个 sourceOccurrences',()=>{
 const text='[comment // $++组][comment // $A++][comment // $图][img]a[/img][comment // $A--][comment // $--组]\n[comment // $++组][comment // $A++][comment // $链接][url=b][comment // $A--][comment // $--组]';
 const m=parse(text); const block=blockAt(m,['组','图']);
 const secondBlock=blockAt(m,['组','链接']);
 assert.equal(m.blocks.filter(x=>x.logicalPath.join('/')==='组/图').length,1);
 assert.equal(block.sourceOccurrences.length,1);
 assert.deepEqual(slotSummary(block),['image:A']);
 assert.deepEqual(slotSummary(secondBlock),['url:A']);
 const merged=parse('[comment // $++组][comment // $A++][comment // $图][img]a[/img][comment // $A--][comment // $--组]\n[comment // $++组][comment // $A++][comment // $图][url=b][comment // $A--][comment // $--组]');
 const mergedBlock=blockAt(merged,['组','图']);
 assert.equal(merged.blocks.filter(x=>x.logicalPath.join('/')==='组/图').length,1);
 assert.equal(mergedBlock.sourceOccurrences.length,2);
 assert.deepEqual(slotSummary(mergedBlock),['image:A','url:A']);
});

test('Slot 单 source；重复不覆盖并有可定位冲突诊断',()=>{
 const text='[comment // $++组][comment // $A][img]one[/img]\n[comment // $A][img]two[/img][comment // $--组]';
 const m=parse(text); const slot=m.slots[0];
 assert.equal(m.slots.length,1); assert.equal(slot.source.value,'one'); assert.equal(slot.conflicts.length,1);
 const issue=m.diagnostics.find(x=>x.code==='duplicate-slot');
 assert.equal(text.slice(issue.from,issue.to),'[img]two[/img]'); assert.equal(issue.conflictSource.value,'two');
 assert.equal(slot.conflicts[0].source.value,'two');
});

test('图片默认按最终 Slot 名匹配，后者生效且删除恢复',()=>{
 const first='[comment // $#悬停效果!图片 = old]\n'; const second='[comment // $#悬停效果!图片 = new]\n';
 const suffixResource='[comment // $悬停效果++][comment // $icon-01][style dybg 1;2;3;4;5;value][comment // $悬停效果--]';
 const matched=parse(first+second+suffixResource); const matchedSlot=matched.slots[0];
 assert.equal(matchedSlot.name,'悬停效果'); assert.equal(matchedSlot.defaultValue,'new');
 assert.equal(matched.defaultDeclarations[0].shadowedByTokenId,matched.defaultDeclarations[1].id);
 assert.equal(matched.diagnostics.find(x=>x.code==='shadowed-default').severity,'warning');
 assert.equal(parse(first+suffixResource).slots[0].defaultValue,'old');
});

test('图片素材库声明为文档级配置，最后出现的有效地址生效',()=>{
 const first='[comment // $#图片素材库 = https://bbs.nga.cn/read.php?tid=1]\n';
 const second='[comment // $#图片素材库 = read.php?tid=2]\n';
 const imageDefault='[comment // $#海报!图片 = https://img.example/default.webp]\n';
 const m=parse(first+imageDefault+second+'[comment // $海报][img]https://img.example/default.webp[/img]');
 assert.equal(m.defaultMediaPostUrl,'read.php?tid=2');
 assert.deepEqual(m.mediaPostDeclarations.map(item=>item.postUrl),['https://bbs.nga.cn/read.php?tid=1','read.php?tid=2']);
 assert.equal(m.defaultDeclarations.length,1);
 assert.equal(m.slots[0].defaultValue,'https://img.example/default.webp');
 assert.equal(parse('[comment // #图片素材库 = read.php?tid=3]').defaultMediaPostUrl,'');
 assert.equal(parse('[comment // $#图片素材库 = ]').defaultMediaPostUrl,'');
});

test('Slot 与 StyleBlock source 显式保留重命名 token 引用',()=>{
 const suffix=parse('[comment // $尾++][comment // $图][img]x[/img][comment // $尾--]');
 const suffixSlot=suffix.slots[0];
 assert.equal(suffixSlot.name,'尾');
 assert.equal(suffix.tokensById[suffixSlot.source.nameTokenId].mode,'suffixOpen');
 assert.equal(suffixSlot.source.pairedNameTokenId,suffix.tokensById[suffixSlot.source.nameTokenId].pairedTokenId);
 assert.equal(suffixSlot.source.nameToken.name,'尾');
 assert.equal(suffixSlot.source.pairedNameToken.name,'尾');
 const ordinary=parse('[comment // $普通][img]x[/img]').slots[0];
 assert.equal(ordinary.source.nameTokenId,ordinary.source.nameTokenId);
 assert.equal(ordinary.source.nameToken.mode,'name');
 assert.equal(ordinary.source.pairedNameTokenId,'');
 const style=parse('[comment // $样式!属性][style color #ffffff]').styleBlocks[0];
 assert.equal(style.source.nameTokenId,style.source.nameTokenId);
 assert.equal(style.source.nameToken.name,'样式');
 assert.deepEqual(style.logicalPath,['样式']);
 assert.equal(style.source.pairedNameTokenId,'');
 const uncategorized=parse('[img]x[/img]').slots[0];
 assert.equal(uncategorized.source.nameTokenId,'');
 assert.equal(uncategorized.source.nameToken,null);
});
test('ordinary comments do not create extension semantics',()=>{
 const text='[comment // ++ordinary][comment // name][img]x[/img][comment // name!\u6587\u672c][comment // name!\u5c5e\u6027][comment // #name!\u56fe\u7247 = y][comment // name++][comment // name--][comment // --ordinary]';
 const m=parse(text);
 assert.equal(Object.keys(m.tokensById).length,0); assert.equal(m.defaultDeclarations.length,0); assert.equal(m.styleBlocks.length,0); assert.equal(m.diagnostics.length,0);
 assert.equal(m.slots.length,1); assert.equal(m.slots[0].name,'name'); assert.equal(m.slots[0].source.nameToken,null);
 const stack=parse('[comment // $++extension][comment // --extension][img]z[/img]');
 assert.equal(stack.diagnostics.length,1); assert.match(stack.diagnostics[0].message,/\u672a\u95ed\u5408/); assert.deepEqual(stack.slots[0].logicalPath,['\u672a\u5206\u7c7b','--extension','--extension']);
});

test('resources after ordinary comments remain uncategorized',()=>{
 const m=parse('[comment // image][img]a[/img]\n[comment // link][url=b]\n[comment // background][style dybg 1;2;3;4;5;c]');
 assert.deepEqual(m.slots.map(x=>[x.source.sourceKind,x.name]),[['img','image'],['url','link'],['dybg','background']]);
 assert.ok(m.slots.every(x=>x.source.nameTokenId===''));
});

test('未分类孤立插槽优先用同行普通 comment 命名',()=>{
 const text=parse('[comment // 图标][img]a.png[/img]\n[comment // 标题][style color #ffffff]欢迎[/style]');
 assert.deepEqual(text.slots.map(slot=>[slot.type,slot.name]),[['image','图标'],['text','标题']]);
 assert.deepEqual(text.slots[0].logicalPath,['未分类','图标','图标']);
 assert.deepEqual(text.slots[1].logicalPath,['未分类','标题','标题']);
 assert.equal(text.slots[1].source.value,'欢迎');
 const later=parse('[comment // 先][comment // 后][img]a.png[/img]');
 assert.equal(later.slots[0].name,'后');
 const after=parse('[img]a.png[/img][comment // 图注]');
 assert.equal(after.slots[0].name,'图注');
});

test('未分类 url 包裹优先用内部普通 comment 命名',()=>{
 const wrapped=parse('[url=https://example.test][comment // 入口][img]icon.png[/img]进入[/url]');
 const group=blockAt(wrapped,['未分类','入口']);
 assert.ok(group);
 assert.deepEqual(slotSummary(group),['image:图片','text:进入','url:链接']);
 const outside=parse('[comment // 外面][url=https://example.test]进入[/url]');
 assert.ok(blockAt(outside,['未分类','进入']));
 assert.equal(outside.slots.find(slot=>slot.type==='url').name,'链接');
 assert.equal(blockAt(outside,['未分类','外面']),undefined);
});

test('孤立未命名图片和文本是未分类下的独立插槽',()=>{
 const m=parse('[img]a.png[/img]\n[style color #ffffff]欢迎[/style]');
 const img=m.slots.find(slot=>slot.type==='image');
 const text=m.slots.find(slot=>slot.type==='text');
 assert.equal(img.name,'图片'); assert.deepEqual(img.logicalPath,['未分类','图片','图片']);
 assert.equal(text.name,'欢迎'); assert.equal(text.source.value,'欢迎'); assert.deepEqual(text.logicalPath,['未分类','欢迎','欢迎']);
 assert.equal(blockAt(m,['未分类']).virtual,true);
 assert.deepEqual(blockAt(m,['未分类']).blocks.map(block=>block.logicalPath),[['未分类','图片'],['未分类','欢迎']]);
});

test('style src 形成 ImageSlot，urlRange 只覆盖 src 值',()=>{
 const text='[comment // $立绘][style width 10.7 height 3.2 src ./mon_202606/16/portrait.png]';
 const m=parse(text);
 assert.equal(m.slots.length,1);
 const slot=m.slots[0];
 assert.equal(slot.type,'image');
 assert.equal(slot.source.sourceKind,'src');
 assert.equal(slot.name,'立绘');
 assert.equal(slot.source.value,'./mon_202606/16/portrait.png');
 assert.equal(text.slice(slot.source.urlRange.start,slot.source.urlRange.end),'./mon_202606/16/portrait.png');
 assert.equal(text.slice(slot.source.range.start,slot.source.range.end),'src ./mon_202606/16/portrait.png');
});

test('未命名 style src 进入未分类，url 包裹时归入子区块',()=>{
 const isolated=parse('[style width 10 height 3 src ./a.png]');
 assert.equal(isolated.slots.length,1);
 assert.equal(isolated.slots[0].source.sourceKind,'src');
 assert.deepEqual(isolated.slots[0].logicalPath,['未分类','图片','图片']);
 assert.equal(isolated.slots[0].source.value,'./a.png');
 const wrapped=parse('[url=https://example.test][style width 10 src icon.png]进入[/url]');
 const group=blockAt(wrapped,['未分类','进入']);
 assert.ok(group);
 assert.deepEqual(slotSummary(group),['image:图片','text:进入','url:链接']);
 assert.equal(wrapped.slots.find(slot=>slot.type==='image').source.sourceKind,'src');
 assert.equal(wrapped.slots.find(slot=>slot.type==='image').source.value,'icon.png');
});

test('src 为空仍形成 ImageSlot，且不会把下一个属性当成地址',()=>{
 const named=parse('[comment // $立绘][style width 10.7 height 3.2 src ]');
 assert.equal(named.slots.length,1);
 const slot=named.slots[0];
 assert.equal(slot.type,'image');
 assert.equal(slot.source.sourceKind,'src');
 assert.equal(slot.source.value,'');
 assert.equal(slot.source.urlRange.start,slot.source.urlRange.end);
 const middle=parse('[comment // $立绘][style src  width 10 height 3]');
 assert.equal(middle.slots.length,1);
 assert.equal(middle.slots[0].source.sourceKind,'src');
 assert.equal(middle.slots[0].source.value,'');
 const uncat=parse('[style src ]');
 assert.equal(uncat.slots.length,1);
 assert.equal(uncat.slots[0].source.sourceKind,'src');
 assert.equal(uncat.slots[0].source.value,'');
 assert.deepEqual(uncat.slots[0].logicalPath,['未分类','图片','图片']);
});

test('!属性 style 的 src 是 URL 字段而不是 ImageSlot',()=>{
 const text='[comment // $立绘!属性][style width 10.7 src ./portrait.png]';
 const m=parse(text);
 assert.equal(m.slots.length,0);
 assert.equal(m.styleBlocks.length,1);
 const src=m.styleBlocks[0].fields.find(field=>field.key==='src');
 assert.ok(src);
 assert.equal(src.label,'图片链接');
 assert.equal(src.kind,'url');
 assert.equal(src.value,'./portrait.png');
 assert.equal(text.slice(src.range.start,src.range.end),'./portrait.png');
});

test('未命名 url 包裹的图片和文本形成未分类子区块',()=>{
 const wrapped=parse('[url=https://example.test][img]icon.png[/img]进入[/url]');
 const group=blockAt(wrapped,['未分类','进入']);
 assert.ok(group); assert.equal(group.virtual,false); assert.equal(group.sourceOccurrences.length,0);
 assert.deepEqual(slotSummary(group),['image:图片','text:进入','url:链接']);
 assert.equal(wrapped.slots.find(slot=>slot.type==='url').source.value,'https://example.test');
 assert.equal(wrapped.slots.find(slot=>slot.type==='image').source.value,'icon.png');
 assert.equal(wrapped.slots.find(slot=>slot.type==='text').source.value,'进入');
 const isolated=parse('[url=https://example.test/plain]');
 assert.equal(isolated.slots.length,1); assert.deepEqual(isolated.slots[0].logicalPath,['未分类','链接','链接']);
 const named=parse('[comment // $首页][url=https://example.test]进入首页[/url]');
 assert.equal(named.slots.length,1); assert.equal(named.slots[0].name,'首页');
 assert.equal(named.rootBlock.blocks.some(block=>block.name==='未分类'),false);
});

test('未知方括号按普通文本收集，未分类优先用第一条文本命名',()=>{
 const wrapped=parse('[url=https://example.test][okok]标题[/url]');
 const group=blockAt(wrapped,['未分类','[okok]标题']);
 assert.ok(group);
 const text=wrapped.slots.find(slot=>slot.type==='text');
 assert.equal(text.source.value,'[okok]标题');
 assert.equal(text.name,'[okok]标题');
 const isolated=parse('[okok]单独');
 assert.equal(isolated.slots.length,1);
 assert.equal(isolated.slots[0].type,'text');
 assert.equal(isolated.slots[0].source.value,'[okok]单独');
 assert.equal(isolated.slots[0].name,'[okok]单独');
 const sameName=parse('[url=a]同一[/url][url=b]同一[/url]');
 assert.equal(sameName.blocks.filter(block=>block.name==='同一').length,2);
});

test('$ namespace prefix is excluded from name and nameRange',()=>{
 const text='[comment //   $   real-name   ][img]x[/img]'; const m=parse(text); const token=Object.values(m.tokensById)[0];
 assert.equal(token.name,'real-name'); assert.equal(text.slice(token.nameRange.start,token.nameRange.end),'real-name'); assert.equal(m.slots[0].name,'real-name');
});

test('TextSlot 跨行匹配 style 关闭标签并保留换行文本',()=>{
 const text='[style color #ffffff font 1.125][comment // $标题!文本]第一行\n    第二行[/style]';
 const m=parse(text); const slot=m.slots[0];
 assert.equal(m.diagnostics.length,0);
 assert.equal(slot.type,'text');
 assert.equal(slot.name,'标题');
 assert.equal(slot.source.value,'第一行\n    第二行');
 assert.equal(text.slice(slot.source.valueRange.start,slot.source.valueRange.end),'第一行\n    第二行');
 assert.deepEqual(slot.source.textStyles.map(field=>[field.key,field.value]),[['color','#ffffff'],['font','1.125']]);
});

test('TextSlot 在最内层包裹标签结束，过滤语义 comment 且保留原始编辑范围',()=>{
 const text='[style width 59.8 height 1.8 left 16 top 2 line-height 3 color #C4AC7D align left][style font 2.8][b][comment //$标题!文本][comment game_title_cn]鸣潮3.6版本剧情评分[/comment game_title_cn][/b][/style][/style]';
 const slot=parse(text).slots[0];
 assert.equal(slot.source.value,'鸣潮3.6版本剧情评分');
 assert.equal(text.slice(slot.source.valueRange.start,slot.source.valueRange.end),'[comment game_title_cn]鸣潮3.6版本剧情评分[/comment game_title_cn]');
 assert.equal(text.slice(slot.source.valueRange.end).startsWith('[/b]'),true);
 assert.deepEqual(slot.source.textStyles.map(field=>[field.key,field.value]),[['color','#C4AC7D'],['font','2.8']]);
 for(const tag of ['b','i','u','align','font','color','size','center']) {
  const model=parse('['+tag+'][comment //$标题!文本]标题[/'+tag+']后续');
  assert.equal(model.slots.find(slot=>slot.name==='标题').source.value,'标题');
 }
});

test('TextSlot 编辑和清空保留 comment 标记，不把元信息写入可见文本',async()=>{
 const {replaceTextContent,stripTextComments}=await import('../src/text-slot-content.js');
 const source='[comment game_title_cn]旧标题[/comment game_title_cn]';
 assert.equal(replaceTextContent(source,'新标题更长'),'[comment game_title_cn]新标题更长[/comment game_title_cn]');
 assert.equal(replaceTextContent(source,''),'[comment game_title_cn][/comment game_title_cn]');
 assert.equal(stripTextComments('甲[comment meta]乙[/comment meta]丙'),'甲乙丙');
 const updated=replaceTextContent('甲[comment meta]乙[/comment meta]丙','全新文本');
 assert.equal(stripTextComments(updated),'全新文本');
 assert.ok(updated.includes('[comment meta]'));assert.ok(updated.includes('[/comment meta]'));
});

test('TextSlot 跨行时仍在嵌套 style 的正确边界结束',()=>{
 const text='[style color #ffffff][comment // $标题!文本]第一行\n[style font 0.9]强调[/style]\n第二行[/style][style][comment // $后续!文本]后续[/style]';
 const m=parse(text); const [title,following]=m.slots;
 assert.equal(title.source.value,'第一行\n[style font 0.9]强调[/style]\n第二行');
 assert.equal(following.source.value,'后续');
 assert.equal(m.diagnostics.length,0);
});

test('TextSlot 的同名 style 字段以内层值为准',()=>{
 const text='[style color #C4AC7D][style color #cbc5b9 font 0.8][comment // $TX-03!文本]3.6其他[/style][/style]';
 const slot=parse(text).slots[0];
 assert.deepEqual(slot.source.textStyles.map(field=>[field.key,field.value]),[['color','#cbc5b9'],['font','0.8']]);
});

test('Slot 三态严格派生为 disabled/default/manual',()=>{
 const empty=parse('[comment // $A][img][/img]').slots[0];
 const emptyWithDefault=parse('[comment // $#A!图片 = x]\n[comment // $A][img][/img]').slots[0];
 const equal=parse('[comment // $#A!图片 = x]\n[comment // $A][img]x[/img]').slots[0];
 const custom=parse('[comment // $#A!图片 = x]\n[comment // $A][img]y[/img]').slots[0];
 const noDefault=parse('[comment // $A][img]y[/img]').slots[0];
 assert.deepEqual([empty.valueState,emptyWithDefault.valueState,equal.valueState,custom.valueState,noDefault.valueState],['disabled','disabled','default','manual','manual']);
});

test('StyleBlock occupancy derives from the raw attribute value',()=>{
 const empty=parse('[comment // $A!属性]');
 const occupied=parse('[comment // $A!属性][style color red]');
 assert.equal(empty.styleBlocks[0].valueState,'disabled');
 assert.equal(occupied.styleBlocks[0].valueState,'manual');
});

test('!属性形成具名 StyleBlock，suffix 仍作为其父 Block',()=>{
 const m=parse('[comment // $++组][comment // $尾++][comment // $全局!属性][style color #ffffff][comment // $尾--][comment // $--组]');
 assert.equal(m.styleBlocks.length,1); assert.equal(m.slots.length,0);
 assert.equal(m.styleBlocks[0].name,'全局'); assert.deepEqual(blockAt(m,['组','尾']).styleBlocks.map(x=>x.name),['全局']);
 assert.equal(m.styleBlocks[0].fields[0].value,'#ffffff');
});

test('逻辑 ID 与内容 fingerprint 分离',()=>{
 const a=parse('[comment // $A][url=one]').slots[0]; const b=parse('[comment // $A][url=two]').slots[0];
 assert.equal(a.logicalId,b.logicalId); assert.notEqual(a.source.contentFingerprint,b.source.contentFingerprint);
});

test('range 切片受 generation 和边界保护',()=>{
 const text='前[comment // $A][url=x]后'; const m=parse(text); const range=m.slots[0].source.range;
 assert.equal(model.sliceModelRange(m,range),'[url=x]');
 assert.throws(()=>model.sliceModelRange({...m,snapshot:m.snapshot+'x'},range),/generation/);
 assert.throws(()=>model.sliceModelRange(m,{start:-1,end:2}),RangeError);
});

test('representative banner fixture preserves nested Block and Slot structure',()=>{
 const text='[comment // $++Pg1_海报][comment // $++版头左侧菜单][comment // $++左上图标菜单][comment // $++icon-01][comment // $悬停效果][img]icon.webp[/img][comment // $URL][url=https://example.test]入口[/url][comment // $--icon-01][comment // $--左上图标菜单][comment // $--版头左侧菜单][comment // $++版头右侧菜单][comment // $++右公告板][comment // $++TX-01][comment // $悬停效果][img]tx.webp[/img][style color #ffffff][comment // $文本!文本]公告[/style][comment // $URL][url=https://example.test/news]详情[/url][comment // $--TX-01][comment // $--右公告板][comment // $--版头右侧菜单][comment // $--Pg1_海报]';
 const m=parse(text);
 const left=blockAt(m,['Pg1_海报','版头左侧菜单','左上图标菜单','icon-01']);
 assert.ok(left,'缺少左侧 icon-01 Block');
 assert.deepEqual(slotSummary(left),['image:悬停效果','url:URL']);
 const tx=blockAt(m,['Pg1_海报','版头右侧菜单','右公告板','TX-01']);
 assert.ok(tx,'缺少右公告板 TX-01 Block');
 assert.deepEqual(slotSummary(tx),['image:悬停效果','text:文本','url:URL']);
 assert.equal(m.diagnostics.filter(x=>x.code==='duplicate-slot').length,0);
 assert.deepEqual(m.rootBlock.blocks.map(x=>x.name),['Pg1_海报']);
 assert.equal(m.range.end,text.length);
});


test('renderer 直接以 BannerModel 构建 current state',()=>{
 const renderer=fs.readFileSync('src/renderer.js','utf8');
 assert.match(renderer,/import \{buildBannerModel, SYSTEM_UNCATEGORIZED_KEY\} from '\.\/banner-model\.js'/);
 assert.match(renderer,/currentModel=nextModel/);
 assert.match(renderer,/buildBannerModel\(bbcode\|\|''\)/);
 assert.doesNotMatch(renderer,/parseResourceCatalog|projectCatalog/);
});

test('^ 前缀在简易模式隐藏区块及插槽但不影响显示名称或默认图片匹配',()=>{
 const text='[comment // $#^隐藏图!图片 = default][comment // $^隐藏图][img]default[/img][comment // $++^区块][comment // $显示图][img]visible[/img][comment // $--区块]';
 const m=parse(text); const hiddenSlot=m.slots.find(slot=>slot.name==='隐藏图'), hiddenBlock=blockAt(m,['区块']);
 assert.equal(hiddenSlot.hiddenInSimpleMode,true); assert.equal(hiddenSlot.defaultValue,'default');
 assert.equal(hiddenBlock.sourceOccurrences[0].hiddenInSimpleMode,true);
 assert.equal(m.slots.find(slot=>slot.name==='显示图').hiddenInSimpleMode,false);
});
