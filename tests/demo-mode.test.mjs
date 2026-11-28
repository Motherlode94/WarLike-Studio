import test from 'node:test';
import assert from 'node:assert/strict';
import {comboLabel,actionFor} from '../dist/demo-mode.js';
const k=(key,extra={})=>({key,ctrlKey:false,metaKey:false,altKey:false,shiftKey:false,...extra});
test('keystroke captions name the combo and the Studio action',()=>{
 assert.equal(comboLabel(k(' ')),'Espace');assert.equal(actionFor('Espace'),'Lecture / Pause');
 assert.equal(comboLabel(k('r')),'R');assert.equal(actionFor('R'),'Enregistrer');
 assert.equal(comboLabel(k('Z',{ctrlKey:true,shiftKey:true})),'Ctrl+Maj+Z');assert.equal(actionFor('Ctrl+Maj+Z'),'Rétablir');
 assert.equal(comboLabel(k('Tab',{shiftKey:true})),'Maj+Tab');assert.equal(actionFor('Maj+Tab'),'Transitoire précédente');
 assert.equal(comboLabel(k('Shift',{shiftKey:true})),null,'modifier alone is not shown');
 assert.equal(actionFor('Q'),'');
});
