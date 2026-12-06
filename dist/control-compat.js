// Controls added to existing plug-ins after projects, racks and presets were already being saved
// (AE.07 onwards). A saved state written before may lack them: they then take their default instead
// of making the whole file invalid (WL-COMPAT-001). Any other missing value still means a damaged file.
// Add every new control of an existing plug-in here.
export const LATER_CONTROLS=new Set([
 'glue.character','circuitbus.character','vectorcomp.character','hardivocalcomp.character','press.character',
 'circuiteq.circuit','circuitcolor.circuit','voxwarm.circuit','harditape.circuit','aura.type','exospace.type','exospace.irStart','exospace.irLength','exospace.irReverse',
 'voxtune.humanize','voxtune.flex','voxtune.range','voxtune.notes','voxtune.reference',
 'voxlevel.peakAttack','voxlevel.character','voxclean.gate','voxclean.gateRange','voxclean.listen','voxdoubler.lowcut','voxdoubler.tone'
]);
// id may be an extra instance ('glue__a1'): its type is the part before '__'.
export const laterControl=(id,key)=>LATER_CONTROLS.has(String(id).split('__')[0]+'.'+key);
// True when a saved value is acceptable: a finite number, or absent for a control added later.
export const savedValueOk=(id,key,value)=>Number.isFinite(value)||value===undefined&&laterControl(id,key);
