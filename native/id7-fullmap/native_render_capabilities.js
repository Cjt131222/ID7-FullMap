'use strict';
// Offline design contract; not a service probe or hardware authorization.
function profile() {
    return {protocol:1, transport:'private-mock', width:1920,height:720,
        panel:{x:0,y:0,w:1920,h:720}, map:{x:144,y:0,w:1632,h:720},
        fallback:{x:416,y:120,w:1088,h:480}, themes:5,bcModes:6};
}
function rect(a,b) {
    return !!a && ['x','y','w','h'].every(function(k){return a[k]===b[k];});
}
function validate(p) {
    var expected=profile(), errors=[];
    if (!p || typeof p !== 'object') p={};
    ['protocol','transport','width','height','themes','bcModes'].forEach(function(k){
        if(p[k]!==expected[k]) errors.push(k);
    });
    ['panel','map','fallback'].forEach(function(k){if(!rect(p[k],expected[k])) errors.push(k);});
    if(p.simulationOnly!==true) errors.push('simulationOnly');
    if(p.vehicleOutputAllowed!==false) errors.push('vehicleOutputAllowed');
    return {version:'0.19.0',valid:errors.length===0,errors:errors,
        simulationOnly:true,hardwareVerified:false,nativeOutputEnabled:false,
        vehicleOutputAllowed:false,factoryFallbackRequired:true,factoryFallbackVerified:false};
}
function fixture(){var p=profile();p.simulationOnly=true;p.vehicleOutputAllowed=false;return p;}
module.exports={version:'0.19.0',profile:profile,fixture:fixture,validate:validate,
    canConnectToVehicle:function(){return false;},canRenderOnVehicle:function(){return false;}};
