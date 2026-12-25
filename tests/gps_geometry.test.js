const test = require("node:test"), assert = require("node:assert/strict");
const g = require("../src/serving/v2_web/gps.js");
const route = (path, cut=path.length-1) => ({path, stop_path_indices:
  cut===path.length-1 ? [{stop_id:"A",path_index:cut}] :
    [{stop_id:"A",path_index:cut},{stop_id:"B",path_index:path.length-1}]});
const schedule = [{stop_id:"A",drive_seconds:120},{stop_id:"B",drive_seconds:240}];
const fix = (lng,lat,time=1000,accuracy=4) => ({lat,lng,time,accuracy});

test("distance and driving estimates shrink on active leg only",()=>{
  const p = g.prepare(route([[31.25,30.05],[31.251,30.05],[31.252,30.05]],1),schedule);
  const a=g.project(p,fix(31.25,30.05));
  const b=g.project(p,fix(31.2505,30.05,3000),a);
  assert.equal(b.kind,"matched");
  const rem=g.remaining(p,b.along);
  assert.ok(rem.nextDistance < p.nextDistance && rem.nextDistance > 0);
  assert.ok(Math.abs(rem.nextDrive-60)<1);
  assert.ok(Math.abs(rem.totalDrive-300)<1);
  assert.deepEqual(rem.path.at(-1),[31.252,30.05]);
  assert.ok(rem.path[0][0]>31.25);
  const reached=g.project(p,fix(31.251,30.05,6000),b);
  assert.equal(g.remaining(p,reached.along).nextDrive,0);
  assert.equal(g.remaining(p,reached.along).totalDrive,240);
});
test("off-route, stale and inaccurate samples cannot claim progress",()=>{
  const p=g.prepare(route([[31.25,30.05],[31.251,30.05]]),schedule.slice(0,1));
  const a=g.project(p,fix(31.25,30.05));
  assert.equal(g.project(p,fix(31.25,30.055,2000),a).kind,"offroute");
  assert.equal(g.project(p,fix(31.2505,30.05,2000,100),a).kind,"inaccurate");
  assert.equal(g.project(p,fix(31.2505,30.05,1000),a).kind,"stale");
});
test("cannot match a later unconfirmed leg",()=>{
  const p=g.prepare(route([[31.25,30.05],[31.251,30.05],[31.251,30.055]],1),schedule);
  assert.equal(g.project(p,fix(31.251,30.054)).kind,"offroute");
});
test("self-crossing route picks earliest plausible segment",()=>{
  const p=g.prepare(route([[31.25,30.05],[31.252,30.052],[31.25,30.052],[31.252,30.05]]),schedule.slice(0,1));
  const a=g.project(p,fix(31.251,30.051));
  assert.equal(a.kind,"matched"); assert.ok(a.along < p.totalDistance/2);
});
test("overlarge forward jump and backward movement are conservative",()=>{
  const p=g.prepare(route([[31.25,30.05],[31.27,30.05]]),schedule.slice(0,1));
  const a=g.project(p,fix(31.25,30.05));
  assert.equal(g.project(p,fix(31.269,30.05,2000),a).kind,"offroute");
  const b=g.project(p,fix(31.2503,30.05,3000),a);
  const c=g.project(p,fix(31.2502,30.05,4000),b);
  assert.equal(c.along,b.along);
});
test("reject mismatched boundaries and tolerate coincident next stops",()=>{
  const path=[[31.25,30.05],[31.251,30.05]];
  assert.equal(g.prepare(route(path),schedule),null);
  const p=g.prepare(route(path,0),schedule);
  assert.equal(g.project(p,fix(31.25,30.05)).along,0);
  assert.equal(g.remaining(p,0).totalDrive,360);
});

test("Start GPS preserves either selected map layer",()=>{
  const vm = require("node:vm"), fs = require("node:fs");
  const source = fs.readFileSync(require.resolve("../src/serving/v2_web/gps.js"),"utf8");
  for (const chosen of ["street","offline"]) {
    const elements = new Map();
    const el = id => {
      if (!elements.has(id)) elements.set(id,{
        hidden:false,dataset:{},setAttribute(){},
        closest(){return {classList:{toggle(){}}};}
      });
      return elements.get(id);
    };
    let mode=chosen, selected, watchCount=0;
    const window={isSecureContext:true,addEventListener(){}};
    vm.runInNewContext(source,{
      window, document:{getElementById:el,visibilityState:"visible",addEventListener(){}},
      navigator:{geolocation:{watchPosition(){watchCount++;return 1;},clearWatch(){}}},
      DispatchMap:{setGPS(){},selectVehicle(v){selected=v;},useOffline(){mode="offline";}},
      setInterval(){}
    });
    const r={...route([[31.25,30.05],[31.251,30.05]]),vehicle:"V1"};
    window.GPSNavigation.setDispatch({
      session_id:"fixture",map:{paths:[r]},
      fleet:[{vehicle:"V1",schedule:schedule.slice(0,1)}]
    },"V1");
    el("gps-toggle").onclick();
    assert.equal(mode,chosen);
    assert.equal(selected,"V1");
    assert.equal(watchCount,1);
    assert.equal(el("gps-card").dataset.state,"waiting");
    el("gps-toggle").onclick();
    assert.equal(mode,chosen);
  }
});
