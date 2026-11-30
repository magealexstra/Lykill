/**
 * Hand kinematics module -- public API.
 *
 * Callers outside the module go through this index for the types and the solve
 * from biometrics. The rest of the module is imported from its own file.
 */

export * from './handKinematics.types';

// Top-level solve -- primary entry point for store actions
export { solveHandKinematicsFromBiometrics } from './handKinematics.solve';

// The primary thumb key's home from the hand's thumb rest, and the scale its height line is drawn at
export { LARGE_THUMB_HOME_SETBACK_MM } from './handKinematics.thumbHome';
