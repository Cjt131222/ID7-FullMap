'use strict';
// Offline gauge command plan. No native service calls or shader activation.
var C=require('./native_render_capabilities');
var S=require('./native_bmw_runtime_supervisor');
function safe(s){return s&&s.simulationOnly===true&&s.vehicleOutputAllowed===false&&s.nativeOutputEnabled===false&&s.factoryFallbackRequired===true;}
function number(v,max){return typeof v==='number'&&isFinite(v)&&v>=0&&v<=max?v:null;}
function gauge(id,v,max,unit,decimals){return {id:id,value:v,text:v===null?'--':v.toFixed(decimals),unit:unit,fraction:v===null?null:v/max,valid:v!==null};}
function build(s,p,theme){
 var valid=C.validate(p).valid&&safe(s)&&s.state==='active'&&number(theme,4)!==null&&Math.floor(theme)===theme;
 var d=valid&&safe(s.drivetrain)?s.drivetrain:{},e=valid&&safe(s.energy)?s.energy:{};
 function energy(k,max){var r=e[k];return r&&r.valid===true?number(r.value,max):null;}
 var ready=valid&&s.drivetrainReady===true&&d.complete===true&&d.vehicleReady===true&&d.conditionKnown===true;
 var speed=ready?number(d.speedKmh,350):null;
 var commands=[gauge('speed',speed===null?null:speed/1.609344,350/1.609344,'mph',0),gauge('rpm',ready?number(d.rpm,10000):null,10000,'rpm',0),gauge('battery',energy('battery',100),100,'%',1),gauge('fuel',null,100,'%',0),gauge('power',null,100,'%',0),gauge('regeneration',null,100,'%',0)];
 var range=energy('electricRange',4092),liters=energy('fuelQuantity',254);
 return {version:'0.19.0',mode:'offline-gauge-plan',width:1920,height:720,theme:valid?theme:null,commands:commands,gear:ready&&['P','R','N','D'].indexOf(d.gear)>=0?d.gear:'--',electricRange:{value:range,text:range===null?'--':range.toFixed(0),unit:'mi'},fuelQuantity:{value:liters,text:liters===null?'--':liters.toFixed(0),unit:'L'},shaderUniforms:null,shaderReady:false,simulationOnly:true,liveTelemetryVerified:false,nativeOutputEnabled:false,vehicleOutputAllowed:false,factoryFallbackRequired:true,factoryFallbackVerified:false};
}
function createSession(o){o=o||{};var s=S.createSession(o),theme=0;return {start:s.start,stop:s.stop,emitBC:s.emitBC,setTheme:function(v){if(number(v,4)===null||Math.floor(v)!==v)return false;theme=v;return true;},snapshot:function(){return build(s.snapshot(),C.fixture(),theme);}};}
module.exports={version:'0.19.0',build:build,createSession:createSession};
