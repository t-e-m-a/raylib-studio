export const RUNNER_KEY='raylib-studio-runner-v1';
export const RETURN_KEY='raylib-studio-return-file';
export const RUNNER_FLAG=380;
export const WORKSPACE_ROOT='/workspace/';

// Scan for the actual imported raylib host symbol without compiling a second
// WebAssembly.Module in the editor process.
export function isRaylibBinary(bytes){
	const needle='raylib_host_';
	if(!bytes||bytes.length<8)return false;
	for(let i=8;i<=bytes.length-needle.length;i++){
		if(bytes[i]!==114)continue;
		let j=1;
		while(j<needle.length&&bytes[i+j]===needle.charCodeAt(j))j++;
		if(j===needle.length)return true;
	}
	return false;
}

export function isWorkspaceFile(path){
	return typeof path==='string'&&path.startsWith(WORKSPACE_ROOT)&&
		!path.split('/').some(p=>p==='..'||p==='.');
}

export function isBuildObject(path){
	return path.startsWith('/workspace/build/')&&/\.(o|obj)$/i.test(path);
}

export function workspacePayload(records,entry){
	let wasmBytes=null;
	const files={},transfers=new Set();
	const transfer=value=>{
		if(value instanceof ArrayBuffer)transfers.add(value);
		else if(ArrayBuffer.isView(value)&&value.buffer instanceof ArrayBuffer)transfers.add(value.buffer);
	};
	for(const record of records){
		if(!isWorkspaceFile(record.path)||record.isDir)continue;
		const content=record.content;
		if(record.path===entry){
			wasmBytes=content instanceof Uint8Array?content:new Uint8Array(content);
			transfer(wasmBytes);
			continue;
		}
		if(isBuildObject(record.path))continue;
		if(content===null||content===undefined)continue;
		files[record.path]=content;
		transfer(content);
	}
	if(!wasmBytes||wasmBytes.length<=8)throw new Error('Build the project before running.');
	return {wasmBytes,files,transfers:[...transfers]};
}
