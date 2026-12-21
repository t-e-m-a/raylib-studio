// Writes the vfs-wasi SSYS v1 read-only format, sharing data spans for
// identical Uint8Array objects used by mirrored library/header paths.
import { SSYS_MAGIC, SSYS_VERSION, HEADER_SIZE, ENTRY_SIZE, fnv1a } from 'vfs-wasi';
import { normalizePath } from './vfs.js';
const align=(n,a)=>Math.ceil(n/a)*a;

export function buildCompactSysroot(entries, options={}) {
	const files=new Map(),dirs=new Set(['/']),encoder=new TextEncoder();
	const now=Date.now();
	function addDirs(path) {
		let current='';
		for(const part of path.split('/').filter(Boolean)){
			current+='/'+part;dirs.add(current);
		}
	}
	for(const entry of entries) {
		if(!entry?.path)continue;
		const path=normalizePath(entry.path);
		if(entry.isDir){addDirs(path);continue;}
		addDirs(path.slice(0,path.lastIndexOf('/')));
		const data=entry.content instanceof Uint8Array?entry.content:
			entry.content instanceof ArrayBuffer?new Uint8Array(entry.content):
			typeof entry.content==='string'?encoder.encode(entry.content):new Uint8Array();
		files.set(path,{path,data,mode:entry.mode||0o100444,mtime:entry.mtime||now,isDir:false});
	}
	const sortedDirs=[...dirs].sort((a,b)=>a.split('/').length-b.split('/').length||a.localeCompare(b));
	const rows=[...sortedDirs.map(path=>({path,isDir:true,mode:0o040555,mtime:now})),...[...files.keys()].sort().map(path=>files.get(path))];
	const spans=new Map();
	let stringSize=0,dataSize=0;
	for(const row of rows) {
		row.name=encoder.encode(row.path);row.nameOffset=stringSize;stringSize+=row.name.length;
		if(row.isDir){row.span={offset:0,length:0};continue;}
		let span=spans.get(row.data);
		if(!span){const offset=align(dataSize,4);span={offset,length:row.data.length};spans.set(row.data,span);dataSize=offset+span.length;}
		row.span=span;
	}
	const stringStart=HEADER_SIZE+rows.length*ENTRY_SIZE;
	const dataStart=align(stringStart+stringSize,8);
	const total=align(dataStart+dataSize,8);
	if(total>0xffffffff)throw new RangeError('Sysroot too large');
	const buffer=typeof SharedArrayBuffer!=='undefined'&&!options.useArrayBuffer?new SharedArrayBuffer(total):new ArrayBuffer(total);
	const view=new DataView(buffer),bytes=new Uint8Array(buffer);
	[SSYS_MAGIC,SSYS_VERSION,rows.length,stringStart,stringSize,dataStart,dataSize,total].forEach((n,i)=>view.setUint32(i*4,n,true));
	for(let i=0;i<rows.length;i++){
		const row=rows[i],start=HEADER_SIZE+i*ENTRY_SIZE;
		[fnv1a(row.path),row.nameOffset,row.name.length,row.span.offset,row.span.length,row.mode,Math.floor(row.mtime/1000),row.isDir?1:0].forEach((n,j)=>view.setUint32(start+j*4,n,true));
		bytes.set(row.name,stringStart+row.nameOffset);
	}
	for(const [data,span] of spans)bytes.set(data,dataStart+span.offset);
	return buffer;
}
