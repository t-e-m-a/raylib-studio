const STORAGE_KEY='raylib_studio_editor_preferences_v1';
const DEFAULT_FAMILY="'Cascadia Code', 'Fira Code', Consolas, 'Courier New', monospace";
export function normalizeEditorPreferences(value={}) {
	const size=Number(value?.tabSize);
	return {font:value?.font==='tema'?'tema':'default',tabSize:Number.isInteger(size)&&size>=1&&size<=8?size:4};
}

export function loadEditorPreferences(storage) {
	try{return normalizeEditorPreferences(JSON.parse((storage??globalThis.localStorage)?.getItem(STORAGE_KEY)||'{}'));}
	catch{return normalizeEditorPreferences();}
}

export function saveEditorPreferences(value,storage) {
	const prefs=normalizeEditorPreferences(value);
	try{(storage??globalThis.localStorage)?.setItem(STORAGE_KEY,JSON.stringify(prefs));}catch{}
	return prefs;
}

export function editorPreferenceFields(value) {
	const prefs=normalizeEditorPreferences(value);
	return `
		<div class="form-group">
			<label for="setting-editor-font">Editor font</label>
			<select id="setting-editor-font" class="form-control">
				<option value="default" ${prefs.font==='default'?'selected':''}>Default monospace</option>
				<option value="tema" ${prefs.font==='tema'?'selected':''}>CRoundBold · TEMA</option>
			</select>
		</div>
		<div class="form-group">
			<label for="setting-editor-tab">Tab width</label>
			<select id="setting-editor-tab" class="form-control">
				${Array.from({length:8},(_,i)=>`<option value="${i+1}" ${prefs.tabSize===i+1?'selected':''}>${i+1} ${i===0?'column':'columns'}</option>`).join('')}
			</select>
			<small>Indentation uses actual tab characters. Existing text is unchanged.</small>
		</div>`;
}

export function readEditorPreferences(form) {
	const prev=loadEditorPreferences();
	return normalizeEditorPreferences({
		font:form.querySelector('#setting-editor-font')?.value??prev.font,
		tabSize:form.querySelector('#setting-editor-tab')?.value??prev.tabSize,
	});
}

export function bindEditorPreferences(manager,initial) {
	let prefs=normalizeEditorPreferences(initial);
	const editor=manager.editor;
	const modelOptions=()=>({tabSize:prefs.tabSize,indentSize:prefs.tabSize,insertSpaces:false});
	function updateModel(model){model?.updateOptions(modelOptions());}
	function apply(value) {
		prefs=normalizeEditorPreferences(value);
		editor.updateOptions({
			...modelOptions(),detectIndentation:false,
			fontFamily:prefs.font==='tema'?`'Tema Round', ${DEFAULT_FAMILY}`:DEFAULT_FAMILY,
			fontLigatures:false,
		});
		for(const tab of manager.openTabs.values())updateModel(tab.model);
		updateModel(editor.getModel());
		if(prefs.font==='tema'&&globalThis.document?.fonts?.load){
			document.fonts.load('16px "Tema Round"').then(()=>{
				if(prefs.font==='tema')manager.monaco.editor.remeasureFonts?.();
			}).catch(()=>{});
		}
	}
	editor.onDidChangeModel(()=>updateModel(editor.getModel()));
	apply(prefs);
	return apply;
}
