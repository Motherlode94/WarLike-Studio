// AE.04 — level of the instruments (DSP revision 8).
//
// Before, one note at the same velocity peaked anywhere between −37 dBFS and −10 dBFS depending on the
// instrument, and an eight-note chord at full velocity went over 0 dBFS on four of them (audit AE.01,
// finding 5). Like a hardware rack aligned on the console, each instrument now has an output trim, measured
// through the engine (tests/ae04-levels-browser.mjs):
//  - one note (A3, velocity 0.85) peaks at TARGET_NOTE_DB, the console's nominal level (0 VU, AE.18);
//  - unless that would push an eight-note chord at full velocity past CHORD_CEILING_DB: the trim is then
//    lowered so the chord keeps its headroom;
//  - the trim stays within ±TRIM_LIMIT_DB.
// The trim is applied at the input of the track, before inserts, so plug-ins see the aligned level.
// Sessions saved before revision 8 keep their levels.
export const LEVELS_REVISION=8,SWAY_BALANCE_REVISION=8;
export const TARGET_NOTE_DB=-18,CHORD_CEILING_DB=-1,TRIM_LIMIT_DB=24;
// Trims in dB, rounded to 0.1 dB. Instruments not listed (drums, sampler, audio, bus) are left as they are.
// Measured on 6 December 2026 (AE04_MEASURE=1 node tests/ae04-levels-browser.mjs).
export const INSTRUMENT_TRIM_DB=Object.freeze({
 bass:-9.2,cello:-1.6,epiano:-1.3,exo:10.1,flute:0.2,hardiambient:18.3,hardibrass:11.7,hardicelesta:12.4,
 hardichoira:16.6,hardiflute:11.4,hardiharpa:11.2,hardimallet:11.4,hardimbira:11.4,hardipulse:11.2,
 hardireed:12.2,hardisoul:10.9,hardistrings:17.3,harp:-1.4,kalimba:-1.8,keys:-1.9,lead:2.8,marimba:-1.5,
 origins:1.8,pad:9.1,piano:-1.6,pluck:-3.4,strum:-1.5,trumpet:-1.6,upright:-1.6,vibes:-1.5,violin:0.2,
 wlabyss:-4.1,wlchoir:7.7,wlclean:2.8,wlcrunch:-0.9,wldrift:5.5,wlfolk12:3.9,wlimperial:8.5,wljazz:4.2,
 wlkora:1.4,wlmatrix:2.3,wlmbira:2.3,wlmuted:5,wlngoma:5.9,wlnylon:4.7,wlrompler:8.8,wlspectral:8,wlsteel:2.4,
 wltitan:6.4,wltonewheel:11.3,wlvirtual:11.2,wlvox:18.9
});
export function instrumentTrimDb(type,revision){return (revision||1)>=LEVELS_REVISION?INSTRUMENT_TRIM_DB[type]||0:0;}
export const instrumentTrimGain=(type,revision)=>10**(instrumentTrimDb(type,revision)/20);
// The rule above, for the measurement script and the tests.
export function computeTrimDb(notePeakDb,chordPeakDb){
 if(!Number.isFinite(notePeakDb))return 0;
 let trim=TARGET_NOTE_DB-notePeakDb;if(Number.isFinite(chordPeakDb))trim=Math.min(trim,CHORD_CEILING_DB-chordPeakDb);
 return Math.round(Math.max(-TRIM_LIMIT_DB,Math.min(TRIM_LIMIT_DB,trim))*10)/10;
}
