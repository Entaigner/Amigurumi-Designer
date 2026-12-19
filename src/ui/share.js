/**
 * Handing over a file: the device's share menu on phones and tablets that can share it, a
 * download on computers.
 * @module ui/share
 */
import { serializeProject } from '../core/project.js';
import { downloadFile, fileNameFor } from './storage.js';

/**
 * @param {import('../core/project.js').Project} project
 * @returns {Promise<void>}
 */
export function shareProject(project) {
  const file = new File([serializeProject(project)], fileNameFor(project.meta.title), {
    type: 'application/json',
  });
  return shareOrDownload(file, project.meta.title);
}

/**
 * @param {File} file
 * @param {string} title shown in the share menu
 * @returns {Promise<void>}
 */
export async function shareOrDownload(file, title) {
  const touchFirst = window.matchMedia('(pointer: coarse)').matches;
  if (touchFirst && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // she closed the share menu
    }
  }
  downloadFile(file, file.name);
}
