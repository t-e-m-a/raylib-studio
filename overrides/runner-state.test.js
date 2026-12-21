import assert from 'node:assert/strict';
import {isRaylibBinary,isWorkspaceFile,workspacePayload} from '../src/runner-state.js';
const bytes=new TextEncoder().encode('abcdefghraylib_host_init_window');
assert.ok(isRaylibBinary(bytes));
assert.ok(!isRaylibBinary(new TextEncoder().encode('abcdefghconsole')));
assert.equal(isWorkspaceFile('/workspace/../x'),false);
assert.equal(isWorkspaceFile('/workspace/assets/test.ttf'),true);
const font=new Uint8Array([1,2,3]);
const result=workspacePayload([
	{path:'/workspace/a.out',content:bytes},
	{path:'/workspace/assets/test.ttf',content:font},
	{path:'/workspace/src/main.cpp',content:'int main(){}'},
	{path:'/workspace/build/main.o',content:new Uint8Array(100)},
	{path:'/workspace/assets',isDir:true},
	{path:'/usr/lib/libc.a',content:new Uint8Array(100)},
],'/workspace/a.out');
assert.equal(result.wasmBytes,bytes);
assert.deepEqual(Object.keys(result.files),['/workspace/assets/test.ttf','/workspace/src/main.cpp']);
assert.equal(result.transfers.length,2);
assert.throws(()=>workspacePayload([], '/workspace/a.out'));
console.log('Standalone runner payload: compiled binary, resources and source; no sysroot or object files.');
