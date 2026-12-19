/**
 * Graphics level chosen for the device, so nobody has to choose.
 * @module ui/quality
 */

/** Devices with at least this many cores and GB of memory get the detailed yarn view. */
const HIGH_CORES = 8;
const HIGH_MEMORY_GB = 4;

/** @returns {'low'|'high'} */
export function pickQuality() {
  const cores = navigator.hardwareConcurrency || 0;
  const memory = navigator.deviceMemory; // not reported by every browser
  return cores >= HIGH_CORES && (memory === undefined || memory >= HIGH_MEMORY_GB) ? 'high' : 'low';
}
