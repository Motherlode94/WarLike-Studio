import test from 'node:test';import assert from 'node:assert/strict';
import {cleanDeviceLabel,cardName,groupSoundCards,currentCard,cardSelection,inputMissing} from '../dist/sound-card.js';
const dev=(kind,deviceId,label,groupId='')=>({kind,deviceId,label,groupId});
// What Chrome lists on Windows with a USB interface, a webcam and the motherboard codec.
const windows=[
 dev('audioinput','default','Default - Microphone (2- Scarlett 2i2 USB) (1235:8210)','g-scar'),
 dev('audioinput','communications','Communications - Microphone (Realtek(R) Audio)','g-real'),
 dev('audioinput','in-scar','Microphone (2- Scarlett 2i2 USB) (1235:8210)','g-scar'),
 dev('audioinput','in-real','Microphone (Realtek(R) Audio)','g-real'),
 dev('audioinput','in-real-line','Entrée ligne (Realtek(R) Audio)','g-real'),
 dev('audioinput','in-cam','Microphone (HD Pro Webcam C920) (046d:082d)','g-cam'),
 dev('videoinput','cam','HD Pro Webcam C920','g-cam'),
 dev('audiooutput','default','Default - Haut-parleurs (Realtek(R) Audio)','g-real'),
 dev('audiooutput','communications','Communications - Haut-parleurs (Realtek(R) Audio)','g-real'),
 dev('audiooutput','out-scar','Haut-parleurs (2- Scarlett 2i2 USB) (1235:8210)','g-scar'),
 dev('audiooutput','out-real','Haut-parleurs (Realtek(R) Audio)','g-real')];
test('labels lose the system prefixes and the USB identifier',()=>{
 assert.equal(cleanDeviceLabel('Default - Microphone (2- Scarlett 2i2 USB) (1235:8210)'),'Microphone (2- Scarlett 2i2 USB)');
 assert.equal(cardName('Communications - Haut-parleurs (Realtek(R) Audio)'),'Realtek(R) Audio');
 assert.equal(cardName('Microphone (2- Scarlett 2i2 USB) (1235:8210)'),'Scarlett 2i2 USB');
 assert.equal(cardName('MacBook Pro Microphone'),'MacBook Pro Microphone');});
test('inputs and outputs are folded into one row per sound card, aliases removed',()=>{
 const {cards,needsPermission}=groupSoundCards(windows);assert.equal(needsPermission,false);
 assert.deepEqual(cards.map(c=>[c.name,c.inputs.map(x=>x.id),c.outputs.map(x=>x.id)]),[
  ['Realtek(R) Audio',['in-real','in-real-line'],['out-real']],
  ['Scarlett 2i2 USB',['in-scar'],['out-scar']],
  ['HD Pro Webcam C920',['in-cam'],[]]]);
 const [realtek,scarlett]=cards;
 assert.deepEqual([scarlett.systemInput,scarlett.systemOutput,realtek.systemInput,realtek.systemOutput],[true,false,false,true]);});
test('an input-only and an output-only group with the same name are one card; two full cards stay apart',()=>{
 const split=groupSoundCards([dev('audioinput','i','Analogue 1 + 2 (Volt 276)','a'),dev('audiooutput','o','Haut-parleurs (Volt 276)','b')]).cards;
 assert.equal(split.length,1);assert.deepEqual([split[0].inputs.length,split[0].outputs.length],[1,1]);
 const twins=groupSoundCards([dev('audioinput','i1','Mic (Duo)','a'),dev('audiooutput','o1','Out (Duo)','a'),dev('audioinput','i2','Mic (Duo)','b'),dev('audiooutput','o2','Out (Duo)','b')]).cards;
 assert.equal(twins.length,2);
 const noGroup=groupSoundCards([dev('audioinput','i','Scarlett Solo USB'),dev('audiooutput','o','Scarlett Solo USB')]).cards;
 assert.equal(noGroup.length,1);});
test('before the microphone is allowed the list is empty and says why',()=>{
 const r=groupSoundCards([dev('audioinput','',''),dev('audiooutput','','')]);assert.deepEqual(r.cards,[]);assert.equal(r.needsPermission,true);
 assert.equal(inputMissing(r.cards,r.needsPermission,'in-scar'),false);});
test('choosing a card keeps a valid current device, takes the first otherwise, and leaves a missing side alone',()=>{
 const {cards}=groupSoundCards(windows),[realtek,scarlett,cam]=cards;
 assert.equal(currentCard(cards,{inputId:'in-scar',outputId:'out-real'}),scarlett);
 assert.equal(currentCard(cards,{inputId:'',outputId:'out-real'}),realtek);assert.equal(currentCard(cards,{}),null);
 assert.deepEqual(cardSelection(realtek,{inputId:'in-real-line',outputId:'out-scar'}),{inputId:'in-real-line',outputId:'out-real'});
 assert.deepEqual(cardSelection(scarlett,{}),{inputId:'in-scar',outputId:'out-scar'});
 assert.deepEqual(cardSelection(cam,{inputId:'in-scar',outputId:'out-scar'}),{inputId:'in-cam',outputId:null});
 assert.equal(inputMissing(cards,false,'gone'),true);assert.equal(inputMissing(cards,false,'in-cam'),false);assert.equal(inputMissing(cards,false,''),false);});

test('an empty enumeration still offers microphone permission',()=>{
 assert.equal(groupSoundCards([]).needsPermission,true);
});
test('outputs with a stable id but no label remain selectable',()=>{
 const r=groupSoundCards([dev('audiooutput','usb-out','')]);assert.equal(r.cards.length,1);assert.equal(r.cards[0].outputs[0].id,'usb-out');
});
