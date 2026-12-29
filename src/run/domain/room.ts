/** Whether Git complains of a disk without room. Often it says only that it could not write or make a folder, and leaves out why. */
export const isOfRoom = (complaint: string): boolean =>
  /No space left on device|Disk quota exceeded|File too large|Out of diskspace|(unable|failed) to write|couldn't write|could not write|write error|unable to create directory/i.test(complaint) && !/denied/i.test(complaint);
