/* Foreground GPS route progress. Raw fixes stay local except for explicit
 * or opted-in replanning. A delivery is always confirmed manually. */
"use strict";
const NavigationGeometry = (() => {
  const R = 6371000, rad = Math.PI / 180;
  const distance = (a, b) => {
    const lat = (a[1] + b[1]) * rad / 2;
    return R * Math.hypot((b[0] - a[0]) * rad * Math.cos(lat), (b[1] - a[1]) * rad);
  };
  const validPoint = p => Array.isArray(p) && p.length === 2 &&
    p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  function prepare(route, schedule) {
    const path = route?.path, bounds = route?.stop_path_indices;
    if (!Array.isArray(path) || path.length < 2 || !path.every(validPoint) ||
        !Array.isArray(bounds) || !schedule?.length || bounds.length !== schedule.length ||
        !bounds.every((b, i) => b.stop_id === schedule[i].stop_id &&
          Number.isInteger(b.path_index) && b.path_index >= (i ? bounds[i-1].path_index : 0) &&
          b.path_index < path.length && Number.isFinite(schedule[i].drive_seconds) &&
          schedule[i].drive_seconds >= 0) || bounds.at(-1).path_index !== path.length - 1) return null;
    const cumulative = [0];
    for (let i = 1; i < path.length; i++) cumulative.push(cumulative[i-1] + distance(path[i-1], path[i]));
    return {path, cumulative, end: bounds[0].path_index, schedule,
      nextDistance: cumulative[bounds[0].path_index], totalDistance: cumulative.at(-1),
      nextDrive: schedule[0].drive_seconds,
      totalDrive: schedule.reduce((sum, row) => sum + row.drive_seconds, 0)};
  }
  function project(plan, fix, last = null) {
    const p = [fix.lng, fix.lat], accuracy = fix.accuracy;
    if (!validPoint(p) || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 50 ||
        !Number.isFinite(fix.time)) return {kind: "inaccurate"};
    if (last && fix.time <= last.time) return {kind: "stale"};
    const {path, cumulative, end} = plan;
    const latScale = R * rad, lngScale = latScale * Math.cos(fix.lat * rad);
    const candidates = [];
    // Only match the currently unconfirmed leg; later crossing segments or
    // delivery stops may not advance the active stop or consume its service.
    const maxAdvance = last ? Math.max(65, (fix.time-last.time)/1000 * 45 + accuracy + 20) : Infinity;
    const minAlong = last ? Math.max(0, last.along - Math.max(25, accuracy)) : 0;
    for (let i = 0; i < end; i++) {
      const a = path[i], b = path[i+1];
      const ax = (a[0]-p[0])*lngScale, ay = (a[1]-p[1])*latScale;
      const dx = (b[0]-a[0])*lngScale, dy = (b[1]-a[1])*latScale;
      const len = dx*dx + dy*dy;
      const t = len ? Math.max(0, Math.min(1, -(ax*dx+ay*dy)/len)) : 0;
      const point = [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
      const along = cumulative[i]+(cumulative[i+1]-cumulative[i])*t;
      if (along >= minAlong && (!last || along <= last.along+maxAdvance))
        candidates.push({along, error: Math.hypot(ax+t*dx, ay+t*dy), point});
    }
    if (end === 0) candidates.push({along:0, error:distance(path[0], p), point:path[0]});
    if (!candidates.length) return {kind:"offroute"};
    const bestError = Math.min(...candidates.map(c=>c.error));
    if (bestError > Math.max(25, Math.min(60, accuracy+15))) return {kind:"offroute"};
    // At self-intersections prefer the earliest plausible forward segment,
    // rather than jumping hundreds of metres to a later crossing.
    const best = candidates.filter(c=>c.error <= bestError+Math.min(8, accuracy/2))
      .sort((a,b)=>a.along-b.along)[0];
    const along = Math.max(last?.along || 0, best.along);
    return {kind:"matched", along, time:fix.time};
  }
  function remaining(plan, progress = 0) {
    const along = Math.max(0, Math.min(plan.nextDistance, progress));
    const fraction = plan.nextDistance > 0 ? along/plan.nextDistance : 0;
    let i = 0;
    while (i < plan.end && plan.cumulative[i+1] <= along) i++;
    const a = plan.path[i], b = plan.path[i+1] || a;
    const span = (plan.cumulative[i+1] ?? along)-plan.cumulative[i];
    const t = span > 0 ? (along-plan.cumulative[i])/span : 0;
    const point = [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    return {path: [point,...plan.path.slice(i+1)], nextDistance:Math.max(0,plan.nextDistance-along),
      totalDistance:Math.max(0,plan.totalDistance-along),
      nextDrive:Math.max(0,plan.nextDrive*(1-fraction)),
      totalDrive:Math.max(0,plan.totalDrive-plan.nextDrive*fraction)};
  }
  return {prepare, project, remaining, distance};
})();
if (typeof module !== "undefined" && module.exports) module.exports = NavigationGeometry;
if (typeof window !== "undefined") window.NavigationGeometry = NavigationGeometry;
