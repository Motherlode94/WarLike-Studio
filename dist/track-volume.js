// Starting volume of tracks. A new instrument track starts at the fader of its type; audio and bus tracks at
// 0 dB. The value is kept on the track (initialVolume) so "volume initial" returns to it.
const TYPE_VOLUME=Object.freeze({exo:-8,drums:-8,bass:-12,keys:-17,pad:-22,lead:-20,pluck:-18});
export function defaultTrackVolume(type){return type==='audio'||type==='bus'||!type?0:TYPE_VOLUME[type]??-8;}
export function initialTrackVolume(track){return Number.isFinite(track?.initialVolume)?track.initialVolume:defaultTrackVolume(track?.type);}
