/** Publish under the registration lock, in group order, keeping the first matching material. */
function MaterialsService_publish(ss, lock) {
  if (!lock.hasLock()) throw new Error('Переданная центральная блокировка не захвачена.');
  const source = MaterialsRepository_read(ss);
  const output = [];
  const seen = new Set();
  source.groups.forEach((group, column) => {
    if (!String(group ?? '').trim()) return;
    source.materials.forEach((material, row) => {
      if (source.compatibility[row][column] !== true || !String(material[0] ?? '').trim()) return;
      const key = JSON.stringify([String(group), String(material[0])]);
      if (seen.has(key)) return;
      seen.add(key);
      output.push([group, ...material]);
    });
  });
  MaterialsRepository_publish(ss, source.width + 1, output);
}
