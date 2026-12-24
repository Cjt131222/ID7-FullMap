'use strict';
// v0.16.4: offline decoder. No subscriptions, file reads or playback commands.
var MP='de.bmw.infotainment.entertainment.mediaplayer.MediaPlayer';
var HMI='de.bmw.infotainment.hmi.hmimediastate.HmiMediaState';
var AA='de.bmw.infotainment.sdi.aap.androidautoprojectedmediaplayer.AndroidAutoProjectedMediaPlayer';
function obj(v){return v!==null && typeof v==='object' && !Array.isArray(v);}
function num(v){return typeof v==='number' && isFinite(v);}
function clean(v,n){return typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,n):'';}
function meta(t,a,b){t=clean(t,160);a=clean(a,80);b=clean(b,80);return t?{title:t,artist:a,album:b}:null;}
function mpMeta(v){
 var list=Array.isArray(v)?v:obj(v)&&Array.isArray(v.metadata)?v.metadata:null;
 if(!list)return obj(v)?meta(v.title,v.artist,v.album):null;
 var m=Object.create(null), keys={3:'TITLE',5:'ARTIST',7:'ALBUM'};
 list.forEach(function(e){if(!obj(e))return;var k=obj(e.key)?(e.key.name===undefined?e.key.value:e.key.name):e.key;k=typeof k==='number'?keys[k]:k; if(['TITLE','ARTIST','ALBUM'].indexOf(k)<0)return;var s=obj(e.value)?e.value.stringValue:e.value;if(typeof s==='string'&&!m[k])m[k]=s;});
 return meta(m.TITLE,m.ARTIST,m.ALBUM);
}
function hmiMeta(v){if(!obj(v))return null;var m=Object.create(null),keys={1:'ARTIST',2:'ALBUM',3:'TITLE'};[1,2].forEach(function(i){var p=i===1?'first':'second';var k=v[p+'LineType'];k=typeof k==='number'?keys[k]:k;if(['TITLE','ARTIST','ALBUM'].indexOf(k)>=0)m[k]=v[p+'LineText'];});return meta(m.TITLE,m.ARTIST,m.ALBUM);}
// Units are deliberately explicit: upstream uses a heuristic which is ambiguous for short tracks.
function progress(v,unit){if(!obj(v)||v.hasProgress===false||!num(v.elapsed)||!num(v.total)||['seconds','milliseconds'].indexOf(unit)<0)return null;var f=unit==='seconds'?1000:1;var e=v.elapsed*f,t=v.total*f;if(e<0||t<=0||t>21600000||e>t)return null;return {positionMs:e,durationMs:t};}
function state(v){if(obj(v))v=v.name===undefined?v.value:v.name;if(v===1||v==='PLAY'||v==='PLAYING'||v==='PLAYER_STATE_PLAY')return 'playing';if(v===2||v==='PAUSE'||v==='PAUSED'||v==='PLAYER_STATE_PAUSE')return 'paused';if(v===3||v==='STOP'||v==='STOPPED'||v==='PLAYER_STATE_STOP')return 'stopped';return null;}
// Accept only a complete bounded inline byte payload. Header checks are not image decoding.
function artwork(v){if(!obj(v)||v.sink===1||v.sink===2||v.sink==='FOND_LEFT'||v.sink==='FOND_RIGHT')return null;var b=v.coverArt||v.data||v.image||v.bytes;if(!Array.isArray(b)&&!Buffer.isBuffer(b)&&!(b instanceof Uint8Array))return null;if(b.length<12||b.length>2097152|| (v.offset!==undefined&&v.offset!==0)||(v.totalSize!==undefined&&v.totalSize!==b.length))return null;for(var i=0;i<b.length;i++)if(!num(b[i])||b[i]%1||b[i]<0||b[i]>255)return null;var buf=Buffer.from(b),mime=null;if(buf.slice(0,8).toString('hex')==='89504e470d0a1a0a')mime='image/png';else if(buf[0]===255&&buf[1]===216&&buf[2]===255&&buf[buf.length-2]===255&&buf[buf.length-1]===217)mime='image/jpeg';if(!mime)return null;return {mime:mime,base64:buf.toString('base64'),byteLength:buf.length,decoded:false,trackAssociationVerified:false};}
function decode(iface,instance,event,v,unit){var value=null,kind=null;if(iface===MP&&instance==='CarPlayMedia'){if(event==='currentItemMetadata'){kind='metadata';value=mpMeta(v);}else if(event==='currentItemTime'){kind='progress';value=progress(v,unit);}else if(event==='playerState'){kind='state';value=state(v);}}else if(iface===HMI&&instance==='HMI_CID'){if(event==='playerMetadata'){kind='metadata';value=hmiMeta(v);}else if(event==='trackProgress'){kind='progress';value=progress(v,unit);}else if(event==='coverArt'){kind='artwork';value=artwork(v);}}else if(iface===AA&&instance==='AndroidAutoProjectedMediaPlayerInst1'&&obj(v)){if(event==='currentItemMetadata'){kind='metadata';value=meta(v.songName,v.artistName,v.albumName);}else if(event==='playbackStatus'){kind='state';value=state(v.mediaState===2?1:v.mediaState===3?2:v.mediaState===1?3:null);}}return value===null?null:{kind:kind,value:value,simulationOnly:true,liveMediaVerified:false,vehicleOutputAllowed:false,playbackCommandsEnabled:false};}
module.exports={version:'0.16.4',decode:decode,interfaces:{mediaPlayer:MP,hmi:HMI,androidAuto:AA}};
