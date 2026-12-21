import { InputCoordinator, GraphicsWindowUI } from 'canvas-wasi';
import { StdinHost } from 'stdin-wasi/host';
import { createAudioReceiver } from 'raylib-wasi';
import 'canvas-wasi/style.css';
import './tablet-input.css';
import './tablet-input.js';
import './runner.css';
import { openDatabase } from './vfs/storage.js';
import { RUNNER_KEY, RUNNER_FLAG, isWorkspaceFile, workspacePayload } from './runner-state.js';
import { markRun } from './runtime-stability.js';
import { bindFPSSelect, readFPS, setFrameRate } from './fps-preference.js';

const $=id=>document.getElementById(id);
let job=null,worker=null,graphics=null,stdinHost=null,audio=null,generation=0;
let db=null,pendingWrites=Promise.resolve(),fpsInput=null;
let starting=false,frameCount=0,lastCheckpoint=0;
function checkpoint(phase){
	if(!job)return;
	job.lastCheckpoint={phase,frames:frameCount,heapMiB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null};
	try{sessionStorage.setItem(RUNNER_KEY,JSON.stringify(job));}catch{}
}
function log(message){
	const el=$('log');el.textContent=(el.textContent+String(message)).slice(-12000);el.scrollTop=el.scrollHeight;
}
function status(message){$('status').textContent=message;}
function setRunning(active){
	$('stop').disabled=!active;
	$('run').disabled=active||!job;
}
function readRecords(){
	return new Promise((resolve,reject)=>{
		const req=db.transaction('workspace_files','readonly').objectStore('workspace_files').getAll();
		req.onsuccess=()=>resolve(req.result||[]);
		req.onerror=()=>reject(req.error);
	});
}
function writeChanges(changes={},deleted=[]){
	pendingWrites=pendingWrites.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{
		const tx=db.transaction('workspace_files','readwrite'),store=tx.objectStore('workspace_files');
		for(const [path,content] of Object.entries(changes)){
			if(!isWorkspaceFile(path))continue;
			// Create missing parents without overwriting an existing directory.
			const parents=path.split('/').slice(0,-1);
			for(let i=3;i<=parents.length;i++){
				const dir=parents.slice(0,i).join('/');
				const req=store.get(dir);
				req.onsuccess=()=>{if(!req.result)store.put({path:dir,isDir:true,content:null,mtime:Date.now()});};
			}
			store.put({path,isDir:false,content,mtime:Date.now()});
		}
		for(const path of deleted)if(isWorkspaceFile(path))store.delete(path);
		tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
	})).catch(err=>log('\n저장 오류: '+err.message+'\n'));
}
function finish(message,clearMarker=true){
	generation++;
	if(worker){worker.terminate();worker=null;}
	if(audio){try{audio.handleMessage({type:'audio_close'});}catch{}audio=null;}
	if(graphics){graphics.inputCoordinator?.detach();graphics.container.style.display='none';graphics.studioFrame=null;graphics=null;}
	stdinHost=null;fpsInput=null;starting=false;$('stdin').hidden=true;
	if(clearMarker)markRun(false);
	status(message);setRunning(false);log('\n'+message+'\n');
}
async function start(){
	if(worker||starting||!job)return;
	starting=true;frameCount=0;lastCheckpoint=0;const token=++generation;setRunning(true);status('프로그램 불러오는 중');$('log').textContent='';
	try{
		if(!window.crossOriginIsolated||typeof SharedArrayBuffer==='undefined')throw new Error('공유 메모리가 비활성화됐어. 이 페이지를 새로고침해 줘.');
		if(!db)db=await openDatabase();
		await pendingWrites;
		checkpoint('workspace');
		const payload=workspacePayload(await readRecords(),job.entry);
		if(token!==generation)return;
		const input=new SharedArrayBuffer(512);
		fpsInput=input;setFrameRate(input,readFPS(true),true);
		Atomics.store(new Int32Array(input,RUNNER_FLAG,1),0,1);
		stdinHost=new StdinHost({bufferSize:8192});
		const coordinator=new InputCoordinator({sharedBuffer:input,width:800,height:450});
		graphics=new GraphicsWindowUI({sharedBuffer:input,inputCoordinator:coordinator,onCloseRequested:()=>finish('프로그램 중지됨')});
		worker=new Worker(new URL('./workers/runtime.worker.js',import.meta.url),{type:'module'});
		worker.onmessage=({data:m})=>{
			if(token!==generation||!m)return;
			try{
				switch(m.type){
					case 'graphics_init':graphics.open(m.width,m.height,m.title);status('실행 중 · 저메모리');checkpoint('window');break;
					case 'frame_buffer':graphics.renderFrameBuffer(m.buffer,m.width,m.height);frameCount++;if(frameCount===1||performance.now()-lastCheckpoint>2000){lastCheckpoint=performance.now();checkpoint('frame');}break;
					case 'frame':graphics.renderFrame(m.bitmap);break;
					case 'fps':graphics.updateFPS(m.fps);break;
					case 'graphics_close':graphics.container.style.display='none';break;
					case 'stdout':log(m.data);break;
					case 'stdin_request':$('stdin').hidden=false;break;
					case 'file_sync':writeChanges({[m.path]:m.data});break;
					case 'file_delete':writeChanges({},[m.path]);break;
					case 'done':writeChanges(m.changedFiles||{},m.deletedFiles||[]);finish('실행 종료 · 코드 '+m.exitCode);break;
					case 'error':finish('실행 오류: '+m.error);break;
					default:if(m.type?.startsWith('audio_')){audio??=createAudioReceiver();audio.handleMessage(m);}
				}
			}catch(err){finish('실행 오류: '+err.message);}
		};
		worker.onerror=e=>finish('실행 워커 오류: '+e.message);
		worker.onmessageerror=()=>finish('실행 데이터 전달 오류');
		markRun(true);checkpoint('worker');
		worker.postMessage({type:'run',wasmBytes:payload.wasmBytes,files:payload.files,argv:job.argv,environ:job.environ,
			sharedBuffer:stdinHost.getSharedBuffer(),inputSharedBuffer:input,raylibSharedBuffer:input,sharedSysrootBuffer:null},payload.transfers);
		starting=false;
	}catch(err){finish('실행 준비 오류: '+err.message);}
}
bindFPSSelect($('fps-limit'),true,()=>fpsInput);
$('stop').onclick=()=>finish('프로그램 중지됨');
$('run').onclick=start;
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(err){log('\n전체화면 오류: '+err.message);}};
$('stdin').onsubmit=e=>{e.preventDefault();stdinHost?.sendInput($('stdin-text').value+'\n');$('stdin-text').value='';$('stdin').hidden=true;};
$('eof').onclick=()=>{stdinHost?.sendEof();$('stdin').hidden=true;};
$('back').onclick=async e=>{
	e.preventDefault();finish('편집기로 이동 중');
	await pendingWrites;
	sessionStorage.removeItem(RUNNER_KEY);
	location.replace(job?.returnUrl||'./');
};
window.addEventListener('pagehide',()=>{if(worker)worker.terminate();});
async function boot(){
	await window.raylibIsolationReady;
	try{
		job=JSON.parse(sessionStorage.getItem(RUNNER_KEY)||'null');
		if(!job||!isWorkspaceFile(job.entry)){job=null;status('실행할 프로그램 없음');return;}
		// A Chrome process crash must never auto-restart the program.
		const auto=job.autoStart===true;job.autoStart=false;
		sessionStorage.setItem(RUNNER_KEY,JSON.stringify(job));
		setRunning(false);
		if(auto)await start();
		else{status('실행 대기');log('이전 실행이 중단됐거나 페이지를 새로고침했어. 다시 실행하거나 편집기로 돌아갈 수 있어.');if(job.lastCheckpoint)log('\n마지막 실행 단계: '+job.lastCheckpoint.phase+' · 프레임 '+job.lastCheckpoint.frames+(job.lastCheckpoint.heapMiB===null?'':' · JS 힙 '+job.lastCheckpoint.heapMiB+' MiB'));}
	}catch(err){status('실행 준비 오류');log(err.message);}
}
boot();
