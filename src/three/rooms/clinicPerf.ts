/*
 * Tiny cross-component flags used to keep the clinic's expensive GPU work in
 * step with the scene without putting per-frame values into React state.
 *
 * - A shadow refresh is requested when something that casts a shadow arrives
 *   asynchronously (Noor's GLB finishing its load, a newly mounted room).
 * - A shader compile is requested after the mounted room set changes so the
 *   next room's materials are warmed in the background instead of hitching the
 *   frame the visitor opens its door.
 */

let shadowRefresh = 0;
let compileRequest = 0;

export function requestClinicShadowRefresh(): void {
  shadowRefresh += 1;
}

export function consumeClinicShadowRefresh(): boolean {
  if (shadowRefresh <= 0) return false;
  shadowRefresh = 0;
  return true;
}

export function requestClinicCompile(): void {
  compileRequest += 1;
}

export function consumeClinicCompile(): boolean {
  if (compileRequest <= 0) return false;
  compileRequest = 0;
  return true;
}
