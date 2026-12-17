/**
 * Has the browser download `blob` as `fileName`, then drops its address so the file is not kept in
 * the page (plans/10-prescription-sharing.md PS-2). The address is dropped on the next turn: some
 * browsers start the download only after the click returns.
 */
export function saveBlob({ blob, fileName }: { blob: Blob; fileName: string }): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
