import { createMotionPolicy, idleDwell } from '@/features/home/lib/location-power';
test('requires precise evidence, detects accumulated slow walking and honors recenter', () => {
 const policy=createMotionPolicy();
 expect(policy.idleAt()).toBe(Infinity);
 for(let i=0;i<20;i++) {
   policy.observe([34,32+i*.000018],null,7,i*10000);
   expect(policy.idleAt()).toBeGreaterThan(i*10000);
 }
 policy.observe([34,32.01],null,130,220000);
 expect(policy.idleAt()).toBe(Infinity);
 policy.observe([34,32.01],0,6,240000);
 policy.intent(300000);
 expect(policy.idleAt()).toBe(300000+idleDwell);
});
