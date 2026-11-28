/** Critical second-order damping with a first-order input filter: H(s)=(w/(s+w))^3.
 * Exact absolute-time sampling keeps seek/export independent of frame history.
 * bodyEnd is an arrival milestone, not a hard stop. 
 */
export function dampedArrival(t: number, start: number, bodyEnd: number, rate = 8) {
  const u = Math.max(0, (t-start) / Math.max(.001, bodyEnd-start)) * rate;
  if (u === 0) return 0;
  // At u=36 the residual is <1.6e-13, far below one pixel even for a 100k-pixel path.
  if (u >= 36) return 1;
  if (u < .01) return u*u*u/6*(1-u*.75+u*u*.3-u*u*u/12);
  return 1-Math.exp(-u)*(1+u+u*u/2);
}

// Homogeneous triple-real-pole tail, inheriting position, velocity AND acceleration at the join.
export function matchedDampedTail(curve: (t: number) => number, join: number, omega: number) {
  const h=.0001,p=curve(join),v=(curve(join+h)-curve(join-h))/(2*h),a=(curve(join+h)-2*p+curve(join-h))/(h*h);
  const r=1-p,B=omega*r-v,C=(omega*omega*r-2*omega*v-a)/2;
  const q1=a+omega*v,minimum=q1<0&&C>0 ? v-q1*q1/(4*omega*C) : v;
  if (!(omega>0&&r>0&&v>=0&&C>=0&&minimum>=-1e-9)) throw new Error('Damped tail must remain monotonic');
  return (t: number) => t<=join ? curve(t) : 1-(r+B*(t-join)+C*(t-join)**2)*Math.exp(-omega*(t-join));
}
