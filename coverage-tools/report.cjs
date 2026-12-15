const fs=require('node:fs'),vm=require('node:vm'),A=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
process.chdir(path.resolve(__dirname,'..')); A.equal(process.version,'v24.20.0');
const ts=require('typescript'),{createInstrumenter}=require('istanbul-lib-instrument'),{createFileCoverage}=require('istanbul-lib-coverage');
const html=fs.readFileSync('index.html','utf8');A.match(html,/<script[^>]+src="src\/app.js"/);
const names=['src/app.ts','src/core.ts','src/model.ts','server.mjs'],codes={},maps={};
for(const name of names){const i=createInstrumenter({esModules:true,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false,parserPlugins:name.endsWith('.ts')?['typescript']:[]});
 const ins=i.instrumentSync(fs.readFileSync(name,'utf8'),name);maps[name]=i.lastFileCoverage();codes[name.replace(/\.ts$/,'.js')]=name.endsWith('.ts')?ts.transpileModule(ins,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText:ins;}
const snapshots=[];
async function makeRealm(globals){
 const c=vm.createContext({console:{log(){}},structuredClone,URL,URLSearchParams,Blob,...globals}),modules=new Map;
 const processModule=async id=>{
  if(modules.has(id))return modules.get(id);
  let m;
  if(id.startsWith('node:')){A.ok(['node:http','node:fs/promises','node:url','node:path'].includes(id),id); if(id==='node:http')A.ok(globals.modules?.[id],'HTTP must be synthetic'); const exports=globals.modules?.[id]??require(id);const ks=[...new Set([...Object.keys(exports),'default'])];m=new vm.SyntheticModule(ks,function(){for(const k of ks)this.setExport(k,k==='default'?exports:exports[k]);},{context:c,identifier:id});}
  else{A.ok(codes[id],id);m=new vm.SourceTextModule(codes[id],{context:c,identifier:id,initializeImportMeta(meta){meta.url=pathToFileURL(path.resolve(id)).href;}});}
  modules.set(id,m);return m;
 };
 return {c,async start(id){const m=await processModule(id);await m.link((name,ref)=>processModule(name.startsWith('node:')?name:path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier),name))));await m.evaluate({timeout:40000});return m.namespace;},capture:()=>snapshots.push(c.__coverage__)};
}
async function app(opts={}){
 const ids=new Map, handlers=new Map,wh=new Map,downloaded=[];
 let saved=opts.saved??null, allow=opts.allow??true,filePick=0,objUrl;
 const canvasCalls=new Map;
 const ctx=Object.fromEntries('arc beginPath clearRect closePath fill fillRect fillText lineTo moveTo setTransform stroke'.split(' ').map(n=>[n,()=>canvasCalls.set(n,(canvasCalls.get(n)||0)+1)]));
 ctx.createRadialGradient=()=>({addColorStop(){}});
 const attrs=s=>Object.fromEntries([...s.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map(m=>[m[1],m[2]??'']));
 class E{
 constructor(tag,a){this.tagName=tag.toUpperCase();this.dataset={};this.style={};this.attrs={...a};this.value=a.value||'';this.checked='checked' in a;this.files=[];this.textContent='';this.classes=new Set;for(const [k,v] of Object.entries(a))if(k.startsWith('data-'))this.dataset[k.slice(5)]=v;this.classList={toggle:(k,p)=>p?this.classes.add(k):this.classes.delete(k)};}
 setAttribute(k,v){this.attrs[k]=v;}
 click(){if(this.tagName==='A'){downloaded.push({name:this.download,blob:objUrl});return;}if(this===ids.get('file'))filePick++;return this.onclick?.();}
 focus(){doc.activeElement=this;}
 append(){} remove(){} setPointerCapture(){}
 getContext(){return ctx;}
 getBoundingClientRect(){return {left:0,top:0,width:800,height:600};}
 }
 const all=[...html.matchAll(/<([\w-]+)([^>]+)>/g)].map(m=>{const a=attrs(m[2]),e=new E(m[1],a);if(a.id)ids.set(a.id,e);return e;});
 const doc={getElementById:n=>ids.get(n),querySelector:s=>{A.equal(s,'.canvas-label h2');return label;},querySelectorAll:s=>{const k=s.slice(6,-1);return all.filter(e=>k in e.dataset);},createElement:t=>new E(t,{}),addEventListener:(n,f)=>handlers.set(n,f),activeElement:new E('body',{}),body:{appendChild(){},append(){}}};
 const label=new E('h2',{});let resize;
 const realm=await makeRealm({document:doc,window:{addEventListener:(n,f)=>wh.set(n,f)},devicePixelRatio:2,location:{search:opts.testing?'?test':''},
   localStorage:{getItem(){if(opts.readFailure)throw Error('storage');return saved;},setItem(k,v){if(opts.writeFailure)throw Error('storage');saved=v;}},
   confirm:()=>allow,ResizeObserver:class{constructor(n){resize=n;}observe(){}},URL:class extends URL{static createObjectURL(blob){objUrl=blob;return 'blob:claywell-fixture';}static revokeObjectURL(){}},setTimeout:f=>f()});
 await realm.start('src/app.js');
 const el=n=>{A.ok(ids.has(n),n);return ids.get(n);};
 const choose=(key,value)=>{const e=all.find(x=>x.dataset[key]===value);A.ok(e,key+':'+value);e.click();};
 const press=(key,more={})=>{let stopped=false;handlers.get('keydown')({key,preventDefault(){stopped=true},...more});return stopped;};
 const release=(code)=>handlers.get('keyup')({code});
 const status=re=>A.match(el('status').textContent,re);
 const open=async file=>{el('open').click();el('file').files=file?[file]:[];await el('file').onchange();};
 return {el,choose,press,release,status,open,resize:()=>resize(),snap:()=>JSON.parse(saved),permit:x=>allow=x,capture:realm.capture,downloaded,canvasCalls,filePick:()=>filePick,blur:()=>wh.get('blur')()};
}
(async()=>{
 const b=await app({writeFailure:true}); b.status(/browser|^$/i);b.choose('color','#c58b70');b.status(/storage unavailable/);A.equal(b.el('undo').disabled,false);b.capture();
 const faulty=await app({readFailure:true});faulty.status(/autosave unavailable/);faulty.capture();
 const x=await app();x.resize();A.equal(x.el('viewport').width,1600);A.ok(x.canvasCalls.get('fill')>20);
 x.choose('form','pebble');A.match(x.el('project-name').textContent,/pebble/i);const pebble=x.snap();
 const upload=(v,size=70000)=>({size,text:async()=>typeof v==='string'?v:JSON.stringify(v)});
 await x.open();A.equal(x.filePick(),1);
 await x.open(upload(pebble,1024*1024+1));x.status(/under 1 MB/);A.deepEqual(x.snap(),pebble);
 await x.open(upload('not json'));x.status(/Could not open/);A.deepEqual(x.snap(),pebble);
 const invalid=structuredClone(pebble);invalid.vertices[5][0]=8;
 await x.open(upload(invalid));x.status(/outside/);A.deepEqual(x.snap(),pebble);
 x.permit(false);await x.open(upload({...pebble,name:'Discarded'}));A.equal(x.el('project-name').textContent,pebble.name);
 x.choose('form','sphere');A.equal(x.el('project-name').textContent,pebble.name);
 x.permit(true);await x.open(upload({...pebble,name:'Accepted'}));x.status(/Project opened/);A.equal(x.snap().name,'Accepted');
 x.el('radius').focus();A.equal(x.press('z',{ctrlKey:true}),false);A.equal(x.snap().name,'Accepted');
 x.el('viewport').focus();A.equal(x.press('z',{metaKey:true}),true);A.equal(x.snap().name,pebble.name);
 A.equal(x.press('z',{ctrlKey:true,shiftKey:true}),true);A.equal(x.snap().name,'Accepted');
 A.equal(x.press('s',{metaKey:true}),true);A.equal(JSON.parse(await x.downloaded.at(-1).blob.text()).name,'Accepted');
 x.el('export').click();const obj=await x.downloaded.at(-1).blob.text();A.ok(/^v /m.test(obj)&&/^f /m.test(obj));
 const sym=x.el('symmetry').checked;x.press('x');A.equal(x.el('symmetry').checked,!sym);
 for(const [key,mode] of [['o','ORBIT MODE'],['b','SCULPT MODE'],['c','SCULPT MODE'],['s','SCULPT MODE']]){x.press(key);A.equal(x.el('mode-label').textContent,mode);}
 const view=x.el('viewport'); x.el('wire').click();A.equal(x.el('wire').attrs['aria-pressed'],'true');x.el('front').click();
 const ev=(x,y,button=0)=>({clientX:x,clientY:y,button,pointerId:1,preventDefault(){}});
 const sculptBase=x.snap();x.press(' ',{code:'Space'});view.onpointerdown(ev(400,325));view.onpointermove(ev(420,340));view.onpointerup();x.release('Space');A.deepEqual(x.snap().vertices,sculptBase.vertices);
 view.onwheel({deltaY:-120,preventDefault(){}});
 for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])A.equal(x.press(key,{shiftKey:key==='ArrowUp'}),true);
 x.press('b');view.onpointerleave();view.onpointermove(ev(400,325));view.onpointerdown(ev(400,325));view.onpointermove(ev(408,330));x.blur();A.notDeepEqual(x.snap().vertices,sculptBase.vertices);
 x.capture();
 const t=await app({testing:true,saved:JSON.stringify({...pebble,name:'Should not load'})});A.doesNotMatch(t.el('project-name').textContent,/Should not load/);t.capture();
 const y=await app({saved:JSON.stringify(pebble)});A.equal(y.el('project-name').textContent,pebble.name);
 const nextView=y.el('viewport');
 const original=y.snap();
 y.el('undo').click();y.el('redo').click();
 A.deepEqual(y.snap(),original);
 A.equal(y.press('ArrowDown'),false);y.press('b');A.equal(y.press('o',{ctrlKey:true}),false);
 A.equal(y.el('mode-label').textContent,'SCULPT MODE');
 y.release('KeyO');
 nextView.onpointerdown(ev(400,325,1));nextView.onpointerup();
 A.deepEqual(y.snap(),original);
 nextView.onpointerdown(ev(400,325,2));nextView.onpointermove(ev(416,340,2));nextView.onpointerup();
 A.deepEqual(y.snap(),original);
 nextView.onpointerdown(ev(0,0));
 nextView.onpointerleave();
 nextView.onpointermove(ev(8,8));
 A.deepEqual(y.snap(),original);
 nextView.onpointermove({...ev(400,325),altKey:true});
 nextView.onpointerup();
 A.notDeepEqual(y.snap().vertices,original.vertices);
 y.el('undo').click();A.deepEqual(y.snap().vertices,original.vertices);
 nextView.focus();nextView.onpointerleave();
 y.press('o');A.equal(y.press('Enter'),false);A.deepEqual(y.snap().vertices,original.vertices);
 y.press('b');A.equal(y.press('Enter'),true);
 A.notDeepEqual(y.snap().vertices,original.vertices);
 const entered=y.snap();
 nextView.onpointermove(ev(0,0));y.press('Enter');A.deepEqual(y.snap(),entered);
 y.capture();

 async function preview(args,env,expected){
  const start=await makeRealm({process:{argv:['node','server.mjs',...args],env},modules:{'node:http':{
   createServer(handler){return {handler,listen(port,host,done){A.deepEqual([port,host],expected);done();},address(){return {port:12345};}};}
  }}});
  const server=(await start.start('server.mjs')).server;
  const get=(url,method='GET')=>new Promise(resolve=>{let code,headers;server.handler({url,method},{writeHead(x,h){code=x;headers=h;},end(body){resolve({code,headers,body});}});});
  for(const [url,code] of [['/',200],['/styles.css',200],['/favicon.svg',200],['/missing',404],['/src',404],['/.gitignore',404]])A.equal((await get(url)).code,code);
  A.equal((await get('/','HEAD')).body,undefined);A.equal((await get('/','POST')).code,405);
  const license=await get('/LICENSE');A.equal(license.code,200);A.equal(license.headers['Content-Type'],'application/octet-stream');A.match(license.body.toString(),/MIT License/);
  start.capture();
 }
 await preview(['--port','0','--host','127.0.0.1'],{},[0,'127.0.0.1']);
 await preview([],{},[4312,'127.0.0.1']);
 await preview([],{PORT:'0',HOST:'127.0.0.1'},[0,'127.0.0.1']);
 const geometry=await makeRealm({devicePixelRatio:0,ResizeObserver:class{constructor(cb){this.cb=cb;}observe(){this.cb();}}});
 const core=await geometry.start('src/core.js');
 for(const [shape,v,f] of [['cube',8,12],['sphere',362,720],['cylinder',50,96],['cone',50,96],['torus',288,576]]){
   const m=core.primitive(shape);A.equal(m.vertices.length,v);A.equal(m.faces.length,f);
   A.ok(m.faces.every(xs=>xs.length===3&&xs.every(i=>Number.isInteger(i)&&i>=0&&i<m.vertices.length)));
   A.ok(core.normals(m).every(n=>n.every(Number.isFinite)));
 }
 A.throws(()=>core.primitive('unknown'),/Unknown primitive/);
 const verts=[[0,0,0],[0,0,0],[0,0,0]];
 A.equal(core.barycentric([0,0],...verts),null);A.deepEqual(Array.from(core.normals({vertices:verts,faces:[[0,1,2]]})[0]),[0,0,0]);
 const tri=[[0,0,0],[1,0,0],[0,1,0]];
 A.deepEqual(Array.from(core.barycentric([.25,.25],...tri)),[.5,.25,.25]);A.equal(core.barycentric([.8,.8],...tri),null);
 const h=new core.History();A.equal(h.undo({x:1}),null);A.equal(h.redo({x:1}),null);
 for(let i=0;i<31;i++)h.push({i});A.equal(h.past.length,30);A.equal(JSON.parse(h.past[0]).i,1);
 let draws=0,strokes=0,arcs=0;
 const soft={getBoundingClientRect:()=>({width:400,height:300}),getContext:()=>({setTransform(d){A.equal(d,1);},clearRect(){},createRadialGradient(){return {addColorStop(){}};},fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){draws++;},stroke(){strokes++;},arc(){arcs++;},fillText(){}})};
 const v=new core.Viewport(soft);A.equal(soft.width,400);
 const mesh=core.primitive('cube');const sh={id:'cube',name:'Box',color:'#bc3370',mesh,position:[0,0,0],scale:[1,1,1],rotation:[0,0,0]};
 v.render([{...sh,id:'hidden',hidden:true},sh],'cube',true);A.equal(v.hits.length,12);A.ok(strokes>40);A.equal(arcs,2);A.ok(draws>=13);
 A.equal(v.hit(0,0),null);
 const p=v.project([0,0,0]);A.equal(v.hit(p[0],p[1]).object.id,'cube');
 v.render([sh]);A.equal(arcs,2);
 v.render([{...sh,hidden:true}],'cube',false);A.equal(arcs,2);
 const wave=core.exportOBJ([sh,{...sh,name:'Second box',position:[3,0,0]}]);A.equal(wave.match(/^v /gm).length,16);A.match(wave,/o Second_box/);
 const model=await geometry.start('src/model.js');
 const doc=model.starter('sphere');
 A.deepEqual(model.baseMesh(),model.baseMesh('seed'));
 const noName={...doc,name:undefined};
 A.equal(model.validate(noName).name,'Untitled sculpt');
 A.equal(model.validate({...doc,name:'a'.repeat(81)}).name.length,80);
 for(const invalidDoc of [{...doc,version:2},{...doc,color:'not-a-color'}, {...doc,vertices:doc.vertices.slice(1)}]){
   A.throws(()=>model.validate(invalidDoc),/not a valid Claywell/);
 }
 for(const badVertex of [[0,0],['0',0,0],[Infinity,0,0]]){
   const vertices=doc.vertices.slice();vertices[0]=badVertex;
   A.throws(()=>model.validate({...doc,vertices}),/outside the supported range/);
 }
 const sample=[1,0,0];
 const one=model.meshFor(structuredClone(doc)),mirrored=model.meshFor(structuredClone(doc));
 const oneCount=model.sculpt(one,sample,'carve',.3,.8,false,model.adjacency(one));
 const mirroredCount=model.sculpt(mirrored,sample,'carve',.3,.8,true,model.adjacency(mirrored));
 A.ok(oneCount>0&&mirroredCount>oneCount,'mirror reaches both sides');
 A.ok(mirrored.vertices.some((v,i)=>v[0]<-.8&&v[0]>doc.vertices[i][0]),'opposite side is carved inward');
 const smooth=model.meshFor(model.starter('pebble'));
 const before=smooth.vertices.map(v=>v.slice());
 A.ok(model.sculpt(smooth,[1.25,0,0],'smooth',.35,.75,false,model.adjacency(smooth))>0);
 A.ok(smooth.vertices.some((v,i)=>v.some((n,j)=>n!==before[i][j])),'smooth changes nearby geometry');
 A.ok(smooth.vertices.every(v=>v.every(Number.isFinite)),'smooth produces finite vertices');
 geometry.capture();

 const raw=structuredClone(maps); for(const r of Object.values(raw)) A.ok([...Object.values(r.s),...Object.values(r.f),...Object.values(r.b).flat()].every(n=>n===0));
 for(const realm of snapshots)for(const [n,t] of Object.entries(realm)){
  const r=raw[n];for(const k of ['statementMap','fnMap','branchMap'])A.deepEqual(r[k],structuredClone(t[k]));
  for(const k of ['s','f'])for(const id of Object.keys(r[k]))r[k][id]+=t[k][id];
  for(const id of Object.keys(r.b))r.b[id]=r.b[id].map((v,j)=>v+t.b[id][j]);
 }
 const totals={lines:{covered:0,total:0},branches:{covered:0,total:0}},files={};
 for(const [n,r] of Object.entries(raw)){const sum=createFileCoverage(r).toSummary().data;files[n]={lines:sum.lines,branches:sum.branches};for(const k of Object.keys(totals))for(const a of ['covered','total'])totals[k][a]+=sum[k][a];}
 if(process.argv[2])fs.writeFileSync(path.resolve(process.argv[2]),JSON.stringify(raw));
 console.log(JSON.stringify({checkout:require('node:child_process').execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),files,totals},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
