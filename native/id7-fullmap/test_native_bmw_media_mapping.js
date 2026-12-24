'use strict';
var assert=require('assert'),m=require('./native_bmw_media_mapping'),i=m.interfaces,n=0;
function eq(a,b){assert.deepStrictEqual(a,b);n++;}
function mp(e,v,u){return m.decode(i.mediaPlayer,'CarPlayMedia',e,v,u);}
function h(e,v,u){return m.decode(i.hmi,'HMI_CID',e,v,u);}
function aa(e,v){return m.decode(i.androidAuto,'AndroidAutoProjectedMediaPlayerInst1',e,v);}
eq(mp('currentItemMetadata',[{key:3,value:{stringValue:'Song'}},{key:5,value:'Artist'},{key:7,value:'Album'}]).value,{title:'Song',artist:'Artist',album:'Album'});
eq(mp('currentItemMetadata',{title:'  Song\0',artist:'A'}).value,{title:'Song',artist:'A',album:''});
eq(mp('currentItemMetadata',{artist:'A'}),null);
eq(mp('currentItemMetadata',[{key:'__proto__',value:'bad'}]),null);
eq(h('playerMetadata',{firstLineType:3,firstLineText:'Song',secondLineType:1,secondLineText:'Artist'}).value,{title:'Song',artist:'Artist',album:''});
eq(h('playerMetadata',{firstLineText:'unknown'}),null);
eq(aa('currentItemMetadata',{songName:'Song',artistName:'A',albumName:'B'}).value,{title:'Song',artist:'A',album:'B'});
eq(mp('currentItemTime',{elapsed:20,total:100},'seconds').value,{positionMs:20000,durationMs:100000});
eq(mp('currentItemTime',{elapsed:20,total:100},'milliseconds').value,{positionMs:20,durationMs:100});
eq(mp('currentItemTime',{elapsed:20,total:100}),null);
[{elapsed:-1,total:100},{elapsed:101,total:100},{elapsed:0,total:0},{elapsed:'1',total:100},{elapsed:0,total:Infinity},{elapsed:0,total:100,hasProgress:false}].forEach(function(v){eq(mp('currentItemTime',v,'seconds'),null);});
[1,2,3].forEach(function(v,j){eq(mp('playerState',v).value,['playing','paused','stopped'][j]);});
[2,3,1].forEach(function(v,j){eq(aa('playbackStatus',{mediaState:v}).value,['playing','paused','stopped'][j]);});
eq(mp('playerState','NOT_PLAYING'),null);
eq(mp('playerState',{name:'PLAYER_STATE_PAUSE'}).value,'paused');
var bytes=[137,80,78,71,13,10,26,10,0,0,0,0];var art=h('coverArt',{coverArt:bytes,totalSize:12}).value;
eq(art.mime,'image/png');eq(art.decoded,false);eq(art.trackAssociationVerified,false);
eq(h('coverArt',{coverArt:bytes,offset:1}),null);eq(h('coverArt',{coverArt:bytes,totalSize:100}),null);eq(h('coverArt',{coverArt:bytes,sink:'FOND_LEFT'}),null);eq(h('coverArt',{filePath:'/tmp/cover.png'}),null);eq(h('coverArt',{coverArt:[1,2,3]}),null);
eq(m.decode(i.mediaPlayer,'Unknown','playerState',1),null);eq(mp('unknown',{}),null);
var r=mp('playerState',1);eq(r.simulationOnly,true);eq(r.liveMediaVerified,false);eq(r.vehicleOutputAllowed,false);eq(r.playbackCommandsEnabled,false);
console.log(n+' assertions passed');
